import { describe, it, expect } from "vitest";
import { pickGoals, pickProfile } from "../app/lib/goals-input";

describe("champs acceptes par /api/goals", () => {
  it("garde les objectifs connus, jette le reste", () => {
    expect(pickGoals({ dailyCalories: 2100, stepsGoal: 8000, isAdmin: true, "a.b": 1 })).toEqual({ dailyCalories: 2100, stepsGoal: 8000 });
    expect(pickGoals({ intermittentFasting: { enabled: true, durationH: 16, days: [1] }, deductBurnedCalories: false })).toEqual({ intermittentFasting: { enabled: true, durationH: 16, days: [1] }, deductBurnedCalories: false });
    expect(pickGoals({ targetWeightKg: null })).toEqual({ targetWeightKg: null });
  });
  it("refuse les nombres impossibles", () => {
    expect(pickGoals({ dailyCalories: -5 })).toBeNull();
    expect(pickGoals({ dailyCalories: "2000" })).toBeNull();
    expect(pickGoals({ proteinGrams: NaN })).toBeNull();
    expect(pickGoals("x")).toBeNull();
    expect(pickGoals([])).toBeNull();
  });
  it("profil : jamais integrations, email, resume ou streakCache", () => {
    expect(pickProfile({ displayName: "A", integrations: { appleHealth: { token: "t" } }, email: "x", resume: {}, streakCache: {} })).toEqual({ displayName: "A" });
    expect(pickProfile({ goals: { age: 40, foo: 1 } })).toEqual({ goals: { age: 40 } });
    expect(pickProfile({ eggProgram: null })).toEqual({ eggProgram: null });
    expect(pickProfile({ goals: { age: -1 } })).toBeNull();
    expect(pickProfile(null)).toBeNull();
  });
});
