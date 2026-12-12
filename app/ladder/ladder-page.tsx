// The Field Test (#fieldtest): a roguelite run, one stop at a time. Pick a fighter, then walk six floors: bouts
// (auto-battle in a blink, or fight it yourself on the mat), boons (pick one of three), the Supply Closet, the
// Infirmary and a boss at the end of each floor. Your HP, deck changes and perks carry; one Spare Uniform buys a retry.
// Each floor opens with its briefing, each bout with the fighters' face-off, and an auto-battle is told as a short
// story with its payroll. A finished run files a commendation; every fighter keeps their own Field Test record, and
// fighters who reach the references floor vouch for later runs with extra Max HP.
// Ladder v2 (docs/ladder-v2/contract.md): half floors between the floors (a landing, a fork into two routes, the
// merchant, a Coffee Break and the door), grudge matches off the clock, the Infirmary's choice, Petty Cash, elite twists
// and boss Cases, and the day's Building Notice. Every stop is drawn from what app/ladder/ladder-run.ts deals; nothing here
// reads a card, event or layout ID.
import { useEffect, useMemo, useRef, useState } from "react";
import { FIELD_TEST_KEY } from "./ladder-status";
import { watchRecord } from "../result/watched-record";
import cardsJson from "../data/cards.json";
import { artistUrl, facingProps, fighterIllustrationUrl } from "../cards/card-art";
import { CharacterCard } from "../cards/character-card";
import { careerStore, economy, matchIdFor, type Payroll } from "../career/career";
import { PayrollReceipt } from "../career/career-payroll";
import { cardMotionDisabled } from "../cards/card-motion";
import type { EngineSession } from "../mat/engine-session";
import { koStory } from "../replay/ko-story.ts";
import { MatchResult } from "../result/match-result";
import { LeadOn } from "../result/result-primary";
import { recordForgeMatch, type ForgeMatchRecord } from "../forge/forge-ledger-record";
import { useFaceOffBanter } from "../mat/banter-runtime";
import { fighterShortName, ownedFighters } from "../play/fighter-roster";
import { matchTable } from "../result/match-edition";
import { opponentHpWords } from "../career/spare-uniform";
import { bossTitle, boutSetup, buyOffer, canAfford, chooseInfirmary, chooseLane, eliteDrops, errandOutcome, forkFor, halfFloorFor, infirmaryFor, leaveShop, pettyCash, rivalFor, cardName, chooseIncident, currentStop, endingFor, incidentFor, isFight, rerollOffers, rerollsLeft, flavorFor, floorsCleared, FLOORS, newRun, offersFor, passStop, placeWords, readFieldTest, recordBout, references, runForgeFive, shopFor, stopsFor, takeOffer, todaysNotice, twistFor, writeFieldTest, type FieldBest, type FieldRun, type Stop } from "./ladder-run";
import config from "../../content/field-test.json";
import { currentForgeFive } from "../forge/forge-five";
import { autoBattle, type Reel } from "./ladder-bout";
import { BoutReelDialog } from "../mat/bout-reel-dialog";
import type { ArtCard } from "../cards/card-art";
import { recordPersonnel } from "../career/personnel";
import { navigate } from "../shell/routing";
import { DECK_LABEL, LadderMap, placeLine, stopLabel } from "./ladder-map";
import { CashChip, ChoicePanel, GrudgeResult, GrudgeSheet, MerchantPanel, NoticeSlip, RouteCards, TwistChip } from "./ladder-stops-ui";
import { RunKitPanel } from "./run-kit-panel";
import { newRunSeed } from "./run-seeds";
import { IncidentChoices, OfferCard } from "./run-offers";
import "./ladder.css";
import { HeroIntro } from "../home/hero-intro";
import { RosterStrip } from "../play/roster-strip";
import { useMediaQuery } from "../ui/use-media-query";
import { saveStorage } from "../platform/save-store.ts";
import { TimesheetMeter } from "../career/timesheet-meter";
import { useAutoContinue, type AutoContinue } from "../mat/use-auto-continue";
import { logBeforeReel } from "../mat/auto-continue";
import { ChainAfterSwitch, useChainAfter } from "./ladder-chain-after";
import { fightBoutByHand } from "./ladder-launch";
import { ChainTicker, handFloorNote, liveLine, OrdersLog, OrdersSheet, OrdersTally, StopCard } from "./ladder-orders-ui";
import { currentWorldFlags } from "../story/world-state.ts";

import { saveKey } from "../platform/save-manifest.ts";
type Card = { catalogId: string; name: string; cardType: string; stats?: Record<string, string> };
const CARDS = (cardsJson as unknown as { cards: Card[] }).cards;
const BY_ID = new Map(CARDS.map((card) => [card.catalogId, card]));
const FIGHTERS = CARDS.filter((card) => card.cardType === "Character");
/** A bout's table: the run's own copy of the Forge Five joins its Market (app/forge/forge-five.ts). */
// Every bout is dealt in the printing the policy deals (the Second Printing, cut-over M12), a run started on the First
// Printing included. The printing is set before the Forge Five is added, so the Five sits out of the table (M7).
const TABLE = (run: FieldRun) => matchTable("field-test", { tempo: true, locations: false, balancedMarket: true, houseRules: [] as string[] }, "quick-duel", runForgeFive(run));
const portrait = (id: string) => { const card = BY_ID.get(id); return card ? fighterIllustrationUrl(card) ?? artistUrl(card) : undefined; };
const AUTO_TABLE = economy.packs.earnRules.tables.find((table) => table.id === "auto-battle");
const AUTO_SHARE = AUTO_TABLE?.meritShare ?? 0;
const TIMESHEET_DAILY = economy.timesheetRules?.dailyMerit ?? 0;
const TIMESHEET_CARRY = economy.timesheetRules?.carryDays ?? 0;
const shortName = fighterShortName;

const reelFighter = (reel: Reel, side: 0 | 1) => ({ card: BY_ID.get(reel.ids[side]) as unknown as ArtCard, name: shortName(reel.ids[side]), maxHp: reel.maxHp[side] });
const WATCH_KEY = saveKey("paper-fu-field-test-watch");
const readWatch = () => { try { return saveStorage.getItem(WATCH_KEY) !== "off"; } catch { /* storage blocked or the record unreadable: use the fallback */ return true; } };
const writeWatch = (on: boolean) => { try { saveStorage.setItem(WATCH_KEY, on ? "on" : "off"); } catch { /* a per-browser convenience only */ } };

/** An auto-battled bout, already filed: what happened, the story, and what it paid. */
/** An auto-battled bout, filed: its finished session (the result page reads the match from it), pay and what comes next.
 *  A grudge match (Ladder v2, off the clock) keeps its own short result: who won, the rounds and the HP left. */
type Report = { session: EngineSession; watched: boolean; won: boolean; hpAfter: number; rounds: number; rival: boolean; opponentId: string; payroll: Payroll | null; forge: ForgeMatchRecord; outcome: "advanced" | "spare" | "over" | "lost" };

/** The run's kit. On a phone it folds under one line (HP, rerolls, Spare Uniform, Petty Cash), so the stop's choice
 * keeps the first screen (docs/cleanup/plan.md §2.1 #1). */
function FoldedKit({ run, compact }: { run: FieldRun; compact: boolean }) {
  if (!compact) return <Kit run={run} />;
  const spares = run.spares ?? 0;
  return <details className="field-kit-fold">
    <summary><span>Your kit</span> <small>{run.hp}/{run.maxHp} HP · {rerollsLeft(run)} reroll{rerollsLeft(run) === 1 ? "" : "s"} · {spares} Spare Uniform{spares === 1 ? "" : "s"} · {pettyCash(run)} Petty Cash</small></summary>
    <Kit run={run} />
  </details>;
}

function Kit({ run }: { run: FieldRun }) {
  const forge = run.forge?.specs.length ? [{ term: "Forge Five", text: `Forge Five on this run: ${run.forge.specs.length} (${run.forge.specs.map((spec) => spec.name).join(", ")}), in every bout's Market` }] : [];
  const references = (run.references ?? 0) > 0 ? [{ term: "References", text: `+${run.references} Max HP from fighters who vouched for you` }] : [];
  const cash = [{ term: "Petty Cash", text: <><CashChip amount={pettyCash(run)} /> <small className="field-kit-note">won fights pay it; the half floors' merchants take it</small></> }];
  return <RunKitPanel kit={run} fighterName={BY_ID.get(run.fighterId)?.name ?? ""} portrait={portrait(run.fighterId)} rerolls={rerollsLeft(run)} rerollText="swap all three finds at a stop for new ones" rows={[...cash, ...forge, ...references]} nameOf={cardName} />;
}

/** Who vouches for the next run, and how to earn more references. */
function ReferencesNote({ best, compact = false }: { best: FieldBest; compact?: boolean }) {
  const refs = references(best);
  if (compact) return <details className="field-references-fold"><summary>Department references{refs.bonusHp ? `: +${refs.bonusHp} Max HP` : ""}</summary><ReferencesNote best={best} /></details>;
  return <p className="field-references">
    <b>Department references{refs.bonusHp ? `: +${refs.bonusHp} Max HP` : ""}.</b>{" "}
    {refs.fighters.length ? <>Vouching for you: {refs.fighters.map(shortName).join(", ")}. </> : null}
    {refs.bonusHp < refs.cap ? <>Every different fighter who reaches Floor {refs.floor} adds +{refs.each} Max HP to every new run (up to +{refs.cap}). Each fighter's first pass also pays a Booster Ticket when you fought at least half the bouts yourself.</> : <>References are maxed. Each fighter's first pass still pays a Booster Ticket when you fought at least half the bouts yourself.</>}
  </p>;
}

/** Choosing who climbs. A tap only selects (outside UX review, point 3: a stray tap used to start a run); the pinned
 * "Clock in as ..." button starts it. */
function FighterPick({ best, onPick, compact }: { best: FieldBest; onPick: (id: string) => void; compact: boolean }) {
  const roster = useMemo(() => { const owned = new Set(ownedFighters()); return FIGHTERS.filter((card) => owned.has(card.catalogId)); }, []);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const chosen = roster.find((card) => card.catalogId === chosenId) ?? null;
  return <section className="field-pick" aria-labelledby="field-pick-title">
    <h2 id="field-pick-title">Choose your field agent</h2>
    <TodaysNotice />
    <p className="field-pick-hint" id="field-pick-hint">{compact ? "Swipe the row, tap a fighter, then clock in." : "Tap a fighter to look them over. The run starts when you clock in."}</p>
    {/* The shared roster strip: one sideways row on a phone, a grid on wide screens (docs/cleanup/plan.md §2.1 #1). */}
    <RosterStrip label={`Fighters you can send up the Ladder: ${roster.length}`} items={roster} itemKey={(card) => card.catalogId} wrapWide className="field-pick-roster" renderItem={(card) => {
      const record = best.byFighter[card.catalogId];
      const isChosen = card.catalogId === chosenId;
      const recordText = record ? (record.passed ? `Passed ×${record.passed}` : `Best: Floor ${record.bestFloor}`) : "No runs yet";
      return <button type="button" aria-pressed={isChosen} aria-describedby="field-pick-hint" onClick={() => setChosenId(card.catalogId)} className={[record?.passed ? "is-passed" : "", isChosen ? "is-chosen" : ""].filter(Boolean).join(" ") || undefined}
        aria-label={`${card.name}: ${card.stats?.ATK ?? "?"} ATK, ${card.stats?.DEF ?? "?"} DEF, ${card.stats?.Speed ?? "?"} Speed. ${recordText}.`}>
        <CharacterCard fighter={card} decorative />
        <span className="field-pick-record">{isChosen && <b aria-hidden="true">✓ </b>}{recordText}</span>
      </button>;
    }} />
    <ReferencesNote best={best} compact={compact} />
    {/* Pinned only once a fighter is chosen: before that the greyed bar would float over the references note (ladder-8). */}
    <div className={`field-clock-in${chosen ? " pf-pinned-cta" : ""}`}>
      <button type="button" className="button primary" disabled={!chosen} onClick={() => chosen && onPick(chosen.catalogId)}>{chosen ? <>Clock in as {shortName(chosen.catalogId)} <span aria-hidden="true">→</span></> : "Pick a fighter to clock in"}</button>
    </div>
  </section>;
}

/** The day's Building Notice on the Ladder's home: the same for everyone today, and copied onto the run you start. */
function TodaysNotice() {
  const notice = useMemo(() => todaysNotice(new Date()), []);
  return <NoticeSlip title={notice.title} line={notice.line} />;
}

/** The face-off before a bout: what the two fighters say (their voice files, or a taunt each). */
function BoutTalk({ matchId, left, right }: { matchId: string; left: string; right: string }) {
  const talk = useFaceOffBanter({ matchId, mode: "match", left, right, rightIsBoss: false });
  if (!talk || talk.kind === "silence") return null;
  const lines = talk.kind === "conversation" ? talk.turns : talk.lines.filter((line) => line !== null);
  if (!lines.length) return null;
  return <ul className="field-talk" aria-label="Before the bell">
    {lines.map((line, index) => <li key={`${line.id}-${index}`} className={line.speakerId === left ? "is-you" : "is-them"}>
      <img src={portrait(line.speakerId)} alt="" {...facingProps(portrait(line.speakerId))} /><p><b>{shortName(line.speakerId)}</b>{line.text}</p>
    </li>)}
  </ul>;
}

/** A floor's opening page: shown at its first stop. */
function FloorBriefing({ floorIndex, compact }: { floorIndex: number; compact: boolean }) {
  const floor = FLOORS[floorIndex];
  if (compact) return <details className="field-briefing-compact"><summary>Floor briefing</summary><p>{floor.intro}</p></details>;
  return <header className="field-briefing">
    <span className="field-briefing-number">Floor {floorIndex + 1}</span>
    <h2>{floor.name}</h2>
    {floor.intro && <p>{floor.intro}</p>}
  </header>;
}

/** The top of the stage: a floor's briefing at its first stop, a half floor's at its landing, else one place line. */
function StopHeader({ run, stop, compact }: { run: FieldRun; stop: Stop; compact: boolean }) {
  const half = halfFloorFor(run);
  if (stop.segment === "floor" && stop.index === 0) return <FloorBriefing floorIndex={stop.floor} compact={compact} />;
  if (half && stop.part === "head") return compact
    ? <details className="field-briefing-compact"><summary>Half floor {half.number}: {half.name}</summary><p>{half.intro}</p></details>
    : <header className="field-briefing field-briefing--half"><span className="field-briefing-number">Floor {half.number} · half floor</span><h2>{half.name}</h2><p>{half.intro}</p></header>;
  if (compact) return null;
  return <span className="eyebrow">{half ? `${half.name}, Floor ${half.number}` : `${FLOORS[stop.floor].name}, Floor ${stop.floor + 1}`}</span>;
}

/** The half floors between the floors, in order (content/field-test.json), for the status strip's floor row. */
const HALF_FLOORS = config.halfFloors as { id: string; name: string; number: string }[];

/**
 * The phone's one status strip: who climbs and their HP, where they are (the floor's name and number), and the floor row
 * (seven floors and the half floors between them) folded in as one thin track, so the map above the stop shrinks to
 * its path (docs/cleanup/plan.md §2.1 #1).
 */
function RunStatusStrip({ run, floor }: { run: FieldRun; floor: number }) {
  const art = portrait(run.fighterId);
  const half = halfFloorFor(run);
  // The climb as 13 steps: Floor 1, 1½, 2, ... 7. A half floor sits after the floor it is numbered from.
  const steps = FLOORS.flatMap((entry, index) => [{ key: entry.id, label: `${index + 1}`, at: index * 2 }, ...(index < HALF_FLOORS.length ? [{ key: HALF_FLOORS[index].id, label: HALF_FLOORS[index].number, at: index * 2 + 1 }] : [])]);
  const here = half ? HALF_FLOORS.findIndex((entry) => entry.id === half.id) * 2 + 1 : floor * 2;
  const where = half ? half.name : FLOORS[floor].name;
  return <section className="field-run-status" aria-label="Current run">
    {art && <img src={art} alt="" {...facingProps(art)} />}
    <div><h2>{shortName(run.fighterId)}</h2><div className="field-status-hp"><progress aria-label="Fighter HP" value={run.hp} max={run.maxHp} /><b>{run.hp}/{run.maxHp} HP</b></div></div>
    <span>{half ? `Floor ${half.number}` : `Floor ${floor + 1}`}</span>
    <div className="field-run-status__track">
      <p>{where}</p>
      <ol aria-hidden="true">{steps.map((step) => <li key={step.key} className={`${step.at < here ? "is-done" : step.at === here ? "is-here" : ""}${step.at % 2 ? " is-half" : ""}`}>{step.at % 2 ? "" : step.label}</li>)}</ol>
    </div>
  </section>;
}

function FieldOffers({ run, kind, compact, onSave }: { run: FieldRun; kind: "boon" | "supply" | "vending"; compact: boolean; onSave: (next: FieldRun) => void }) {
  const [selection, setSelection] = useState<number | null>(null);
  const offers = offersFor(run);
  const selected = selection === null ? undefined : offers[selection];
  const takeSelected = () => { if (selected && canAfford(run, selected)) onSave(takeOffer(run, selected)); };
  const reroll = () => { setSelection(null); onSave(rerollOffers(run)); };
  const rerolls = rerollsLeft(run);
  return <>
    <h2>{kind === "supply" ? "Take one card for your deck" : kind === "vending" ? "Buy one card with HP" : "Pick one reward"}</h2>
    <ul className="field-offers">{offers.map((offer, index) => <OfferCard key={`${offer.boon}-${index}`} offer={offer} disabled={!canAfford(run, offer)} selected={compact ? selection === index : undefined} onTake={() => compact ? setSelection(index) : onSave(takeOffer(run, offer))} />)}</ul>
    <div className="field-actions">
      <button type="button" className="button ghost field-reroll" onClick={reroll} disabled={rerolls < 1}><span aria-hidden="true">↻</span> {rerolls ? `Reroll all three (${rerolls} left this run)` : "Reroll used this run"}</button>
      <button type="button" className="button ghost field-skip" onClick={() => onSave(passStop(run))}>Leave it</button>
    </div>
    {/* The audit's phone overlap: the button pins to the thumb only once an offer is picked, so before that it sits under
        the three offers instead of over the third one's text. */}
    {compact && <button type="button" className={`button primary field-reward-accept${selected ? " pf-pinned-cta" : ""}`} onClick={takeSelected} disabled={!selected || !canAfford(run, selected)}>{kind === "vending" ? "Buy card" : "Take reward"} <span aria-hidden="true">→</span></button>}
  </>;
}

/** A grudge match's result (Ladder v2): off the clock, so no payroll and no result page; its heading takes focus. */
function GrudgeReport({ report, onContinue }: { report: Report; onContinue: () => void }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  // The result replaces the bout: bring its heading into view and focus, so it starts where you are looking.
  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "reduced";
    headingRef.current?.scrollIntoView({ block: "start", behavior: still ? "auto" : "smooth" });
    headingRef.current?.focus({ preventScroll: true });
  }, []);
  return <GrudgeResult won={report.won} headingRef={headingRef} onContinue={onContinue}
    text={report.won ? `${shortName(report.opponentId)} is down in ${report.rounds} rounds. You have ${report.hpAfter} HP left.` : `${shortName(report.opponentId)} wins this one in round ${report.rounds}. You limp on with ${report.hpAfter} HP.`} />;
}

/**
 * An auto-battled bout's result: the same result page as a bout fought on the mat (app/result/match-result.tsx), with the
 * Auto tape on the fighter, the Incident Report and the payroll as sheets, and one way on, back to the run. The K.O.
 * beat plays unless the bout reel already showed the ending (docs/design/result-page/plan.md M7).
 */
function BoutReport({ report, onContinue }: { report: Report; onContinue: () => void }) {
  const { session, outcome } = report;
  const saved = useMemo(() => session.save(), [session]);
  const story = useMemo(() => koStory(session.game), [session]);
  const next = outcome === "spare" ? "Change into the Spare Uniform" : outcome === "over" || outcome === "lost" ? "See the run report" : "Back to the run";
  return <MatchResult game={session.game} session={session} human={0} saved={saved} filed={{ resultId: matchIdFor(session.setup), payroll: report.payroll, forge: report.forge }}
    story={story} matchId={matchIdFor(session.setup)} banterMode="match" personnelId="" reportable reviewable={false} autoPlayed
    arrivedFinished={report.watched} still={cardMotionDisabled()} verdict={<LeadOn label={next} onPress={onContinue} />}
    onRematch={onContinue} onExit={onContinue} />;
}

/** What an elite drops, in the bout's line: its Locker Key(s), or none when its twist keeps it. */
const dropWords = (keys: string[]) => keys.length ? `drops ${keys.length > 1 ? `${keys.length} Locker Keys` : "a Locker Key"}: ${keys.join(", ")}` : "no Locker Key on this one";

/** The Run Report's errand words, by what the run record shows (app/ladder/ladder-run.ts errandOutcome). */
const ERRAND_WORDS: Record<string, string | null> = {
  paid: "ran an errand, and it paid off",
  open: "ran an errand that never paid off",
  waiting: "ran an errand, still waiting on its payoff",
  declined: "turned an errand down",
  unknown: null,
};

type LayoutData = { id: string; lanes: { id: string; name: string }[] };
const LAYOUTS = (config.halfFloorShape as unknown as { layouts: LayoutData[] }).layouts;

/**
 * The Run Report's own lines: the day's Building Notice, one line per half floor reached (the route taken, the errand
 * picked up, the grudge match's result), and every twist and Case beaten. Read from the run record only.
 */
function RunLines({ run }: { run: FieldRun }) {
  const stops = stopsFor(run);
  const won = (at: number) => run.bouts.some((bout) => bout.stop === at && bout.won);
  const halves = [...new Set(stops.flatMap((stop, at) => stop.segment === "half" && at <= run.stop ? [stop.half!] : []))];
  const halfLines = halves.map((half) => {
    const first = stops.findIndex((stop) => stop.half === half && stop.segment === "half");
    const info = halfFloorFor(run, first);
    const lane = run.lanes?.[half];
    const route = lane ? LAYOUTS.find((layout) => layout.id === run.layouts?.[half])?.lanes.find((item) => item.id === lane)?.name : undefined;
    const taken = stops.map((stop, at) => ({ stop, at })).filter(({ stop }) => stop.half === half && stop.segment === "half" && (!stop.lane || stop.lane === lane) && stop.kind !== "fork");
    const errandAt = taken.find(({ stop }) => stop.deck === "errand");
    const errand = errandAt ? ERRAND_WORDS[errandOutcome(run, errandAt.at) ?? "unknown"] : null;
    const grudge = taken.find(({ stop }) => stop.kind === "rival");
    const grudgeWords = grudge && run.bouts.some((bout) => bout.stop === grudge.at) ? (won(grudge.at) ? "settled the grudge" : "lost the grudge match") : null;
    const parts = [route ? `took ${route}` : "never reached the fork", errand, grudgeWords].filter(Boolean);
    return <li key={half}><b>Floor {info?.number}, {info?.name}:</b> {parts.join("; ")}.</li>;
  });
  const beaten = stops.flatMap((stop, at) => (stop.kind === "elite" || stop.kind === "boss") && won(at) ? [twistFor(run, at)].filter((twist): twist is NonNullable<typeof twist> => Boolean(twist)) : []);
  if (!run.buildingNotice && !halfLines.length && !beaten.length) return null;
  return <section className="field-run-lines" aria-labelledby="field-run-lines-title">
    <h3 id="field-run-lines-title">The climb</h3>
    <ul>
      {run.buildingNotice && <li><b>Building Notice:</b> {run.buildingNotice.line}</li>}
      {halfLines}
      {beaten.length > 0 && <li><b>Beaten:</b> {beaten.map((twist) => `${twist.name} (${twist.kind === "case" ? "Case" : "twist"})`).join(", ")}.</li>}
    </ul>
  </section>;
}

/** A finished run: its ending, what it achieved, the fighter's record, and the commendation it filed. */
function RunReport({ run, best, commendation, onNew, onRunItBack, compact }: { run: FieldRun; best: FieldBest; commendation: Payroll | null; onNew: () => void; onRunItBack: (() => void) | null; compact: boolean }) {
  const won = run.status === "won";
  const wins = run.bouts.filter((bout) => bout.won).length;
  const record = best.byFighter[run.fighterId];
  const stops = stopsFor(run);
  const endedOn = halfFloorFor(run, Math.min(run.stop, stops.length - 1))?.name ?? FLOORS[stops[run.stop]?.floor ?? 0].name;
  return <div className={`field-end ${won ? "is-won" : "is-lost"}`}>
    <span className="field-stamp">{won ? "Passed" : "Failed"}</span>
    <h2>{won ? "You made it to the top of the Corporate Ladder." : `The run ends on ${endedOn}.`}</h2>
    <p className="field-ending">{endingFor(run)}</p>
    <dl className="field-end-stats">
      <div><dt>Floors cleared</dt><dd>{floorsCleared(run)}/{FLOORS.length}</dd></div>
      <div><dt>Bouts won</dt><dd>{wins}</dd></div>
      <div><dt>Finds taken</dt><dd>{run.picks.length}</dd></div>
      {record && <div><dt>{shortName(run.fighterId)}'s best</dt><dd>{record.passed ? `Passed ×${record.passed}` : `Floor ${record.bestFloor}`}</dd></div>}
    </dl>
    <RunLines run={run} />
    <OrdersTally run={run} />
    {commendation ? <PayrollReceipt payroll={commendation} startDelay={300} /> : run.commended ? <p className="field-pay-note">This run's commendation is filed.</p> : null}
    <ReferencesNote best={best} compact={compact} />
    <div className="field-actions">
      <button type="button" className="button primary" onClick={onNew}>{won ? "Start a new run" : "Try again"}</button>
      {onRunItBack && <button type="button" className="button ghost" onClick={onRunItBack}>Run it back on orders</button>}
      <button type="button" className="button ghost" onClick={() => navigate({ page: "personnel" })}>Personnel Files</button>
    </div>
  </div>;
}

export function FieldTestPage() {
  const compact = useMediaQuery("(max-width: 860px)");
  const title = useRef<HTMLHeadingElement>(null);
  const [saved, setSaved] = useState(readFieldTest);
  const [report, setReport] = useState<Report | null>(null);
  const [reel, setReel] = useState<Reel | null>(null);
  const [watch, setWatch] = useState(readWatch);
  const [commendation, setCommendation] = useState<Payroll | null>(null);
  const [battling, setBattling] = useState(false);
  const [abandoning, setAbandoning] = useState(false);
  const [autoError, setAutoError] = useState(false);
  /** Where the bout in the reel was fought ("The Toner Annex, Floor 2½"): the run has moved on by the time it plays. */
  const [reelPlace, setReelPlace] = useState("");
  /** The grudge match's sheet, open on arriving at a rival stop (keyed by run and stop, so it opens once per stop). */
  const [grudgeClosed, setGrudgeClosed] = useState<string | null>(null);
  const run = saved.run as FieldRun | null;
  // Each save names the run this page shows, so a page that fell behind gets the saved run back instead of writing.
  const save = (next: FieldRun | null) => setSaved(writeFieldTest(next, run));
  // Another tab, or a cloud restore, changed the run: show what is saved now.
  useEffect(() => watchRecord(FIELD_TEST_KEY, () => setSaved(readFieldTest())), []);
  const stop = run ? currentStop(run) : null;
  const chain: AutoContinue = useAutoContinue({ run, best: saved.best, save, table: TABLE, names: shortName });
  const after = useChainAfter(chain.beginWith, () => setReport(null));
  const stageRef = useRef<HTMLElement>(null);
  /** The bout card's heading: where focus lands when a grudge match's sheet (opened on arrival) closes. */
  const boutHeading = useRef<HTMLHeadingElement>(null);

  // After each step taken by hand, focus moves to the new stop's heading, so a keyboard or screen reader user lands
  // on what just came up (never while auto-continue plays, and never on the first paint).
  const lastStop = useRef<string | null>(null);
  const focusStageHeading = () => window.requestAnimationFrame(() => {
    const heading = stageRef.current?.querySelector<HTMLElement>("h2");
    if (!heading) return;
    if (!heading.hasAttribute("tabindex")) heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
    heading.scrollIntoView({ block: "nearest" });
  });
  useEffect(() => {
    const key = run ? `${run.id}:${run.stop}:${run.status}` : null;
    const moved = lastStop.current !== null && key !== lastStop.current;
    lastStop.current = key;
    // A grudge match opens its own sheet, which takes focus itself.
    if (!moved || !run || chain.running || report || currentStop(run)?.kind === "rival") return;
    const frame = focusStageHeading();
    return () => window.cancelAnimationFrame(frame);
  }, [run?.id, run?.stop, run?.status]); // eslint-disable-line react-hooks/exhaustive-deps
  // Continue on a bout report removes the button that had focus: focus goes on to the stop (or the run report) it
  // reveals, not back to the page body (mobile audit ladder-4).
  const hadReport = useRef(false);
  useEffect(() => {
    if (report) { hadReport.current = true; return; }
    if (!hadReport.current) return;
    hadReport.current = false;
    const frame = focusStageHeading();
    return () => window.cancelAnimationFrame(frame);
  }, [report]); // eslint-disable-line react-hooks/exhaustive-deps

  // A finished run files its commendation once, whether it ended here or on the mat. The ref keeps a re-run of the
  // effect (React's development double-run) from replacing the slip with "already paid".
  const commendedRun = useRef<string | null>(null);
  useEffect(() => {
    if (!run || run.status === "active" || run.commended || commendedRun.current === run.id) return;
    commendedRun.current = run.id;
    const passed = run.status === "won";
    const firstPassWithFighter = passed && saved.best.byFighter[run.fighterId]?.passed === 1;
    const foughtShare = run.bouts.length ? run.bouts.filter((bout) => !bout.auto).length / run.bouts.length : 0;
    setCommendation(careerStore.get().status === "career" ? careerStore.recordFieldTestRun({ runId: run.id, floorsCleared: floorsCleared(run), passed, firstPassWithFighter, foughtShare, timesheetSource: run.orders ? "auto-continue" : "ladder-auto" }) : null);
    save({ ...run, commended: true });
  }, [run?.id, run?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  // A new run takes a copy of the Forge Five (cut-over M7: a Second Printing table plays each as its effect program,
  // app/forge/forge-five.ts).
  const freshRun = (fighterId: string) => newRun(fighterId, newRunSeed(), undefined, references(saved.best).bonusHp, currentForgeFive(), [...currentWorldFlags()]);
  // Run it back: after a run on orders, the same fighter straight onto orders again, while the Timesheet has room.
  const runItBack = run && run.status !== "active" && run.orderLog?.length && chain.handFloor >= 1 && !careerStore.timesheet()?.full
    ? () => { setCommendation(null); chain.runItBack(freshRun(run.fighterId)); }
    : null;
  const start = (fighterId: string) => {
    setCommendation(null);
    save(freshRun(fighterId));
    if (compact) requestAnimationFrame(() => {
      title.current?.scrollIntoView({ block: "start", behavior: "instant" });
      title.current?.focus({ preventScroll: true });
    });
  };
  const fightYourself = () => { if (run) fightBoutByHand(run, TABLE(run)); };
  const auto = () => {
    if (!run || battling || !stop) return;
    setBattling(true);
    // Let the "battling" stamp paint before the engine runs the bout.
    window.setTimeout(() => {
      try {
        const bout = autoBattle(run, { table: TABLE(run), names: shortName });
        // A grudge match is off the clock: no Merit, never charged to the Timesheet, and no Forge ledger line.
        const rival = stop.kind === "rival";
        // File at once: the run moves on, the bout counts for the fighter, and the payroll lands with the story.
        const next = recordBout(run, { stop: run.stop, won: bout.won, hpAfter: bout.hpAfter, opponentHpAfter: bout.opponentHpAfter, opponentId: bout.setup.opponentId, auto: true });
        const finished = bout.session.save();
        const game = bout.session.game;
        recordPersonnel({ id: `${matchIdFor(bout.session.setup)}:${finished.decisions.length}`, saved: finished, events: game.events, winner: game.winner, rounds: game.round, seat: 0, at: new Date().toISOString() });
        const payroll = !rival && bout.receipt && careerStore.get().status === "career" ? careerStore.recordMatch(bout.receipt) : null;
        // Your agent's use of the Forge Five counts in the Forge's ledger, as auto-battles.
        const forge: ForgeMatchRecord = rival ? { lines: [], awarded: [] } : recordForgeMatch(bout.session, { auto: true });
        save(next);
        setReelPlace(placeLine(run));
        // A grudge match plays as a reel by default ("Watch the reel"), whatever the Watch switch says.
        const watched = watch || rival;
        setReel(watched ? bout.reel : null);
        const outcome = next.status === "won" ? "over" : next.status === "lost" ? "lost" : bout.won ? "advanced" : "spare";
        if (after.filed(next, outcome, watched)) return;
        setReport({ session: bout.session, watched, won: bout.won, hpAfter: rival ? next.hp : bout.hpAfter, rounds: bout.rounds, rival, opponentId: bout.setup.opponentId, payroll, forge, outcome });
        setAutoError(false);
      } catch (error) { console.error("Corporate Ladder auto-battle", error); setAutoError(true); }
      finally { setBattling(false); }
    }, 60);
  };

  const fork = run && stop?.kind === "fork" ? forkFor(run) : null;
  const shop = run && stop?.kind === "shop" ? shopFor(run) : null;
  const grudgeKey = run ? `${run.id}:${run.stop}` : "";

  return <main className={`page-shell shell field-page${run?.status === "active" ? " field-page--run" : run ? " field-page--ended" : ""}`} aria-labelledby="field-title">
    <header className="page-hero">
      <div>
        <span className="eyebrow">Department of Competitive Safety · probation exercise</span>
        <h1 ref={title} id="field-title" tabIndex={-1}>The Corporate Ladder</h1>
        <HeroIntro>Climb seven floors of office trouble, one stop at a time: fight or auto-battle each bout, pick finds between them, and beat each floor's boss. Your HP and deck carry; one Spare Uniform buys a second chance. Every run pays a commendation.</HeroIntro>
      </div>
      <TimesheetMeter className="field-timesheet" />
      <dl className="page-hero-tally"><div><dt>Furthest floor</dt><dd>{saved.best.floors}/{FLOORS.length}</dd></div><div><dt>Most bouts won</dt><dd>{saved.best.wins}</dd></div><div><dt>Runs passed</dt><dd>{saved.best.runsWon}</dd></div></dl>
    </header>


    {!run && <FighterPick best={saved.best} onPick={start} compact={compact} />}

    {run && <div className="field-board">
      {compact && stop && run.status === "active" && <RunStatusStrip run={run} floor={stop.floor} />}
      <LadderMap run={run} portrait={portrait} />
      <FoldedKit run={run} compact={compact} />
      <section ref={stageRef} className="field-stage paper-stack" aria-live={chain.running ? "off" : "polite"}>
        {chain.running && <ChainTicker entries={run.orderLog ?? []} view={chain.view} handBack={chain.handBack} onStop={chain.stopNow} onHandBack={chain.toggleHandBack} focusRef={chain.ticker} />}
        {/* While a Watch reel plays its bout, the bout's line waits for the reel to finish (no spoiler). */}
        <p className="sr-only" aria-live="polite">{chain.running && !chain.reel ? liveLine(run.orderLog?.at(-1)) : ""}</p>
        {chain.stop && chain.stop !== "run-over" && run.status === "active" && !report && <StopCard reason={chain.stop} headingRef={chain.stopHeading} onResume={chain.resume} onUnpaid={chain.keepGoingUnpaid} onDismiss={chain.dismiss}>
          {chain.stop === "fork" && fork ? <RouteCards lanes={fork.lanes} onChoose={(lane) => save(chooseLane(run, lane as "a" | "b"))} label="Pick the route yourself" /> : null}
        </StopCard>}
        {chain.stop && chain.stop !== "run-over" && run.status === "active" && !report && <OrdersLog entries={run.orderLog ?? []} limit={5} label="Last steps on orders" />}
        {chain.failed && <p className="field-auto-error" role="alert">Auto-continue could not finish that step. Nothing more was filed: try again, or take it from here.</p>}
        {chain.reel && <BoutReelDialog beats={chain.reel.beats} start={chain.reel.start} place={chain.reel.place} cardName={cardName} fighters={[reelFighter(chain.reel, 0), reelFighter(chain.reel, 1)]} eyebrow={`Auto-continue · ${chain.reel.place}`} finishLabel="Carry on" fastStart closeAfterMs={1400} onClose={chain.reelDone}
          ticker={<ChainTicker compact entries={logBeforeReel(run.orderLog ?? [])} view={chain.view} handBack={chain.handBack} onStop={chain.stopNow} onHandBack={chain.toggleHandBack} />} />}
        {reel && <><p className="field-flavor">The bout is under way…</p><BoutReelDialog beats={reel.beats} start={reel.start} place={reelPlace || reel.place} cardName={cardName} fighters={[reelFighter(reel, 0), reelFighter(reel, 1)]} onClose={() => { setReel(null); after.handBack(); }} finishLabel={after.on ? "Carry on" : undefined} closeAfterMs={after.on ? 1400 : undefined} ticker={<ChainAfterSwitch on={after.on} onToggle={after.toggle} closed={chain.handFloor < (currentStop(after.run() ?? run)?.floor ?? 0) + 1 ? handFloorNote(shortName(run.fighterId), chain.handFloor) : null} />} /></>}
        {report && !reel && run.status === "active" && !chain.running && <button type="button" className="button primary field-chain-from-report" onClick={() => { setReport(null); chain.beginWith(run); }}>Auto-continue from here <span aria-hidden="true">⇥</span></button>}
        {report && !reel && (report.rival ? <GrudgeReport report={report} onContinue={() => setReport(null)} /> : <BoutReport report={report} onContinue={() => setReport(null)} />)}
        {!report && run.status !== "active" && <RunReport compact={compact} run={run} best={saved.best} commendation={commendation} onNew={() => { setCommendation(null); save(null); }} onRunItBack={runItBack} />}
        {!report && !chain.running && run.status === "active" && stop && <>
          {run.stop === 0 && run.bouts.length === 0 && run.buildingNotice && !(compact && isFight(stop.kind)) && <NoticeSlip title={run.buildingNotice.title} line={run.buildingNotice.line} />}
          <StopHeader run={run} stop={stop} compact={compact} />
          <span className="field-stop-label">{placeWords(run)} · {stopLabel(stop)}</span>
          {run.notice?.at === run.stop && <p className="field-notice" role="status"><b>{run.notice.title}.</b> {run.notice.text}</p>}
          {stop.kind !== "event" && flavorFor(run) && <p className="field-flavor">{flavorFor(run)}</p>}
          {isFight(stop.kind) && (() => {
            const setup = boutSetup(run);
            const opponent = BY_ID.get(setup.opponentId);
            const hp = opponentHpWords(setup.position.seats[1]);
            const twist = twistFor(run, run.stop);
            const rival = stop.kind === "rival" ? rivalFor(run) : null;
            const title = rival ? `${rival.title}: ${opponent?.name ?? ""}` : `${opponent?.name}${stop.kind === "boss" ? `, ${bossTitle(stop.floor) ?? "floor boss"}` : stop.kind === "elite" ? ", elite" : ""}`;
            // On a phone the two long notes fold under one line; the controls they explain stay in view.
            const notes = <>
              <p className="field-chain-note" id="field-chain-note">Auto-continue plays stop after stop on your Standing Orders and hands the run back when one of your stops comes up. {handFloorNote(shortName(run.fighterId), chain.handFloor)}</p>
              <small className="field-pay-note">{rival ? `A grudge match pays Petty Cash and a reward, never Merit, and is never charged to your Timesheet. Losing it costs HP: you limp on, and the run goes on.` : <>Fighting it yourself pays full Merit and stamps the cards you play. An auto-battle pays {Math.round(AUTO_SHARE * 100)}% of the Merit, with no bonuses or tickets, charged to your Timesheet: {TIMESHEET_DAILY} Merit a day for everything that plays without you, and unused days bank for up to {TIMESHEET_CARRY} days. Both count as a match for {shortName(run.fighterId)}.</>}</small>
            </>;
            return <div className={`field-bout${rival ? " field-bout--grudge" : ""}`}>
              <div className="field-versus"><img src={portrait(run.fighterId)} alt="" {...facingProps(portrait(run.fighterId))} /><span aria-hidden="true">vs</span><img src={portrait(setup.opponentId)} alt="" {...facingProps(portrait(setup.opponentId))} /></div>
              {rival && <span className="eyebrow">Grudge match · Off the clock</span>}
              <h2 ref={boutHeading} tabIndex={-1}>{title}</h2>
              {twist && <TwistChip name={twist.name} text={twist.text} kind={twist.kind} />}
              {run.buildingNotice && <p className="field-bout-notice"><span className="field-bout-notice__stamp">Building Notice</span> {run.buildingNotice.line}</p>}
              {rival && <p>{rival.text}</p>}
              <p>{hp} · {setup.difficulty} difficulty{stop.kind === "elite" ? ` · ${dropWords(eliteDrops(run, run.stop))}` : ""}</p>
              {rival && <p className="lstop-stakes">{rival.stakes}</p>}
              <BoutTalk matchId={setup.event.id} left={run.fighterId} right={setup.opponentId} />
              <div className="field-bout-controls pf-pinned-cta">
                <button type="button" className="button primary" onClick={auto} disabled={battling}>{battling ? "Battling…" : rival ? "Watch the reel" : "Auto-battle"}</button>
                <button type="button" className="button ghost" onClick={fightYourself} disabled={battling}>{rival ? "Take over" : "Fight it yourself"}</button>
                <button type="button" className="button ghost field-chain-start" onClick={battling ? after.toggle : chain.press} aria-pressed={battling ? after.on : undefined} disabled={chain.handFloor < stop.floor + 1} aria-describedby="field-chain-note">{battling && after.on ? "Starts after this bout" : <>Auto-continue <span aria-hidden="true">⇥</span></>}</button>
              </div>
              <div className="field-actions">
                {compact ? <details className="field-notes-fold"><summary>How auto-continue and pay work</summary>{notes}</details> : notes}
                <button type="button" className="button ghost field-orders-link" onClick={chain.editOrders} aria-haspopup="dialog">Standing Orders</button>
                {!rival && <label className="field-watch"><input type="checkbox" checked={watch} onChange={(event) => { setWatch(event.target.checked); writeWatch(event.target.checked); }} /> Watch auto-battles play out</label>}
                {autoError && <p className="field-auto-error" role="alert">That auto-battle could not finish. Nothing was filed: try again, or fight it yourself.</p>}
              </div>
              {rival && <GrudgeSheet open={grudgeClosed !== grudgeKey && !battling} title={rival.title} text={rival.text} opponentName={opponent?.name ?? ""} stakes={rival.stakes}
                onWatch={() => { setGrudgeClosed(grudgeKey); auto(); }} onTakeOver={() => { setGrudgeClosed(grudgeKey); fightYourself(); }} onClose={() => setGrudgeClosed(grudgeKey)} returnFocus={boutHeading} />}
            </div>;
          })()}
          {stop.kind === "event" && (() => {
            const incident = incidentFor(run);
            if (!incident) return null;
            const choose = (index: number) => save(chooseIncident(run, index));
            const then = incident.beat === 2 ? " · What happens next" : "";
            if (incident.deck !== "office") return <ChoicePanel eyebrow={`${DECK_LABEL[incident.deck] ?? stopLabel(stop)}${then}`} title={incident.title} text={incident.text} choices={incident.choices} onChoose={choose} />;
            return <div className="field-incident">
              <span className="field-incident-stamp" aria-hidden="true">Incident report{then}</span>
              <h2>{incident.title}</h2>
              <p className="field-flavor">{incident.text}</p>
              <IncidentChoices choices={incident.choices} onChoose={choose} disabledText="Not enough Petty Cash" />
            </div>;
          })()}
          {(stop.kind === "boon" || stop.kind === "supply" || stop.kind === "vending") && <FieldOffers key={`${run.id}:${run.stop}`} run={run} kind={stop.kind} compact={compact} onSave={save} />}
          {stop.kind === "infirmary" && (() => {
            const infirmary = infirmaryFor(run);
            if (!infirmary) return <div className="field-rest"><h2>Rest for a moment</h2><button type="button" className="button primary pf-pinned-cta" onClick={() => save(passStop(run))}>Rest and move on</button></div>;
            return <ChoicePanel eyebrow="Infirmary" title={infirmary.title} text={infirmary.text} choices={infirmary.choices} onChoose={(index) => save(chooseInfirmary(run, index))} />;
          })()}
          {stop.kind === "fork" && fork && <section className="field-fork" aria-labelledby="field-fork-title">
            <h2 id="field-fork-title">Choose a route</h2>
            <p className="field-flavor">Both routes are two stops, and they meet again at the merchant. Details tells you every stop.</p>
            <RouteCards lanes={fork.lanes} onChoose={(lane) => save(chooseLane(run, lane as "a" | "b"))} />
          </section>}
          {stop.kind === "shop" && shop && <MerchantPanel name={shop.name} keeper={shop.keeper} text={shop.text} cash={shop.cash} offers={shop.offers}
            onBuy={(index) => save(buyOffer(run, index))} onLeave={() => save(leaveShop(run))} leaveLabel="Leave the counter" />}
        </>}
      </section>
      {run.status === "active" && !report && !chain.running && <button type="button" className="button ghost field-abandon" onClick={() => { if (abandoning) { setAbandoning(false); save(null); } else setAbandoning(true); }} onBlur={() => setAbandoning(false)}>{abandoning ? "Press again to abandon the run" : "Abandon run"}</button>}
    </div>}
    <OrdersSheet open={chain.sheetOpen} orders={chain.orders} view={chain.view} fighterName={run ? shortName(run.fighterId) : "Your fighter"} handFloor={chain.handFloor} onStart={chain.startWith} onClose={chain.closeSheet} />
  </main>;
}

export default FieldTestPage;
