// The Card Forge's plain words: a game word that opens its one-line definition (content/forge-guide.json `terms`) with
// the Glossary behind it, and the Forge Five in one short line with "Which matches?" folded behind it. The word is a
// real button with a 44 px tap area that does not change the line height around it.
import { useState } from "react";
import { slugOf } from "../platform/slug.ts";
import { DetailModal } from "../ui/detail-modal";
import { forgeTerm } from "./forge-flow";
import { FORGE_FIVE_POLICY } from "./forge-five";
import { navigate } from "../shell/routing";

/** A game word in a sentence; tapping it opens what it means. Unknown words are plain text. */
export function ForgeTerm({ word, children }: { word: string; children?: string }) {
  const [open, setOpen] = useState(false);
  const term = forgeTerm(word);
  if (!term) return <>{children ?? word}</>;
  return <>
    <button type="button" className="forge-term" aria-haspopup="dialog" onClick={() => setOpen(true)}>{children ?? word}</button>
    {open && <DetailModal eyebrow="What it means" title={word} accent="gold" variant="sheet" closeLabel={`Close: ${word}`} onClose={() => setOpen(false)}>
      <p className="forge-term-line">{term.line}</p>
      <button type="button" className="text-link forge-term-more" onClick={() => { setOpen(false); navigate({ page: "manual", tab: "terms", entry: slugOf(term.glossary) }); }}>Open the Field Manual</button>
    </DetailModal>}
  </>;
}

/** The activities whose matches deal the Forge Five, in plain words (content/card-forge.json `forgeFive`). */
const ACTIVITY_WORDS: Record<string, string> = {
  play: "Quick Duel and the other Play formats", personnel: "Personnel sparring", story: "Story Mode chapters",
  "field-test": "the Corporate Ladder", contract: "Job Board contracts", dispatch: "Job Board dispatches",
};
const plainList = (items: string[]) => items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;

/** "Starred cards show up in the Market of your own matches", the heads-up, and the full list behind "Which matches?". */
export function FiveMatches() {
  const matches = plainList(FORGE_FIVE_POLICY.activities.map((id) => ACTIVITY_WORDS[id]).filter(Boolean));
  return <div className="forge-five-notes">
    <p className="forge-heads-up"><b>Heads up:</b> the computer can buy your card from the Market too.</p>
    <details className="forge-which">
      <summary>Which matches?</summary>
      <p>Your Forge Five join the Market in {matches}. Either side may buy them at the Forge's price, and those matches pay as usual. Shared tables (the Daily Bout, Boss Blitz Cases, friend duels, Kata Problems, Orientation Day) never deal them, and neither do Story Mode runs yet. A switch on the Play setup leaves them out of a match.</p>
    </details>
  </div>;
}
