// What a bout pays on Auto, in plain words (owner priority B; lead, Dec 22): every number read from the Auto pay rules
// (content/packs.json earnRules.autoPlay and the watched level weight). Shown before Fight by app/career/auto-pay-line.tsx.
import packsJson from "../../content/packs.json" with { type: "json" };

type AutoRules = { allAutoMeritShare: number; ticketsNeedSelfShare: number };
type Weights = { watched?: number };
const RULES = (packsJson.earnRules as unknown as { autoPlay: AutoRules }).autoPlay;
const WATCHED = (packsJson.earnRules as unknown as { clearance?: { weights?: Weights } }).clearance?.weights?.watched ?? 1;

const share = (value: number) => (value === 0.5 ? "half the turns" : `${Math.round(value * 100)}% of the turns`);

type Styles = { default: string; styles: { id: string; name: string }[] };

/** The Daily Bout's note (lead, Dec 22; docs/decisions/daily-auto-goal.md): Auto aims for the day's challenge, and the
 *  default style, measured best at it, is named from content/auto-styles.json. */
export function dailyAutoNote(styles: Styles) {
  const best = styles.styles.find((style) => style.id === styles.default)?.name ?? "the default style";
  return `Auto aims for today's challenge. ${best} is best at it.`;
}

/** "80% Merit, no Booster Ticket unless you play half the turns. Watch it for full level credit." */
export function autoPayWords(rules: AutoRules = RULES, watched = WATCHED) {
  const credit = watched >= 1 ? "full level credit" : `${Math.round(watched * 100)}% level credit`;
  return `${Math.round(rules.allAutoMeritShare * 100)}% Merit, no Booster Ticket unless you play ${share(rules.ticketsNeedSelfShare)}. Watch it for ${credit}.`;
}
