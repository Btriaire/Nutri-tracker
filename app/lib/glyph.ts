import { LEGACY_EMOJI } from "./glyph-legacy";

export const DEFAULT_GLYPH = "tools-kitchen-2";

export function glyphName(value: string | null | undefined): string {
  const v = (value ?? "").trim();
  if (v.length === 0) return DEFAULT_GLYPH;
  if (/^[a-z][a-z0-9-]*$/.test(v)) return v;
  const cp = v.codePointAt(0);
  if (cp === undefined) return DEFAULT_GLYPH;
  const key = cp.toString(16);
  return LEGACY_EMOJI[key] ?? DEFAULT_GLYPH;
}
