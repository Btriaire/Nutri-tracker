import { describe, it, expect } from "vitest";
import { pickMentalHealth } from "../app/lib/mental-health-input";

describe("saisie bien-etre", () => {
  it("ne garde que les champs connus et valides", () => {
    expect(pickMentalHealth({ mood: 4, energy: "3", focus: NaN, moodX: -0.4, tags: ["a", 1, "b"], notes: "ok", userId: "owner", loggedAt: 1, date: "2026-12-26" }))
      .toEqual({ mood: 4, moodX: -0.4, tags: ["a", "b"], notes: "ok" });
  });
  it("borne les tailles et refuse le reste", () => {
    const r = pickMentalHealth({ tags: Array(50).fill("t"), notes: "x".repeat(9000) });
    expect([r?.tags?.length, r?.notes?.length]).toEqual([20, 5000]);
    expect([pickMentalHealth(null), pickMentalHealth([]), pickMentalHealth("x")]).toEqual([null, null, null]);
  });
});
