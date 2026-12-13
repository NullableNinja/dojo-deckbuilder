// The Corporate Ladder's first run start: choosing who climbs (registered in app/ladder/run-starts.ts).
import { useMemo, useState } from "react";
import { CharacterCard } from "../cards/character-card";
import { ownedFighters } from "../play/fighter-roster";
import { RosterStrip } from "../play/roster-strip";
import { FIGHTERS, shortName } from "./ladder-fighters";
import { ReferencesNote, TodaysNotice } from "./ladder-references";
import type { RunStartProps } from "./run-starts";
import "./ladder-roster-search.css";

/** Choosing who climbs. A tap only selects (outside UX review, point 3: a stray tap used to start a run); the pinned
 * "Clock in as ..." button starts it. */
export function FighterPick({ best, onStart, compact }: RunStartProps) {
  const owned = useMemo(() => new Set(ownedFighters()), []);
  const [search, setSearch] = useState("");
  const [chosenId, setChosenId] = useState<string | null>(null);
  const query = search.trim().toLowerCase();
  const roster = FIGHTERS.filter((card) => card.name.toLowerCase().includes(query));
  const chosen = FIGHTERS.find((card) => card.catalogId === chosenId) ?? null;
  return <section className="field-pick" aria-labelledby="field-pick-title">
    <h2 id="field-pick-title">Choose your field agent</h2>
    <TodaysNotice />
    <p className="field-pick-hint" id="field-pick-hint">Any fighter can climb. Fighters you haven't collected are on loan for the run. {compact ? "Swipe the row or search to find one." : "Choose a fighter, then clock in."}</p>
    <label className="field-pick-search">Find a fighter <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
    {!roster.length && <p role="status">No fighters match that search.</p>}
    {/* The shared roster strip: one sideways row on a phone, a grid on wide screens (docs/cleanup/plan.md §2.1 #1). */}
    <RosterStrip label={`Fighters you can send up the Ladder: ${roster.length}`} items={roster} itemKey={(card) => card.catalogId} wrapWide className="field-pick-roster" renderItem={(card) => {
      const record = best.byFighter[card.catalogId];
      const isChosen = card.catalogId === chosenId;
      const onLoan = !owned.has(card.catalogId);
      const recordText = record ? (record.passed ? `Passed ×${record.passed}` : `Best: Floor ${record.bestFloor}`) : "No runs yet";
      return <button type="button" aria-pressed={isChosen} aria-describedby="field-pick-hint" onClick={() => setChosenId(card.catalogId)} className={[record?.passed ? "is-passed" : "", isChosen ? "is-chosen" : ""].filter(Boolean).join(" ") || undefined}
        aria-label={`${card.name}: ${card.stats?.ATK ?? "?"} ATK, ${card.stats?.DEF ?? "?"} DEF, ${card.stats?.Speed ?? "?"} Speed. ${recordText}.${onLoan ? " On loan." : ""}`}>
        <CharacterCard fighter={card} decorative />
        <span className="field-pick-record">{isChosen && <b aria-hidden="true">✓ </b>}{onLoan ? `On loan · ${recordText}` : recordText}</span>
      </button>;
    }} />
    <ReferencesNote best={best} compact={compact} />
    {/* Pinned only once a fighter is chosen: before that the greyed bar would float over the references note (ladder-8). */}
    <div className={`field-clock-in${chosen ? " pf-pinned-cta" : ""}`}>
      <button type="button" className="button primary" disabled={!chosen} onClick={() => chosen && onStart(chosen.catalogId)}>{chosen ? <>Clock in as {shortName(chosen.catalogId)} <span aria-hidden="true">→</span></> : "Pick a fighter to clock in"}</button>
    </div>
  </section>;
}
