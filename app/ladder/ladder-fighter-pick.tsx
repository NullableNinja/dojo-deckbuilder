// The Corporate Ladder's first run start: choosing who climbs (registered in app/ladder/run-starts.ts).
import { useEffect, useMemo, useRef, useState } from "react";
import { CharacterCard } from "../cards/character-card";
import { ownedFighters } from "../play/fighter-roster";
import { RosterStrip } from "../play/roster-strip";
import { FIGHTERS, portrait, shortName } from "./ladder-fighters";
import { facingProps } from "../cards/card-art";
import { ReferencesNote, TodaysNotice } from "./ladder-references";
import type { RunStartProps } from "./run-starts";
import "./ladder-roster-search.css";
import heroCards from "../../content/hero-cards.json";
import { HeroCard } from "../ui/hero-card";
import { PfScreen, usePfScreen } from "../ui/pf-screen";
import { lastLadderFighter, rememberLadderFighter, useFirstVisit } from "../ui/first-visit";

const ROSTER_FILTERS = ["All", "On loan", "Untried", "Passed"] as const;

/** Choosing who climbs. A tap only selects (outside UX review, point 3: a stray tap used to start a run); the pinned
 * "Clock in as ..." button starts it. On a phone the roster comes first (mobile re-score LD1): the heading, today's
 * Building Notice as one line, then the strip (scrolled to the chosen card), then the hint, search and filters. The
 * Clock in bar sits outside the section, so it pins in landscape too, and carries the chosen fighter's face and name. */
type RosterFilter = (typeof ROSTER_FILTERS)[number];
type FighterRecord = RunStartProps["best"]["byFighter"][string] | undefined;

/** Whether a fighter shows under a roster filter: on loan (not collected), untried (no runs) or passed. */
function inRosterFilter(filter: RosterFilter, record: FighterRecord, owned: boolean) {
  return filter === "All" || (filter === "On loan" && !owned) || (filter === "Untried" && !record?.runs) || (filter === "Passed" && Boolean(record?.passed));
}

/** Keeps the chosen card in the middle of the roster strip, not off its edge (a phone shows the row sideways). */
function useChosenCardCentred(chosenId: string | null) {
  const rosterRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const strip = rosterRef.current?.querySelector<HTMLElement>(".field-pick-roster");
    const card = strip?.querySelector<HTMLElement>("[aria-pressed='true']")?.closest("li");
    if (!strip || !card) return;
    const [box, at] = [strip.getBoundingClientRect(), card.getBoundingClientRect()];
    strip.scrollLeft += at.left + at.width / 2 - (box.left + box.width / 2);
  }, [chosenId]);
  return rosterRef;
}

export function FighterPick({ best, onStart, compact }: RunStartProps) {
  const owned = useMemo(() => new Set(ownedFighters()), []);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<RosterFilter>("All");
  const [chosenId, setChosenId] = useState<string | null>(lastLadderFighter), clockIn = (fighterId: string) => { rememberLadderFighter(fighterId); onStart(fighterId); };
  const query = search.trim().toLowerCase();
  const roster = FIGHTERS.filter((card) => card.name.toLowerCase().includes(query) && inRosterFilter(filter, best.byFighter[card.catalogId], owned.has(card.catalogId)));
  const chosen = FIGHTERS.find((card) => card.catalogId === chosenId) ?? null;
  const chosenRecord = chosen ? best.byFighter[chosen.catalogId] : null;
  const hp = chosen?.stats?.["Starting HP"] ?? chosen?.stats?.HP;
  const rosterRef = useChosenCardCentred(chosenId);
  const finders = <>
    <p className="field-pick-hint" id="field-pick-hint">Any fighter can climb. Fighters you haven't collected are on loan for the run. {compact ? "Swipe the row or search to find one." : "Choose a fighter, then clock in."}</p>
    <div className="field-pick-search"><label htmlFor="field-pick-search">Find a fighter</label>
      <input id="field-pick-search" type="search" placeholder="Name or style" value={search} onChange={(event) => setSearch(event.target.value)} />
      {search && <button type="button" className="button ghost" onClick={() => setSearch("")}>Clear search</button>}
    </div>
    <div className="field-roster-filter" role="group" aria-label="Filter fighters">{ROSTER_FILTERS.map((choice) => <button type="button" key={choice} className="button ghost" aria-pressed={filter === choice} onClick={() => setFilter(choice)}>{choice}</button>)}</div>
    <p className="field-roster-count" role="status">{roster.length} fighter{roster.length === 1 ? "" : "s"} found{roster.length === 0 && " · clear the search or try another filter"}</p>
  </>;
  /* The shared roster strip: one sideways row on a phone, a grid on wide screens (docs/cleanup/plan.md §2.1 #1). */
  const strip = <div ref={rosterRef}><RosterStrip label={`Fighters you can send up the Ladder: ${roster.length}`} items={roster} itemKey={(card) => card.catalogId} wrapWide className="field-pick-roster" renderItem={(card) => {
    const record = best.byFighter[card.catalogId];
    const isChosen = card.catalogId === chosenId;
    const onLoan = !owned.has(card.catalogId);
    const recordText = record ? (record.passed ? `Passed ×${record.passed}` : `Best: Floor ${record.bestFloor}`) : "No runs yet";
    return <button type="button" aria-pressed={isChosen} aria-describedby="field-pick-hint" onClick={() => setChosenId(card.catalogId)} className={[record?.passed ? "is-passed" : "", isChosen ? "is-chosen" : ""].filter(Boolean).join(" ") || undefined}
      aria-label={`${card.name}: ${card.stats?.ATK ?? "?"} ATK, ${card.stats?.DEF ?? "?"} DEF, ${card.stats?.Speed ?? "?"} Speed. ${recordText}.${onLoan ? " On loan." : ""}`}>
      <CharacterCard fighter={card} decorative />
      <span className="field-pick-record">{isChosen && <b aria-hidden="true">✓ </b>}{onLoan ? `On loan · ${recordText}` : recordText}</span>
    </button>;
  }} /></div>;
  const face = chosen ? portrait(chosen.catalogId) : undefined;
  // On a phone, upright or on its side, the pick is a screen (mobile app-feel #1): the heading heads it, the roster and its notes
  // scroll in its body, and Clock in is the action row. Pinned elsewhere only once a fighter is chosen: before that the
  // greyed bar would float over the references note (ladder-8).
  const screen = usePfScreen();
  const clockInRow = <div className={`field-clock-in${chosen && !screen ? " pf-pinned-cta" : ""}`}>
    {chosen && <p className="field-chosen-note">{[owned.has(chosen.catalogId) ? "Owned" : "On loan", hp && `${hp} HP`, `${chosen.stats?.ATK ?? "—"} ATK`, `${chosen.stats?.DEF ?? "—"} DEF`, chosenRecord?.bestFloor ? `Best floor ${chosenRecord.bestFloor}` : "No runs yet"].filter(Boolean).join(" · ")}</p>}
    <button type="button" className="button primary" disabled={!chosen} onClick={() => chosen && clockIn(chosen.catalogId)}>{chosen
      ? <>{face && <img className="field-clock-in__face" src={face} alt="" {...facingProps(face)} />}<span>Clock in as {shortName(chosen.catalogId)}</span> <span aria-hidden="true">→</span></>
      : "Pick a fighter to clock in"}</button>
  </div>;
  const heading = <h2 id="field-pick-title">Choose your field agent</h2>;
  const pick = <>
    {!chosen && <LadderHeroCard fighterId={FIGHTERS[0]?.catalogId} onClockIn={clockIn} />}
    {!screen && heading}
    <TodaysNotice compact={compact} />
    {compact ? <>{strip}{finders}</> : <>{finders}{strip}</>}
    <ReferencesNote best={best} compact={compact} />
  </>;
  // One tree in both layouts (PfScreen passes through off a screen), so the roster and its finders keep their state
  // when the window changes; only the heading and Clock in move between the screen's rows and the page.
  return <>
    <section className={`field-pick${screen ? " is-screen" : ""}`} aria-labelledby="field-pick-title">
      <PfScreen head={screen ? heading : undefined} action={screen ? clockInRow : undefined}>{pick}</PfScreen>
    </section>
    {!screen && clockInRow}
  </>;
}

/** The Ladder's first-visit hero card (content/hero-cards.json): clock in at once as the chosen fighter, or set it aside. */
function LadderHeroCard({ fighterId, onClockIn }: { fighterId: string | undefined; onClockIn: (fighterId: string) => void }) {
  const [firstVisit, dismiss] = useFirstVisit("ladder-hero");
  if (!firstVisit || !fighterId) return null;
  const copy = heroCards.ladderFirstVisit;
  return <HeroCard id="ladder-hero" title={copy.title} body={copy.body} action={copy.button.replace("{fighter}", shortName(fighterId))} onAction={() => { dismiss(); onClockIn(fighterId); }} onDismiss={dismiss} />;
}
