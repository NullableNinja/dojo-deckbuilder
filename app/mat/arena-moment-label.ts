// The text of a floating number on a fighter's card (app/mat/arena-card-fx.tsx). Engine events do not all carry an amount
// (the Second Printing's Rush Order draw does not), so a label with no finite amount keeps only its words, or is not
// shown at all: it never reads "undefined" or "NaN".

/** `sign` + amount + `words` ("+2 CARD"); with no finite amount, `fallback` (by default the words), or null. */
export function momentLabel(sign: string, amount: number | undefined, words?: string, fallback: string | undefined = words): string | null {
  if (amount === undefined || !Number.isFinite(amount)) return fallback ?? null;
  return words ? `${sign}${amount} ${words}` : `${sign}${amount}`;
}
