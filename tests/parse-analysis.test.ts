import { describe, it, expect } from "vitest";
import { parseAnalysis } from "../app/lib/parse-analysis";

describe("parseAnalysis", () => {
  it("decoupe les titres numerotes ou non, avec ou sans emoji", () => {
    const old = `${String.fromCodePoint(0x1f37d, 0xfe0f)} **Nutrition** — Bon.\nSuite.\n\n2. **Poids & Composition** : Stable.\n**Récupération** Sommeil court.`;
    expect(parseAnalysis(old)).toEqual([
      { icon: "tools-kitchen-2", title: "Nutrition", body: "Bon.\nSuite." },
      { icon: "scale", title: "Poids & Composition", body: "Stable." },
      { icon: "moon", title: "Récupération", body: "Sommeil court." },
    ]);
  });
  it("icone selon le titre, puis icone neutre", () => {
    const icon = (t: string) => parseAnalysis(`**${t}** x`)[0].icon;
    expect([icon("Activité & Performance"), icon("Plan d'action"), icon("Divers")]).toEqual(["run", "target", "notes"]);
  });
  it("garde le texte sans titre et le gras au milieu d'une ligne", () => {
    expect(parseAnalysis("Bonjour **gras** ici")).toEqual([{ icon: "", title: "", body: "Bonjour **gras** ici" }]);
    expect(parseAnalysis("  ")).toEqual([]);
  });
});
