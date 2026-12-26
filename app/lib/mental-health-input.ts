export interface MentalHealthInput {
  stressLevel?: number;
  energy?: number;
  mood?: number;
  moodX?: number;
  moodY?: number;
  anxiety?: number;
  focus?: number;
  sleepQuality?: number;
  social?: number;
  tags?: string[];
  notes?: string;
}

export function pickMentalHealth(input: unknown): MentalHealthInput | null {
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    return null;
  }

  const record = input as Record<string, unknown>;
  const result: MentalHealthInput = {};

  const numericKeys: Array<keyof MentalHealthInput> = [
    "stressLevel",
    "energy",
    "mood",
    "moodX",
    "moodY",
    "anxiety",
    "focus",
    "sleepQuality",
    "social",
  ];

  for (const key of numericKeys) {
    const value = record[key];
    if (typeof value === "number" && Number.isFinite(value)) {
      (result as Record<string, unknown>)[key] = value;
    }
  }

  const tagsValue = record["tags"];
  if (Array.isArray(tagsValue)) {
    const tags = tagsValue.filter((t): t is string => typeof t === "string").slice(0, 20);
    if (tags.length > 0) {
      result.tags = tags;
    }
  }

  const notesValue = record["notes"];
  if (typeof notesValue === "string") {
    result.notes = notesValue.slice(0, 5000);
  }

  return result;
}
