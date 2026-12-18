// The Rules reader's pocket reference: four tear-off cards (the round, the combat formula, rule priority, the golden
// rule), each with a way to its chapter.
import { COMBAT_FORMULA_TEXT, PHASES, RULE_PRIORITY } from "../cards/canonical-presentation";
import { RULE_CHAPTERS } from "./rule-chapters";

const GOLDEN_RULE = RULE_CHAPTERS.flatMap((chapter) => [...chapter.intro, ...chapter.sections.flatMap((section) => section.content)])
  .flatMap((block) => block.kind === "table" ? block.rows.flat().map(String) : [])
  .find((text) => text.startsWith("THE GOLDEN RULE\n"))
  ?.replace("THE GOLDEN RULE\n", "") ?? "";

/** Open on wide screens; folded to its one-line summary on a phone, so the chapter starts on screen one. */
export function PocketReference({ onOpen, folded }: { onOpen: (chapterNumber: number, sectionId?: string) => void; folded: boolean }) {
  const formulaLines = COMBAT_FORMULA_TEXT.split(/(?<=\.)\s+/).filter(Boolean);
  return <details className="pocket-reference" open={!folded}>
    <summary><span className="eyebrow">Pocket reference</span><b>Round phases, combat math, rule priority and the golden rule</b><span className="pocket-reference-toggle" aria-hidden="true" /></summary>
    <div className="pocket-cards">
      <article className="pocket-card pocket-card--phases">
        <h3>The H.I.Y.A.H. round</h3>
        <ol>{PHASES.map((phase) => <li key={phase.name}><b aria-hidden="true">{phase.letter}</b><span><strong>{phase.name}</strong> {phase.when}</span></li>)}</ol>
        <button type="button" onClick={() => onOpen(6)}>Chapter 06 <span aria-hidden="true">→</span></button>
      </article>
      <article className="pocket-card pocket-card--formula">
        <h3>Final combat formula</h3>
        <ul>{formulaLines.map((line) => <li key={line}>{line}</li>)}</ul>
        <button type="button" onClick={() => onOpen(8, "final-combat-formula")}>Chapter 08 <span aria-hidden="true">→</span></button>
      </article>
      <article className="pocket-card pocket-card--priority">
        <h3>Rule priority</h3>
        <ol className="pocket-numbered">{RULE_PRIORITY.slice(0, 4).map((line) => <li key={line}>{line}</li>)}</ol>
        <button type="button" onClick={() => onOpen(15, "repeating-loops")}>Chapter 15 <span aria-hidden="true">→</span></button>
      </article>
      <article className="pocket-card pocket-card--golden">
        <h3>The golden rule</h3>
        <p>{GOLDEN_RULE}</p>
        <span className="pocket-card-stamp" aria-hidden="true">The card wins</span>
        <button type="button" onClick={() => onOpen(1)}>Chapter 01 <span aria-hidden="true">→</span></button>
      </article>
    </div>
  </details>;
}
