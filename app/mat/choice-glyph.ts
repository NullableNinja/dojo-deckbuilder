// A choice sheet option as a glyph tile (W2-16, docs/design/design-study-2026-12.md MAT-16): the glyph ("+1 Focus") is
// read from the option's own label by pattern, never from a card or fighter, and the result line says what is left of
// the label and, for a seat stat the mat knows (Focus, HP), what it becomes. Pure, so it is tested in Node. Presentation
// only: the option and its id are unchanged.

export type OptionGlyph = { glyph: string; tone: "gain" | "cost"; result: string | null };
type SeatStats = { focus: number; hp: number; maxHp: number } | null;

/** "Gain 2 Focus", anywhere in the label (after "Skip this Kata's effect: ", say). */
const GAIN = /^(?:(.*?):\s*)?gain (\d+) ([A-Za-z][A-Za-z ]*?)\s*$/i;
/** "Pay 2 Focus" as the whole label. */
const PAY = /^pay (\d+) ([A-Za-z][A-Za-z ]*?)\s*$/i;
/** "Spend your Tempo: +2 Guard", "Sign it: play on at ×2": a signed amount and an optional noun ending the label. */
const SIGNED = /^(.*?):?\s*([+×]\d+)(?:\s+([A-Z][A-Za-z ]*?))?\s*$/;

/** What a seat stat becomes, "Focus 3 → 4", for the stats the seat carries; null for any other noun. */
function projection(noun: string, delta: number, seat: SeatStats): string | null {
  if (!seat) return null;
  const stat = noun.trim().toLowerCase();
  if (stat === "focus") return `Focus ${seat.focus} → ${Math.max(0, seat.focus + delta)}`;
  if (stat === "hp") return `HP ${seat.hp} → ${Math.min(seat.maxHp, Math.max(0, seat.hp + delta))}`;
  return null;
}

const joined = (...parts: (string | null | undefined)[]) => parts.map((part) => part?.trim()).filter(Boolean).join(" · ") || null;

/** The glyph tile for one option label, or null when the label carries no amount (it stays a plain text option). */
export function optionGlyph(label: string, seat: SeatStats): OptionGlyph | null {
  const gain = label.match(GAIN);
  if (gain) {
    const [, before, amount, noun] = gain;
    return { glyph: `+${amount} ${noun}`, tone: "gain", result: joined(before, projection(noun, Number(amount), seat)) };
  }
  const pay = label.match(PAY);
  if (pay) {
    const [, amount, noun] = pay;
    return { glyph: `−${amount} ${noun}`, tone: "cost", result: projection(noun, -Number(amount), seat) };
  }
  const signed = label.match(SIGNED);
  if (signed) {
    const [, before, amount, noun] = signed;
    return { glyph: noun ? `${amount} ${noun}` : amount, tone: "gain", result: joined(before) };
  }
  return null;
}
