// A fighter's printed ability text, split into its Belt-gated powers for display.
// "White — Name: text Green — Name: text" becomes two powers; plain text is one power available from the start.
// Presentation only: the engine reads the structured effects, never this text.

export type FighterPower = { belt: string | null; name: string | null; text: string };

const BELT_PART = /(White|Gold|Orange|Green|Purple|Blue|Red|Brown|Black)\s+—\s+([^:]+):\s*/g;

export function fighterPowers(rulesText: string | null | undefined): FighterPower[] {
  const text = (rulesText ?? "").trim();
  if (!text) return [];
  const marks = [...text.matchAll(BELT_PART)];
  if (!marks.length) return [{ belt: null, name: null, text }];
  return marks.map((mark, index) => {
    const start = (mark.index ?? 0) + mark[0].length;
    const end = index + 1 < marks.length ? marks[index + 1].index ?? text.length : text.length;
    return { belt: mark[1], name: mark[2].trim(), text: text.slice(start, end).trim() };
  });
}
