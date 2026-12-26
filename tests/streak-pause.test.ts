import { describe, it, expect } from "vitest";
import { computeCurrentStreak, computeLongestStreak } from "../app/lib/streak";

const flags = (s: string, c: string) => s.split("").map((x) => x === c); // index 0 = aujourd'hui
const run = (s: string) => computeCurrentStreak(flags(s, "x"), flags(s, "p"));

describe("serie et pause", () => {
  it("une pause ne casse pas la serie et ne l'allonge pas", () => {
    expect(run("xxppppppxxx..")).toEqual({ currentStreak: 5, restDaysUsed: 0 });
  });
  it("aujourd'hui en pause, puis serie", () => {
    expect(run("pppxxx..")).toEqual({ currentStreak: 3, restDaysUsed: 0 });
  });
  it("aujourd'hui vide, hier en pause", () => {
    expect(run(".ppxxx..")).toEqual({ currentStreak: 3, restDaysUsed: 0 });
  });
  it("aujourd'hui et hier vides : serie cassee, comme sans pause", () => {
    expect(run("..xxx").currentStreak).toBe(0);
  });
  it("record : la pause relie deux series, un vrai trou les separe", () => {
    const dates = ["2026-12-01", "2026-12-02", "2026-12-10", "2026-12-11", "2026-12-12"];
    expect(computeLongestStreak(dates, [])).toBe(3);
    expect(computeLongestStreak(dates, [{ from: "2026-12-03", to: "2026-12-09" }])).toBe(5);
    expect(computeLongestStreak(dates, [{ from: "2026-12-04", to: "2026-12-09" }])).toBe(3);
    expect(computeLongestStreak([], [])).toBe(0);
  });
});
