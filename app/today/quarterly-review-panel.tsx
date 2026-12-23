// The Quarterly Review page (#review): this week's Regional Manager, your best damage, the week's milestones, today's
// attempts and the button that starts one. An attempt is a coached auto-battle (owner decision 185): it plays in the
// bout reel, stopping every few rounds for your call (app/today/quarterly-coaching.ts), and is filed once the reel has
// shown its end. Take over (plan §2.4) plays on from the beat on screen on the #play mat: the week's score then counts
// as played by hand, coaching ends at the cut, and the mat files it when it ends (app/today/quarterly-filing.ts);
// QuarterlyVerdict (quarterly-verdict.tsx) shows that filing.
import { Suspense, useMemo, useRef, useState, type RefObject } from "react";
import cardsJson from "../data/cards.json";
import runtime from "../data/second-printing-play.json"; // the mat's play copy of the runtime, one copy shared with the mat
import { FIGHTER_CARDS, type IndexedFighter } from "../cards/card-index";
import { characterStats } from "../cards/character-card-model.ts";
import { FighterPickerChip } from "../ui/fighter-picker-chip";
import { lazyWithRetry } from "../shell/lazy-with-retry";
import { filedToday } from "./local-day";
import { artistUrl, facingProps, fighterIllustrationUrl, type ArtCard } from "../cards/card-art";
import { BoutReelDialog } from "../mat/bout-reel-dialog";
import type { ReelBeat } from "../mat/bout-reel";
import { matchReceipt } from "../career/career-match";
import { COACHING, coach, planById, playStretch, reviewDamage, reviewDone, startReview, takeOverReview, type CoachedReview } from "./quarterly-coaching";
import { careerStore, economy, type Payroll } from "../career/career";
import { PayrollReceipt, refusalWords } from "../career/career-payroll";
import { RewardAmounts } from "../career/reward-amounts";
import { levelMeritOf } from "../result/payroll-reveal";
import { readCollection } from "../collection/collection";
import { fighterShortName, pickerFighter } from "../play/fighter-roster";
import { matchTable, useMatchEdition } from "../result/match-edition";
import { editionOf, type Edition } from "../play/editions";
import type { SavedSession, TableOptions } from "../mat/engine-session";
import { ENGINE_DUEL_STORAGE_KEY, savedDuelEvent } from "../play/launch-queue";
import { attemptsLeft, closeCoachedAttempt, equipmentRule, nextPayWords, readReview, REVIEW, rewardLabel, reviewFor, reviewMilestones, saveCoachedAttempt, startCoachedAttempt, weekKey, type CoachedAttemptSave } from "./quarterly-review";
import { nextMilestone, reached, RewardGap, type Milestone } from "./quarterly-verdict";
import { fileWeeklyResult, savedReport, type WeeklyFiled } from "./quarterly-filing";
import { attemptMilestones, attemptSetup, handoffLaunch } from "./quarterly-raid";
import { CoachCall, MilestoneMeter } from "./quarterly-coaching-fan";
import "./quarterly-review.css";
import { softFailure } from "../platform/soft-failure";
import { landFocus } from "../ui/focus-landing";
import { openActivityBout } from "./event-handoff";
import { activityHandoff } from "../result/match-events.ts";
import { duelSlotOccupied, readSavedMatch } from "../mat/saved-match";
import { saveStorage } from "../platform/save-store.ts";
import { HostPortal } from "../ui/host-portal";

type Card = { catalogId: string; name: string; cardType: string };
const CARDS = (cardsJson as unknown as { cards: Card[] }).cards;
const BY_ID = new Map(CARDS.map((card) => [card.catalogId, card]));
const portrait = (id: string) => { const card = BY_ID.get(id); return card ? fighterIllustrationUrl(card) ?? artistUrl(card) : undefined; };
const shortName = fighterShortName;
const cardName = (id: string) => BY_ID.get(id)?.name ?? "a card";
// The review is dealt in the printing the edition policy names for it (content/edition-policy.json): the same table for
// everyone. Its Equipment is drawn from the printing the table deals (app/today/quarterly-review.ts).
const REVIEW_TABLE: TableOptions = { tempo: true, locations: false, balancedMarket: true, houseRules: [] };
const TABLE = (edition?: Edition) => matchTable("weekly", REVIEW_TABLE, undefined, undefined, undefined, edition);

const PackCardDossier = lazyWithRetry(() => import("../collection/pack-card-dossier"));
const weekDates = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });

function dateRange(week: string) {
  const [year, number] = week.split("-W").map(Number);
  const monday = new Date(year, 0, 4);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7) + (number - 1) * 7);
  const sunday = new Date(monday);
  sunday.setDate(sunday.getDate() + 6);
  return weekDates.formatRange(monday, sunday);
}

function nextReset() {
  const date = filedToday();
  date.setHours(24, 0, 0, 0);
  return `Attempts reset at local midnight on ${weekDates.format(date)}.`;
}

function Milestones({ week, best, milestones }: { week: string; best: number; milestones: readonly Milestone[] }) {
  return <>
    <MilestoneMeter damage={best} milestones={milestones} isReached={(damage) => reached(week, best, milestones, milestones.findIndex((milestone) => milestone.damage === damage))} label="Your best this week" />
    <details className="qr-details">
      <summary>All damage milestones</summary>
      <ul className="qr-rewards">{milestones.map((milestone, rank) => <li key={milestone.damage}>
        {milestone.damage} damage · {rewardLabel(milestone)}{reached(week, best, milestones, rank) && " · Reached"}
      </li>)}</ul>
    </details>
  </>;
}

/** The Manager's Equipment as a dossier chip (W2-08): art, name and first rule in one button that opens the card. */
function EquipmentChip({ card, buttonRef, onOpen }: { card: { catalogId: string; name: string; rulesText?: string }; buttonRef: RefObject<HTMLButtonElement | null>; onOpen: () => void }) {
  const art = artistUrl(card as ArtCard);
  return <button type="button" className="qr-equipment" ref={buttonRef} aria-haspopup="dialog" onClick={onOpen}>
    {art ? <img src={art} alt="" width={44} height={60} decoding="async" /> : <span className="qr-equipment-art" aria-hidden="true" />}
    <span className="qr-equipment-text"><small>Manager's equipment</small><b>{card.name}</b><span>{equipmentRule(card.rulesText)}</span></span>
    <span className="qr-equipment-open" aria-hidden="true">›</span>
  </button>;
}

/** A fighter's HP and Defense as their card prints them, for the picker's note (the review is a damage race). */
const statsNote = (card: IndexedFighter) => characterStats(card).filter(({ word }) => word === "HP" || word === "DEF").map(({ word, value }) => `${word} ${value}`).join(" · ") || undefined;

/** This attempt's setup (today's Quick Duel or the V3 raid) and the two fighters backing your lead in a raid. */
function weeklyAttempt(week: string, lead: string | undefined, roster: IndexedFighter[], active: CoachedAttemptSave | undefined, edition: Edition) {
  const owned = roster.map((card) => card.catalogId);
  const setup = lead ? attemptSetup(week, lead, owned, edition, active) : null;
  return { owned, setup, bench: setup?.rosters?.[0].slice(1) ?? [] };
}

/** `actionRow`: on a phone screen, the row Start (and what it costs and pays) moves into; in place elsewhere. */
export function QuarterlyReview({ actionRow = null }: { actionRow?: HTMLElement | null } = {}) {
  const [week] = useState(weekKey);
  const edition = useMatchEdition("weekly");
  const review = reviewFor(week, edition);
  const [record, setRecord] = useState(() => readReview(week));
  const owns = useMemo(() => readCollection("career", careerStore.get()).owns, []);
  const roster = useMemo(() => FIGHTER_CARDS.filter((card) => owns(card.catalogId)), [owns]);
  const pickerRoster = useMemo(() => roster.map((card) => pickerFighter(card, statsNote(card))), [roster]);
  const [equipmentOpen, setEquipmentOpen] = useState(false);
  const equipmentButton = useRef<HTMLButtonElement>(null);
  const equipment = runtime.cards.find((card) => card.catalogId === review.equipment);
  const closeEquipment = () => { setEquipmentOpen(false); equipmentButton.current?.focus({ preventScroll: true }); };
  const [fighterId, setFighterId] = useState(() => record.bestFighter && roster.some((card) => card.catalogId === record.bestFighter) ? record.bestFighter : roster[0]?.catalogId ?? "");
  const left = attemptsLeft(record);
  const selectedFighter = record.active?.fighterId ?? fighterId;
  const { owned, setup, bench } = weeklyAttempt(week, selectedFighter, roster, record.active, edition);
  const { attempt, report, issue, start, call, close, takeOver, saveBeat, pause, abandon } = useReviewAttempt(week, selectedFighter, owned, () => setRecord(readReview(week)));
  // "Pause and save review" closes the reel and its opener with it: focus goes to Resume, never <body> (A11Y-D29).
  const startButton = useRef<HTMLButtonElement>(null);
  const pauseAndLand = () => { pause(); window.requestAnimationFrame(() => landFocus(startButton.current)); };
  const boss = setup?.opponentId ?? review.bossId;
  const bossArt = portrait(boss);
  return <section className="qr-panel" aria-labelledby="qr-title">
    <header className="qr-header">
      <span className="eyebrow">Filed weekly · {dateRange(week)}</span>
      <h1 id="review-title">{REVIEW.title}</h1>
    </header>
    <div className="qr-manager">
      <span className="eyebrow">{REVIEW.bossTitle}</span>
      <h2 id="qr-title">{shortName(boss)}</h2>
      <p className="qr-facts">{REVIEW.bossHp} HP · {REVIEW.difficulty} difficulty</p>
      <p className="qr-attempts">{left ? `${left} ${left === 1 ? "attempt" : "attempts"} left today` : "No attempts left today"}</p>
    </div>
    {equipment && <EquipmentChip card={equipment} buttonRef={equipmentButton} onOpen={() => setEquipmentOpen(true)} />}
    {bossArt && <div className="qr-boss" aria-hidden="true"><img src={bossArt} alt="" decoding="async" {...facingProps(bossArt)} /></div>}
    <div className="qr-body">
      <div className="qr-actions">
        <div className="qr-fighter">
          <FighterPickerChip label="Your fighter" eyebrow="Quarterly Review" fighters={pickerRoster} value={selectedFighter} onChange={setFighterId} disabled={Boolean(record.active)} />
          {bench.length > 0 && <small className="qr-bench">Backed by {bench.map(shortName).join(" and ")}</small>}
        </div>
        <p className="qr-rules">Coach every {COACHING.every} rounds · score = damage</p>
        {record.active && <p className="qr-rules qr-checkpoint" role="status">{record.active.handoff ? "Saved on the mat. Finish this review by hand." : `Review paused. ${record.active.plans.length} coaching ${record.active.plans.length === 1 ? "call" : "calls"} saved.`} Resuming uses no extra attempt.</p>}
        <HostPortal host={actionRow}>
        {(record.active || left > 0) && <button type="button" ref={startButton} className="bout-fight qr-start" aria-describedby={!record.active ? "qr-attempt-cost" : undefined} onClick={start} disabled={!record.active && !setup}>{record.active?.handoff ? "Resume on the mat" : record.active ? "Resume your review" : "Start the review"} <span aria-hidden="true">→</span></button>}
        {(record.active || left > 0) && <p className="qr-next-pay">{nextPayWords(nextMilestone(week, record.best, attemptMilestones(edition, record.active)))}</p>}
        {!record.active && <p className="qr-rules" id="qr-attempt-cost">{left ? "Uses one attempt." : nextReset()}</p>}
        {record.active && <button type="button" className="button ghost" onClick={abandon}>Abandon this attempt</button>}
        </HostPortal>
      </div>
      {issue && <p className="qr-save-trouble" role="alert">{issue}</p>}{report && <ReviewReport report={report} week={week} />}
      <div className="qr-scorecard">
        <h3>This week's damage</h3>
        <dl className="qr-stats">
          <div><dt>Your best</dt><dd>{record.best}{record.bestFighter ? <small> with {shortName(record.bestFighter)}</small> : null}</dd></div>
          {record.lastWeek && <div><dt>Last week</dt><dd>{record.lastWeek.best}</dd></div>}
        </dl>
        <Milestones week={week} best={record.best} milestones={attemptMilestones(edition, record.active)} />
      </div>
      {record.reports && record.reports.length > 0 && <details className="qr-details"><summary>Recent review receipts</summary><ol className="qr-rewards">
        {[...record.reports].reverse().map((entry) => <li key={entry.id}><b>{entry.damage} damage</b> · {entry.rounds} {entry.rounds === 1 ? "round" : "rounds"}
          {entry.match && <div>Match pay <RewardAmounts {...entry.match} /></div>}
          {entry.milestones && <div>Milestone pay <RewardAmounts {...entry.milestones} /></div>}
          {!entry.match && !entry.milestones && <p>No new pay was filed.</p>}
        </li>)}
      </ol></details>}
      <details className="qr-details">
        <summary>Review briefing</summary>
        <p className="qr-briefing">{review.briefing}</p>
        <p>Your agent fights on its own, and you call the plan every {COACHING.every} rounds, or take over and fight the rest yourself. Your score is the damage you deal before you go down. Milestones pay once a week.</p>
        <p>Coached reviews use the Timesheet and count {Math.round(economy.clearanceWeight("quarterly-review") * 100)}% of their paid Merit toward your Clearance Level, whether you watch or skip. If you take over, the mat tracks the turns you play yourself.</p>
      </details>
    </div>
    {equipmentOpen && equipment && <Suspense fallback={<p role="status">Opening equipment details…</p>}><PackCardDossier
      target={{ key: `${economy.packs.secondPrinting.keyPrefix}${equipment.catalogId}`, printing: "second-printing", catalogId: equipment.catalogId, foil: false }}
      from="Regional Manager equipment" note="" positionLabel="" still onClose={closeEquipment} /></Suspense>}
    {attempt && <BoutReelDialog beats={attempt.beats} start={attempt.start} place={REVIEW.title} cardName={cardName} onClose={close}
      fighters={[{ card: BY_ID.get(attempt.fighterId) as unknown as ArtCard, name: shortName(attempt.fighterId), maxHp: attempt.maxHp[0] }, { card: BY_ID.get(attempt.bossId) as unknown as ArtCard, name: shortName(attempt.bossId), maxHp: attempt.maxHp[1] }]}
      stamp={reviewDone(attempt.review) ? `${reviewDamage(attempt.review)} dmg` : undefined}
      onTakeOver={(eventIndex) => takeOver(eventIndex)}
      initialBeat={attempt.initialBeat} onBeat={saveBeat} onDismiss={pauseAndLand} dismissLabel="Pause and save review"
      between={<CoachCall review={attempt.review} beats={attempt.beats} names={[shortName(attempt.fighterId), shortName(attempt.bossId)]} milestones={attemptMilestones(edition, record.active)} onCall={call} onTakeOver={() => takeOver(null)} />} />}
  </section>;
}

/** One coached attempt at a time. Its recorded plans reproduce the reel at the last displayed beat. */
function useReviewAttempt(week: string, selectedFighter: string | undefined, owned: string[], refresh: () => void) {
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [issue, setIssue] = useState("");
  const checkpoint = useRef<CoachedAttemptSave | null>(null);

  const handoffEvent = (id: string) => ({ kind: "weekly", id: week, attemptId: id, from: "#today/review", context: { title: REVIEW.title, facts: [] } });
  const openMat = (saved: SavedSession, id: string, allowReplace = false) => {
    openActivityBout(handoffLaunch(saved, handoffEvent(id), REVIEW.difficulty), { replaceConfirmed: allowReplace });
  };
  const start = () => {
    setIssue("");
    const saved = readReview(week).active;
    if (saved?.handoff) { openMat(saved.handoff, saved.id); return; }
    const fighterId = saved?.fighterId ?? selectedFighter;
    if (!fighterId) return;
    try {
      const table = TABLE(saved?.edition);
      const edition = editionOf({ mode: "quick-duel", table });
      const { attempt: next, bossRevision } = buildAttempt(week, fighterId, owned, table, saved);
      const stored = saved ?? startCoachedAttempt(week, fighterId, edition, undefined, next.team, bossRevision);
      refresh();
      if (!stored) {
        if (!readReview(week).active && attemptsLeft(readReview(week)) > 0) setIssue("The review didn't start. This browser couldn't save the attempt. Free some space and try again.");
        return;
      }
      checkpoint.current = stored;
      setReport(null);
      setAttempt({ ...next, resultId: stored.id });
    } catch (error) {
      softFailure("quarterly-review-start", error);
      setIssue(saved ? "This saved review couldn't open. Try again or abandon the attempt." : "The review couldn't start. No attempt was used.");
    }
  };
  const save = (next: CoachedAttemptSave) => {
    const previous = checkpoint.current;
    if (!previous || !saveCoachedAttempt(week, previous, next)) {
      setIssue("The review couldn't save its progress. Close the reel and re-open the saved attempt to try again.");
      return false;
    }
    checkpoint.current = next;
    return true;
  };
  const saveBeat = (beat: number) => {
    const previous = checkpoint.current;
    if (previous && beat > previous.beat) save({ ...previous, beat });
  };
  const call = (planId: string) => {
    const previous = checkpoint.current;
    if (!attempt || !previous || !save({ ...previous, plans: [...previous.plans, planId] })) return;
    coach(attempt.review, planId);
    setAttempt(play(attempt));
  };
  const reset = () => { checkpoint.current = null; setAttempt(null); refresh(); };
  const close = () => {
    if (attempt && reviewDone(attempt.review)) {
      const filed = fileAttempt(week, attempt);
      setReport(filed);
      const report = savedReport(attempt.resultId, filed.damage, filed.rounds, filed.matchPayroll, filed.payroll);
      if (!careerStore.get().unsaved && !closeCoachedAttempt(week, attempt.resultId, report)) {
        setIssue("The review was filed but couldn't close its saved attempt. Open it again to retry.");
      }
    }
    reset();
  };
  const abandon = () => {
    const saved = readReview(week).active;
    if (!saved || !window.confirm("Abandon this review? The attempt you used will stay spent.")) return;
    if (saved.handoff && activityHandoff(handoffEvent(saved.id), savedDuelEvent(), duelSlotOccupied()) === "resume") {
      try { saveStorage.removeItem(ENGINE_DUEL_STORAGE_KEY); }
      catch { setIssue("This browser couldn't remove the review saved on the mat. Try again."); return; }
    }
    if (!closeCoachedAttempt(week, saved.id)) setIssue("The saved review couldn't be removed. Try again.");
    reset();
  };
  const takeOver = (eventIndex: number | null) => {
    const previous = checkpoint.current;
    if (!attempt || !previous) return;
    const replacing = activityHandoff(handoffEvent(previous.id), savedDuelEvent(), duelSlotOccupied()) === "replace";
    if (replacing && !window.confirm(`Taking over replaces the ${readSavedMatch()?.label ?? "other"} match saved on the mat. Keep going?`)) return;
    const saved = takeOverReview(attempt.review, eventIndex, week, previous.id);
    if (!save({ ...previous, handoff: saved })) return;
    reset();
    openMat(saved, previous.id, replacing);
  };
  return { attempt, report, issue, start, call, close, takeOver, saveBeat, pause: reset, abandon };
}

type Attempt = { review: CoachedReview; fighterId: string; bossId: string; team?: string[]; beats: ReelBeat[]; start: [number, number]; maxHp: [number, number]; resultId: string; initialBeat: number };
type Report = WeeklyFiled & { damage: number; rounds: number; calls: string[]; matchPayroll: Payroll | null; bossRevision: number | null };

/**
 * An attempt's bout: today's Quick Duel, or the V3 raid with its team (app/today/quarterly-raid.ts), replayed to `saved`,
 * on the rules a saved attempt was dealt. Returns the Boss rules revision dealt, for a new attempt to store.
 */
function buildAttempt(week: string, fighterId: string, owned: string[], table: TableOptions, saved?: CoachedAttemptSave) {
  const { fighterId: _lead, opponentId, edition: _edition, ...dealt } = attemptSetup(week, fighterId, owned, editionOf({ mode: "quick-duel", table }), saved);
  const review = startReview({ ...dealt, table });
  const [player, boss] = review.session.game.players;
  const team = dealt.rosters?.[0];
  let attempt = play({ review, fighterId, bossId: opponentId, ...(team ? { team } : {}), start: [player.hp, boss.hp], maxHp: [player.maxHp, boss.maxHp], beats: [], resultId: saved?.id ?? "", initialBeat: saved?.beat ?? -1 });
  for (const plan of saved?.plans ?? []) {
    if (reviewDone(review)) break;
    coach(review, plan);
    attempt = play(attempt);
  }
  return { attempt, bossRevision: dealt.bossRevision === 3 ? (3 as const) : undefined };
}

/** Each reel beat carries the engine event index used for handoff. */
function play(attempt: Attempt): Attempt {
  const from = attempt.review.shown;
  const stretch = playStretch(attempt.review);
  const beats = stretch.beats.map((beat) => ("at" in beat ? { ...beat, at: beat.at + from } : beat));
  return { ...attempt, beats: [...attempt.beats, ...beats] };
}

/** File a finished attempt once: the week's damage, its milestones, and the bout through the one reward door. */
const filedAttempts = new Map<string, Report>();
function fileAttempt(week: string, attempt: Attempt): Report {
  const known = filedAttempts.get(attempt.resultId);
  if (known) return known;
  const { review } = attempt;
  const damage = reviewDamage(review);
  const filed = fileWeeklyResult({ week, damage, fighterId: attempt.fighterId, resultId: attempt.resultId, bossRevision: review.session.setup.bossRevision });
  const receipt = matchReceipt(review.session, { auto: true });
  const matchPayroll = receipt ? careerStore.fileResult(receipt) : null;
  const report = { ...filed, damage, rounds: (review.session.game as unknown as { round: number }).round, calls: [...review.calls], matchPayroll, bossRevision: review.session.setup.bossRevision ?? null };
  filedAttempts.set(attempt.resultId, report);
  return report;
}

/** Under the panel after an attempt: the score, the week's best, the calls and what it paid. */
function ReviewReport({ report, week }: { report: Report; week: string }) {
  return <section className="qr-verdict" aria-label="Review report">
    <span className="eyebrow">Review filed · {report.rounds} rounds</span>
    <p><b>{report.damage} damage</b> to the {REVIEW.bossTitle}. {report.improved ? (report.previous ? `A new best this week (up from ${report.previous}).` : "Your first score this week.") : `Your best this week is still ${report.best}.`}</p>
    <p className="qr-calls">Your calls: {report.calls.map((id) => planById(id).name).join(" → ")}</p>
    <RewardGap week={week} best={report.best} paid={Boolean(report.payroll?.eligible)} milestones={reviewMilestones(report.bossRevision)} />
    <ReviewPay label="Coached bout pay" pay={report.matchPayroll} />
    {report.payroll?.eligible && <ReviewPay label="Weekly milestone rewards" pay={report.payroll} />}
  </section>;
}

function ReviewPay({ label, pay }: { label: string; pay: Payroll | null }) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  return <div className="qr-reward-summary"><strong>{label}</strong>
    {pay?.eligible ? <><RewardAmounts merit={pay.merit} counted={levelMeritOf(pay)} tickets={pay.tickets} stubs={pay.stubs} />
      <details className="qr-details" onToggle={(event) => setDetailsOpen(event.currentTarget.open)}><summary>How it adds up</summary>{detailsOpen && <PayrollReceipt payroll={pay} startDelay={0} />}</details></>
      : <p>{pay ? refusalWords(pay.reason).text : "No match pay was filed."}</p>}
  </div>;
}
