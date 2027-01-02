import { describe, it, expect, vi, beforeEach } from "vitest";
type Doc = { id: string; data: Record<string, unknown> };
type Snap = { id: string; data: () => Record<string, unknown> };
type Query = { where: () => Query; orderBy: () => Query; limit: () => Query; select: () => Query; get: () => Promise<{ empty: boolean; size: number; docs: Snap[]; forEach: (callback: (doc: Snap) => void) => void }> };
const state = vi.hoisted(() => ({ pauses: [] as { id: string; from: string; to: string | null; reason: string }[], docs: {} as Record<string, Doc[]> }));
vi.mock("@/app/lib/firebase-admin", () => {
  const collection = (path: string) => {
    const docs = (state.docs[path.split("/").pop() ?? ""] ?? []).map(d => ({ id: d.id, data: () => d.data }));
    const q: Query = { where: () => q, orderBy: () => q, limit: () => q, select: () => q, get: async () => ({ empty: !docs.length, size: docs.length, docs, forEach: (callback: (doc: Snap) => void) => docs.forEach(callback) }) };
    return q;
  };
  return { getAdminFirestore: () => ({ collection, doc: () => ({ get: async () => ({ exists: false, data: () => undefined }) }) }) };
});
vi.mock("@/app/lib/pause-store", () => ({ loadPauses: async () => state.pauses }));
vi.mock("@/app/lib/report-synthesis", () => ({ generateReportSynthesis: async () => null }));
import { buildReportData } from "@/app/lib/report-builder";
const build = () => buildReportData("u", "2026-12-01", "2026-12-10");
beforeEach(() => { state.pauses = []; state.docs = { supplements: [{ id:"s1", data:{ id:"s1", name:"Vitamine D", frequency:"once" } }], supplementLogs: [{ id:"2026-12-02", data:{ date:"2026-12-02", intakes:[{ supplementId:"s1" }] } }], micronutrientLogs: [{ id:"2026-12-05", data:{ date:"2026-12-05", intakes:[{ code:"vitD", amount:60 }] } }] }; });
describe("buildReportData", () => {
  it("sans pause", async () => {
    const report = await build();
    expect(report.meta.pausedDays).toBe(0);
    expect(report.supplements.perProduct[0]).toMatchObject({ expectedTotal: 10, daysMissed: 9 });
    expect(report.micronutrients.perNutrient[0].avgPerDay).toBe(6);
  });
  it("pause du 2026-12-07 au 2026-12-10", async () => {
    state.pauses = [{ id: "p1", from: "2026-12-07", to: "2026-12-10", reason: "vacances" }];
    const report = await build();
    expect(report.meta.pausedDays).toBe(4);
    expect(report.supplements.perProduct[0]).toMatchObject({ expectedTotal: 6, daysMissed: 5 });
    expect(report.micronutrients.perNutrient[0].avgPerDay).toBe(10);
  });
  it("periode entierement en pause", async () => {
    state.pauses = [{ id: "p1", from: "2026-12-01", to: "2026-12-10", reason: "vacances" }];
    const report = await build();
    expect(report.meta.pausedDays).toBe(10);
    expect(report.supplements.perProduct[0]).toMatchObject({ expectedTotal: 0, daysMissed: 0 });
    expect(report.micronutrients.perNutrient).toHaveLength(0);
  });
});
