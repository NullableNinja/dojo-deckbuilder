// What a bout pays on Auto, in plain words, before Fight (owner priority B, "Auto must not be punished"; lead, Dec 22):
// the Daily Bout and the Job Board say up front that Auto you watch pays as by hand (content/packs.json
// earnRules.fullPay). The words are app/career/auto-pay-words.ts; the ⓘ opens the Field Manual's Auto battle.
import { autoPayWords } from "./auto-pay-words.ts";
import { Term } from "../ui/term-lazy";

/** The line itself: "On Auto ⓘ: …", where the ⓘ explains Auto battle in the Field Manual. `note`: what Auto does in
 *  this mode, said after the pay (the Daily Bout: it aims for the day's challenge). */
export function AutoPayLine({ className = "auto-pay-line", note }: { className?: string; note?: string }) {
  return <p className={className}><Term id="auto-battle"><b>On Auto</b></Term>: {autoPayWords()}{note && ` ${note}`}</p>;
}
