import { describe, it, expect } from "vitest";
import { addDays, applyResume, isIsoDate, isPaused, restartSuggestion, resumeShare, sanitizePause, sanitizeResume } from "../app/lib/pause";
import { defaultGoals } from "../app/lib/nutrition";

const goals = { ...defaultGoals(), dailyCalories: 2000, proteinGrams: 150, carbsGrams: 200, fatGrams: 60, stepsGoal: 10000 };
const plan = { startDate: "2026-12-20", days: 10, calories: true };

describe("pause", () => {
  it("dates reelles et changement d'annee", () => {
    expect(isIsoDate("2026-02-30")).toBe(false);
    expect(isIsoDate("2026-12-26")).toBe(true);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-29", 1)).toBe("2026-03-30");
  });
  it("bornes incluses, pause ouverte", () => {
    const p = [{ from: "2026-12-01", to: "2026-12-05" }, { from: "2026-12-20", to: null }];
    expect(["2026-11-30", "2026-12-01", "2026-12-05", "2026-12-06", "2027-01-01"].map((d) => isPaused(p, d))).toEqual([false, true, true, false, true]);
  });
  it("remontee progressive puis objectif habituel", () => {
    expect(resumeShare(plan, "2026-12-19")).toBe(1);
    expect(resumeShare(plan, "2026-12-25")).toBe(0.5);
    const first = applyResume(goals, plan, "2026-12-20");
    expect([first.dailyCalories, first.stepsGoal, first.proteinGrams, first.carbsGrams, first.fatGrams]).toEqual([1800, 6000, 150, 180, 54]);
    expect(applyResume(goals, plan, "2026-12-30")).toBe(goals);
    expect(applyResume(goals, null, "2026-12-20")).toBe(goals);
    expect(goals.dailyCalories).toBe(2000);
  });
  it("calories : optionnelles, plancher 1200, jamais au-dessus de l'objectif", () => {
    expect(applyResume(goals, { ...plan, calories: false }, "2026-12-20").dailyCalories).toBe(2000);
    expect(applyResume({ ...goals, dailyCalories: 1250 }, plan, "2026-12-20").dailyCalories).toBe(1200);
    expect(applyResume({ ...goals, dailyCalories: 1100 }, plan, "2026-12-20").dailyCalories).toBe(1100);
  });
  it("propose la reprise apres 5 jours vides, pas apres 4", () => {
    expect(restartSuggestion(["2026-12-20"], [], null, "2026-12-26")).toEqual({ from: "2026-12-21", to: "2026-12-25", days: 5, pauseId: null });
    expect(restartSuggestion(["2026-12-21"], [], null, "2026-12-26")).toBeNull();
    expect(restartSuggestion([], [], null, "2026-12-26")).toBeNull();
  });
  it("propose encore si la saisie a repris depuis 3 jours au plus", () => {
    expect(restartSuggestion(["2026-12-10", "2026-12-24", "2026-12-25"], [], null, "2026-12-26")?.to).toBe("2026-12-23");
    expect(restartSuggestion(["2026-12-10", "2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25"], [], null, "2026-12-26")).toBeNull();
  });
  it("ne repropose pas : deja repris, deja declare, ou en pause", () => {
    expect(restartSuggestion(["2026-12-10"], [], { ...plan, startDate: "2026-12-26" }, "2026-12-26")).toBeNull();
    expect(restartSuggestion(["2026-12-10"], [{ id: "a", from: "2026-12-11", to: null, reason: "" }], null, "2026-12-26")).toBeNull();
  });
  it("pause declaree qui vient de finir", () => {
    const p = [{ id: "a", from: "2026-12-11", to: "2026-12-25", reason: "" }];
    expect(restartSuggestion(["2026-12-10"], p, null, "2026-12-26")).toEqual({ from: "2026-12-11", to: "2026-12-25", days: 15, pauseId: "a" });
    expect(restartSuggestion(["2026-12-10"], p, { ...plan, startDate: "2026-12-26" }, "2026-12-26")).toBeNull();
  });
  it("entrees refusees", () => {
    expect(sanitizePause({ from: "2026-12-05", to: "2026-12-01" })).toBeNull();
    expect(sanitizePause({ from: "x" })).toBeNull();
    expect(sanitizePause(null)).toBeNull();
    expect(sanitizePause({ from: "2026-12-01", to: null, reason: " vacances " })).toEqual({ from: "2026-12-01", to: null, reason: "vacances" });
    expect(sanitizeResume({ days: 8 }, "2026-12-26")).toBeNull();
    expect(sanitizeResume({ days: 7 }, "2026-12-26")).toEqual({ startDate: "2026-12-26", days: 7, calories: true });
  });
});
