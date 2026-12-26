import { describe, it, expect } from "vitest";
import { onlyKnown } from "../app/lib/keep-known";

describe("onlyKnown", () => {
  it("retire null, undefined, NaN et listes vides, pour qu'un merge ne les ecrase pas", () => {
    expect(onlyKnown({ a: null, b: undefined, c: NaN, d: [], e: 5, f: "x", g: [1], h: false })).toEqual({ e: 5, f: "x", g: [1], h: false });
  });
  it("retire zero seulement pour les cles demandees", () => {
    expect(onlyKnown({ steps: 0, wakeups: 0 }, ["steps"])).toEqual({ wakeups: 0 });
    expect(onlyKnown({ steps: 12 }, ["steps"])).toEqual({ steps: 12 });
  });
  it("garde les objets speciaux tels quels et ne modifie pas l'entree", () => {
    const d = new Date(0), input = { d, n: null };
    expect(onlyKnown(input).d).toBe(d);
    expect(input).toEqual({ d, n: null });
  });
});
