import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { glyphName, DEFAULT_GLYPH } from "../app/lib/glyph";
import { GLYPHS } from "../app/components/Glyph";
import { LEGACY_EMOJI } from "../app/lib/glyph-legacy";

const ch = (...cp: number[]) => String.fromCodePoint(...cp);
describe("icones", () => {
  it("garde un nom, convertit un emoji deja enregistre, sinon icone par defaut", () => {
    expect(glyphName("salad")).toBe("salad");
    expect(glyphName(ch(0x1f957))).toBe("salad");
    expect(glyphName(ch(0x1f37d, 0xfe0f))).toBe("tools-kitchen-2");
    expect(glyphName(ch(0x1f6ab, 0x1f36c))).toBe("ban");
    expect([glyphName(undefined), glyphName(""), glyphName(ch(0x1f995))]).toEqual([DEFAULT_GLYPH, DEFAULT_GLYPH, DEFAULT_GLYPH]);
  });
  it("chaque nom de la table a son icone", () => {
    expect(Object.values(LEGACY_EMOJI).filter((n) => !(n in GLYPHS))).toEqual([]);
    expect(DEFAULT_GLYPH in GLYPHS).toBe(true);
  });
});

describe("code source", () => {
  const files = readdirSync("app", { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f));
  const src = files.map((f) => [f, readFileSync(`app/${f}`, "utf8")] as const);
  it("aucun emoji", () => {
    const re = /[\p{Emoji_Presentation}\u{1F000}-\u{1FAFF}\u2600-\u27BF\uFE0F]/u;
    expect(src.filter(([, s]) => re.test(s)).map(([f]) => f)).toEqual([]);
  });
  it("chaque nom d'icone ecrit en dur existe", () => {
    const bad = src.flatMap(([f, s]) =>
      [...s.matchAll(/(?:<Glyph name=|\bemoji: ?|\bicon: ?)"([^"]+)"/g)].filter((m) => !(m[1] in GLYPHS)).map((m) => `${f}: ${m[1]}`));
    expect(bad).toEqual([]);
  });
});
