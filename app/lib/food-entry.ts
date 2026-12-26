import type { FoodEntry, FoodNutrition, MealType } from "./types";

export function mealForHour(hour: number): MealType {
  if (hour < 11) return "breakfast";
  if (hour < 15) return "lunch";
  if (hour < 18) return "snacks";
  return "dinner";
}

export function normalizeEntry(e: FoodEntry): FoodEntry {
  if (e.nutrition && typeof e.nutrition === "object" && e.meal && e.meal.length > 0) {
    return e;
  }

  const flat = e as unknown as Record<string, unknown>;

  const toFiniteNumber = (val: unknown, fallback: number): number => {
    if (typeof val === "number" && Number.isFinite(val)) {
      return val;
    }
    return fallback;
  };

  let nutrition: FoodNutrition;
  if (e.nutrition && typeof e.nutrition === "object") {
    nutrition = e.nutrition;
  } else {
    nutrition = {
      calories: toFiniteNumber(flat.calories, 0),
      proteinG: toFiniteNumber(flat.proteinG, 0),
      carbsG: toFiniteNumber(flat.carbsG, 0),
      fatG: toFiniteNumber(flat.fatG, 0),
      fiberG: toFiniteNumber(flat.fiberG, 0),
      sugarG: toFiniteNumber(flat.sugarG, 0)
    };
  }

  let meal: MealType;
  if (e.meal && e.meal.length > 0) {
    meal = e.meal;
  } else {
    const loggedAt = flat.loggedAt;
    let hour: number | null = null;
    if (loggedAt && typeof loggedAt === "object") {
      const ts = loggedAt as Record<string, unknown>;
      const sec = ts.seconds ?? ts._seconds;
      if (typeof sec === "number" && Number.isFinite(sec)) {
        hour = new Date(sec * 1000).getHours();
      }
    }
    meal = hour !== null ? mealForHour(hour) : "snacks";
  }

  const foodId = e.foodId || "vibefit";
  const servingLabel = e.servingLabel || "1 portion";
  const servingGrams = toFiniteNumber(e.servingGrams, 100);
  const servingQty = e.servingQty || 1;
  const servingUnit = e.servingUnit || "portion";

  return {
    ...e,
    nutrition,
    meal,
    foodId,
    servingLabel,
    servingGrams,
    servingQty,
    servingUnit
  };
}

export function normalizeEntries(entries: FoodEntry[] | undefined | null): FoodEntry[] {
  if (!Array.isArray(entries)) {
    return [];
  }
  return entries.map(normalizeEntry);
}
