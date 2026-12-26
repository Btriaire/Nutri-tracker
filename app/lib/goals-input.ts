import type { NutritionGoals, UserProfile } from "./types";

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

const NUMERIC_FIELDS = [
  "dailyCalories",
  "proteinGrams",
  "carbsGrams",
  "fatGrams",
  "fiberGrams",
  "sugarGrams",
  "sodiumMg",
  "saturatedFatGrams",
  "waterMl",
  "targetWeightKg",
  "stepsGoal",
  "sleepGoalMin",
  "age",
  "heightCm",
  "currentWeightKg",
  "weeklyAlcoolUnitsGoal",
  "glucoseTargetMinMmol",
  "glucoseTargetMaxMmol",
] as const;

const OTHER_ALLOWED_FIELDS = [
  "targetDate",
  "weeklyGoal",
  "activityLevel",
  "gender",
  "plan",
  "activityPlan",
  "deductBurnedCalories",
  "intermittentFasting",
  "alcoholTracking",
  "glucoseTracking",
] as const;

export function pickGoals(input: unknown): Partial<NutritionGoals> | null {
  if (!isPlainObject(input)) return null;

  const result: Record<string, unknown> = {};

  for (const key of NUMERIC_FIELDS) {
    const value = input[key];
    if (value === undefined) continue;

    if (key === "targetWeightKg" && value === null) {
      result[key] = null;
      continue;
    }

    if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 100000) {
      return null;
    }

    result[key] = value;
  }

  for (const key of OTHER_ALLOWED_FIELDS) {
    const value = input[key];
    if (value !== undefined) {
      result[key] = value;
    }
  }

  return result as Partial<NutritionGoals>;
}

export function pickProfile(
  input: unknown
): (Partial<Omit<UserProfile, "goals">> & { goals?: Partial<NutritionGoals> }) | null {
  if (!isPlainObject(input)) return null;

  const result: Record<string, unknown> = {};

  const profileFields = [
    "displayName",
    "photoUrl",
    "chartPrefs",
    "dietProgram",
    "mealSlots",
    "eggProgram",
    "mealShares",
  ] as const;

  for (const key of profileFields) {
    const value = input[key];
    if (value !== undefined) {
      result[key] = value;
    }
  }

  if (input["goals"] !== undefined) {
    const goals = pickGoals(input["goals"]);
    if (goals === null) return null;
    result["goals"] = goals;
  }

  return result as (Partial<Omit<UserProfile, "goals">> & { goals?: Partial<NutritionGoals> });
}
