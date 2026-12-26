import { describe, it, expect } from "vitest";
import { mealForHour, normalizeEntry, normalizeEntries } from "../app/lib/food-entry";
import { calcTotals } from "../app/lib/nutrition";
import type { FoodEntry } from "../app/lib/types";
import { foodEntry } from "./fixtures";

const sec = new Date(2026, 11, 26, 12, 30).getTime() / 1000;
const flat = { id: "vibefit-1", name: "Barre", calories: 210, proteinG: 20, carbsG: 18, fatG: 7, fiberG: 0, sugarG: 3, source: "vibefit", loggedAt: { seconds: sec } } as unknown as FoodEntry;

describe("entree VibeFit a plat", () => {
  it("devient une entree normale", () => {
    const e = normalizeEntry(flat);
    expect(e.nutrition).toMatchObject({ calories: 210, proteinG: 20, carbsG: 18, fatG: 7, sugarG: 3 });
    expect([e.meal, e.servingGrams, e.foodId]).toEqual(["lunch", 100, "vibefit"]);
  });
  it("une entree normale n'est pas touchee", () => {
    const e = foodEntry({});
    expect(normalizeEntry(e)).toBe(e);
  });
  it("le total du jour additionne les deux sources sans planter", () => {
    const e = foodEntry({ nutrition: { calories: 500, proteinG: 30, carbsG: 50, fatG: 10, fiberG: 5 } });
    expect(calcTotals([e, flat]).calories).toBe(710);
  });
  it("cas limites", () => {
    expect([10, 11, 15, 18].map(mealForHour)).toEqual(["breakfast", "lunch", "snacks", "dinner"]);
    expect(normalizeEntries(undefined)).toEqual([]);
    expect(normalizeEntry({ id: "x", name: "?" } as unknown as FoodEntry).nutrition.calories).toBe(0);
  });
});
