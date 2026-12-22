// What a bout pays on Auto, in plain words (owner priority B; lead, Dec 22): Auto you watch pays as by hand, and Auto
// you skip still earns its Merit (content/packs.json earnRules.fullPay). Shown before Fight by
// app/career/auto-pay-line.tsx, in the modes bounded by their content (the Daily Bout, the Job Board), which always pay
// Auto in full: no allowance to tell.

type Styles = { default: string; styles: { id: string; name: string }[] };

/** The Daily Bout's note (lead, Dec 22; docs/decisions/daily-auto-goal.md): Auto aims for the day's challenge, and the
 *  default style, measured best at it, is named from content/auto-styles.json. */
export function dailyAutoNote(styles: Styles) {
  const best = styles.styles.find((style) => style.id === styles.default)?.name ?? "the default style";
  return `Auto aims for today's challenge. ${best} is best at it.`;
}

/** "Watch it and Auto pays the same as playing yourself: …". Told positively (the owner found "Auto pays X%" demeaning). */
export function autoPayWords() {
  return "Watch it and Auto pays the same as playing yourself: Merit, Booster Tickets and full level credit. Skipped, it still earns its Merit.";
}
