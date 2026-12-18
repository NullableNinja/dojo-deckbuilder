// The Quarterly Review page (#review): this week's Regional Manager, your best damage, the week's milestones, today's
// attempts and the button that starts one. An attempt is a coached auto-battle (owner decision 185): it plays in the
// bout reel, stopping every few rounds for your call (app/today/quarterly-coaching.ts), and is filed once the reel has
// shown its end. Take over (plan §2.4) plays on from the beat on screen on the #play mat: the week's score then counts
// as played by hand, coaching ends at the cut, and the mat files it through QuarterlyVerdict.
import { Suspense, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import cardsJson from "../data/cards.json";
import runtime from "../../content/editions/second-printing/runtime.json";
import { CharacterCard } from "../cards/character-card";
import { FIGHTER_CARDS, type IndexedFighter } from "../cards/card-index";
import { RosterStrip } from "../play/roster-strip";
import { DetailModal } from "../ui/detail-modal";
import { lazyWithRetry } from "../shell/lazy-with-retry";
import { filedToday } from "./local-day";
import { artistUrl, facingProps, fighterIllustrationUrl, type ArtCard } from "../cards/card-art";
import { BoutReelDialog } from "../mat/bout-reel-dialog";
import type { ReelBeat } from "../mat/bout-reel";
import { matchReceipt } from "../career/career-match";
import { COACHING, PLANS, coach, currentPlan, planById, playStretch, reviewDamage, reviewDone, startReview, takeOverReview, type CoachedReview } from "./quarterly-coaching";
import { careerStore, economy, type Payroll } from "../career/career";
import { PayrollReceipt, refusalWords } from "../career/career-payroll";
import { RewardAmounts } from "../career/reward-amounts";
import { levelMeritOf } from "../result/payroll-reveal";
import { readCollection } from "../collection/collection";
import { fighterShortName } from "../play/fighter-roster";
import { matchTable, useMatchEdition } from "../result/match-edition";
import { editionOf, type Edition } from "../play/editions";
import type { SavedSession, TableOptions } from "../mat/engine-session";
import { ENGINE_DUEL_STORAGE_KEY, NEEDS_THE_PLAYER, savedDuelEvent } from "../play/launch-queue";
import { attemptsLeft, closeCoachedAttempt, equipmentRule, fileDamage, nextPayWords, readReview, REVIEW, REVIEW_MILESTONES, rewardLabel, reviewFor, saveCoachedAttempt, startCoachedAttempt, weekKey, type CoachedAttemptSave, type ReviewReportSave } from "./quarterly-review";
import { navigate } from "../shell/routing";
import { handoffFighters, weeklySetup } from "./quarterly-raid";
import "./quarterly-review.css";
import { FoldPay, LeadOn } from "../result/result-primary";
import { VerdictPanel } from "../ui/verdict-panel";
import { softFailure } from "../platform/soft-failure";
import { openActivityBout } from "./event-handoff";
import { activityHandoff } from "../result/match-events.ts";
import { readSavedMatch, storedDuelToResume } from "../mat/saved-match";
import { saveStorage } from "../platform/save-store.ts";

type Card = { catalogId: string; name: string; cardType: string };
const CARDS = (cardsJson as unknown as { cards: Card[] }).cards;
const BY_ID = new Map(CARDS.map((card) => [card.catalogId, card]));
const portrait = (id: string) => { const card = BY_ID.get(id); return card ? fighterIllustrationUrl(card) ?? artistUrl(card) : undefined; };
const shortName = fighterShortName;
const cardName = (id: string) => BY_ID.get(id)?.name ?? "a card";
const paidMilestone = (week: string, damage: number) => Boolean(careerStore.get().state?.receipts.some((entry) => entry.matchId === `weekly:${week}:${damage}`));
// The review is dealt in the printing the edition policy names for it (content/edition-policy.json): the same table for
// everyone. Its Equipment is drawn from the printing the table deals (app/today/quarterly-review.ts).
const REVIEW_TABLE: TableOptions = { tempo: true, locations: false, balancedMarket: true, houseRules: [] };
const TABLE = (edition?: Edition) => matchTable("weekly", REVIEW_TABLE, undefined, undefined, undefined, edition);

const PackCardDossier = lazyWithRetry(() => import("../collection/pack-card-dossier"));
const weekDates = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
const reached = (week: string, best: number, damage: number) => best >= damage || paidMilestone(week, damage);
const nextMilestone = (week: string, best: number) => REVIEW_MILESTONES.find((milestone) => !reached(week, best, milestone.damage));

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

function Milestones({ week, best }: { week: string; best: number }) {
  const next = nextMilestone(week, best);
  return <>
    {next ? <label className="qr-next-reward">
      <span>Progress to {next.damage} damage</span>
      <progress max={next.damage} value={Math.min(best, next.damage)} />
    </label> : <p>All weekly milestones reached.</p>}
    <details className="qr-details">
      <summary>All damage milestones</summary>
      <ul className="qr-rewards">{REVIEW_MILESTONES.map((milestone) => <li key={milestone.damage}>
        {milestone.damage} damage · {rewardLabel(milestone)}{reached(week, best, milestone.damage) && " · Reached"}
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

function FighterPicker({ roster, selected, onPick, onClose }: { roster: IndexedFighter[]; selected: string; onPick: (id: string) => void; onClose: () => void }) {
  const [search, setSearch] = useState("");
  const fighters = roster.filter(({ name }) => name.toLowerCase().includes(search.trim().toLowerCase()));
  return <DetailModal eyebrow="Quarterly Review" title="Choose your fighter" variant="sheet" accent="gold" onClose={onClose}>
    <label className="qr-search">Find a fighter <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
    {fighters.length ? <RosterStrip label="Fighters you can send to the review" items={fighters} itemKey={(card) => card.catalogId} wrapWide className="qr-roster" renderItem={(card) => <button type="button" aria-pressed={card.catalogId === selected} onClick={() => onPick(card.catalogId)}>
      <CharacterCard fighter={card} />
    </button>} /> : <p role="status">No fighters match that search.</p>}
  </DetailModal>;
}

function RewardGap({ week, best, paid }: { week: string; best: number; paid: boolean }) {
  const next = nextMilestone(week, best);
  return <p className="qr-reward-gap">{!paid && "No milestone reached this time. "}{next ? `Next milestone: ${next.damage - best} more damage for ${rewardLabel(next)}.` : "All weekly milestones reached."}</p>;
}

/** This attempt's setup (today's Quick Duel or the V3 raid) and the two fighters backing your lead in a raid. */
function weeklyAttempt(week: string, lead: string | undefined, roster: IndexedFighter[], active: CoachedAttemptSave | undefined, edition: Edition) {
  const owned = roster.map((card) => card.catalogId);
  const setup = lead ? weeklySetup(week, lead, owned, active?.edition ?? edition, undefined, active?.team) : null;
  return { owned, setup, bench: setup?.rosters?.[0].slice(1) ?? [] };
}

export function QuarterlyReview() {
  const [week] = useState(weekKey);
  const edition = useMatchEdition("weekly");
  const review = reviewFor(week, edition);
  const [record, setRecord] = useState(() => readReview(week));
  const owns = useMemo(() => readCollection("career", careerStore.get()).owns, []);
  const roster = FIGHTER_CARDS.filter((card) => owns(card.catalogId));
  const [pickerOpen, setPickerOpen] = useState(false);
  const [equipmentOpen, setEquipmentOpen] = useState(false);
  const equipmentButton = useRef<HTMLButtonElement>(null);
  const equipment = runtime.cards.find((card) => card.catalogId === review.equipment);
  const closeEquipment = () => { setEquipmentOpen(false); equipmentButton.current?.focus({ preventScroll: true }); };
  const [fighterId, setFighterId] = useState(() => record.bestFighter && roster.some((card) => card.catalogId === record.bestFighter) ? record.bestFighter : roster[0]?.catalogId ?? "");
  const left = attemptsLeft(record);
  const selectedFighter = record.active?.fighterId ?? fighterId;
  const { owned, setup, bench } = weeklyAttempt(week, selectedFighter, roster, record.active, edition);
  const { attempt, report, issue, start, call, close, takeOver, saveBeat, pause, abandon } = useReviewAttempt(week, selectedFighter, owned, () => setRecord(readReview(week)));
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
        <div className="qr-fighter"><span>Your fighter</span>
          <button type="button" className="button ghost" aria-haspopup="dialog" disabled={Boolean(record.active)} onClick={() => setPickerOpen(true)}>{selectedFighter ? shortName(selectedFighter) : "Choose a fighter"}</button>{bench.length > 0 && <small className="qr-bench">Backed by {bench.map(shortName).join(" and ")}</small>}
        </div>
        <p className="qr-rules">Coach every {COACHING.every} rounds · score = damage</p>
        {record.active && <p className="qr-rules qr-checkpoint" role="status">{record.active.handoff ? "Saved on the mat. Finish this review by hand." : `Review paused. ${record.active.plans.length} coaching ${record.active.plans.length === 1 ? "call" : "calls"} saved.`} Resuming uses no extra attempt.</p>}
        {(record.active || left > 0) && <button type="button" className="bout-fight qr-start" aria-describedby={!record.active ? "qr-attempt-cost" : undefined} onClick={start} disabled={!record.active && !setup}>{record.active?.handoff ? "Resume on the mat" : record.active ? "Resume your review" : "Start the review"} <span aria-hidden="true">→</span></button>}
        {(record.active || left > 0) && <p className="qr-next-pay">{nextPayWords(nextMilestone(week, record.best))}</p>}
        {!record.active && <p className="qr-rules" id="qr-attempt-cost">{left ? "Uses one attempt." : nextReset()}</p>}
        {record.active && <button type="button" className="button ghost" onClick={abandon}>Abandon this attempt</button>}
      </div>
      {issue && <p className="qr-save-trouble" role="alert">{issue}</p>}{report && <ReviewReport report={report} week={week} />}
      <div className="qr-scorecard">
        <h3>This week's damage</h3>
        <dl className="qr-stats">
          <div><dt>Your best</dt><dd>{record.best}{record.bestFighter ? <small> with {shortName(record.bestFighter)}</small> : null}</dd></div>
          {record.lastWeek && <div><dt>Last week</dt><dd>{record.lastWeek.best}</dd></div>}
        </dl>
        <Milestones week={week} best={record.best} />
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
        <p>Coached reviews use the Timesheet and count {Math.round(economy.clearanceWeight("quarterly-review") * 100)}% of their paid Merit toward Clearance, whether you watch or skip. If you take over, the mat tracks the turns you play yourself.</p>
      </details>
    </div>
    {pickerOpen && <FighterPicker roster={roster} selected={selectedFighter} onPick={(id) => { setFighterId(id); setPickerOpen(false); }} onClose={() => setPickerOpen(false)} />}
    {equipmentOpen && equipment && <Suspense fallback={<p role="status">Opening equipment details…</p>}><PackCardDossier
      target={{ key: `${economy.packs.secondPrinting.keyPrefix}${equipment.catalogId}`, printing: "second-printing", catalogId: equipment.catalogId, foil: false }}
      from="Regional Manager equipment" note="" positionLabel="" still onClose={closeEquipment} /></Suspense>}
    {attempt && <BoutReelDialog beats={attempt.beats} start={attempt.start} place={REVIEW.title} cardName={cardName} onClose={close}
      fighters={[{ card: BY_ID.get(attempt.fighterId) as unknown as ArtCard, name: shortName(attempt.fighterId), maxHp: attempt.maxHp[0] }, { card: BY_ID.get(attempt.bossId) as unknown as ArtCard, name: shortName(attempt.bossId), maxHp: attempt.maxHp[1] }]}
      stamp={reviewDone(attempt.review) ? `${reviewDamage(attempt.review)} dmg` : undefined}
      onTakeOver={(eventIndex) => takeOver(eventIndex)}
      initialBeat={attempt.initialBeat} onBeat={saveBeat} onDismiss={pause} dismissLabel="Pause and save review"
      between={<CoachCall review={attempt.review} beats={attempt.beats} names={[shortName(attempt.fighterId), shortName(attempt.bossId)]} onCall={call} onTakeOver={() => takeOver(null)} />} />}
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
    openActivityBout({ ...handoffFighters(saved.setup), seed: saved.setup.seed, table: saved.setup.table as TableOptions, difficulty: saved.setup.difficulty ?? REVIEW.difficulty, event: handoffEvent(id), restore: saved, auto: NEEDS_THE_PLAYER }, { replaceConfirmed: allowReplace });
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
      const next = buildAttempt(week, fighterId, owned, table, saved);
      const stored = saved ?? startCoachedAttempt(week, fighterId, edition, undefined, next.team);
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
    if (saved.handoff && activityHandoff(handoffEvent(saved.id), savedDuelEvent(), storedDuelToResume()) === "resume") {
      try { saveStorage.removeItem(ENGINE_DUEL_STORAGE_KEY); }
      catch { setIssue("This browser couldn't remove the review saved on the mat. Try again."); return; }
    }
    if (!closeCoachedAttempt(week, saved.id)) setIssue("The saved review couldn't be removed. Try again.");
    reset();
  };
  const takeOver = (eventIndex: number | null) => {
    const previous = checkpoint.current;
    if (!attempt || !previous) return;
    const replacing = activityHandoff(handoffEvent(previous.id), savedDuelEvent(), storedDuelToResume()) === "replace";
    if (replacing && !window.confirm(`Taking over replaces the ${readSavedMatch()?.label ?? "other"} match saved on the mat. Keep going?`)) return;
    const saved = takeOverReview(attempt.review, eventIndex, week, previous.id);
    if (!save({ ...previous, handoff: saved })) return;
    reset();
    openMat(saved, previous.id, replacing);
  };
  return { attempt, report, issue, start, call, close, takeOver, saveBeat, pause: reset, abandon };
}

type Attempt = { review: CoachedReview; fighterId: string; bossId: string; team?: string[]; beats: ReelBeat[]; start: [number, number]; maxHp: [number, number]; resultId: string; initialBeat: number };
type Report = Filed & { damage: number; rounds: number; calls: string[]; matchPayroll: Payroll | null };

function savedReport(id: string, damage: number, rounds: number, match: Payroll | null, milestones: Payroll | null): ReviewReportSave {
  const compact = (pay: Payroll | null) => pay?.eligible ? { merit: pay.merit, counted: levelMeritOf(pay), tickets: pay.tickets, stubs: pay.stubs } : null;
  return { id, damage, rounds, match: compact(match), milestones: compact(milestones) };
}

/** An attempt's bout: today's Quick Duel, or the V3 raid with its team (app/today/quarterly-raid.ts), replayed to `saved`. */
function buildAttempt(week: string, fighterId: string, owned: string[], table: TableOptions, saved?: CoachedAttemptSave) {
  const { fighterId: _lead, opponentId, edition: _edition, ...dealt } = weeklySetup(week, fighterId, owned, editionOf({ mode: "quick-duel", table }), undefined, saved?.team);
  const review = startReview({ ...dealt, table });
  const [player, boss] = review.session.game.players;
  const team = dealt.rosters?.[0];
  let attempt = play({ review, fighterId, bossId: opponentId, ...(team ? { team } : {}), start: [player.hp, boss.hp], maxHp: [player.maxHp, boss.maxHp], beats: [], resultId: saved?.id ?? "", initialBeat: saved?.beat ?? -1 });
  for (const plan of saved?.plans ?? []) {
    if (reviewDone(review)) break;
    coach(review, plan);
    attempt = play(attempt);
  }
  return attempt;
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
  const filed = fileResult(week, damage, attempt.fighterId, attempt.resultId, review.session.setup.bossRevision);
  const receipt = matchReceipt(review.session, { auto: true });
  const matchPayroll = receipt ? careerStore.fileResult(receipt) : null;
  const report = { ...filed, damage, rounds: (review.session.game as unknown as { round: number }).round, calls: [...review.calls], matchPayroll };
  filedAttempts.set(attempt.resultId, report);
  return report;
}

/** The corner's call at a break: where the bout stands, the three game plans, and Take over. */
function CoachCall({ review, beats, names, onCall, onTakeOver }: { review: CoachedReview; beats: ReelBeat[]; names: [string, string]; onCall: (planId: string) => void; onTakeOver: () => void }) {
  const currentRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { currentRef.current?.focus(); }, []);
  const last = beats.at(-1);
  const hp = last?.hp[0] ?? 0;
  const current = currentPlan(review);
  // The round and both HP values head the call (UX-10): on a short landscape screen the stage above has scrolled away.
  return <div className="qr-call" role="group" aria-labelledby="qr-call-title">
    <dl className="qr-call-score" aria-label="Where the bout stands"><div><dt>Round</dt><dd>{last?.round ?? 1}</dd></div><div><dt>{names[0]}</dt><dd>{hp} HP</dd></div><div><dt>{names[1]}</dt><dd>{last?.hp[1] ?? 0} HP</dd></div></dl>
    <p id="qr-call-title"><b>Call {Math.min(review.calls.length, COACHING.calls)} of {COACHING.calls}.</b> {reviewDamage(review)} damage dealt. Current plan: {planById(current).name}.</p>
    <div className="qr-call-plans">
      <button type="button" ref={currentRef} className="qr-plan is-current" onClick={() => onCall(current)}><b>Keep current plan</b><span>{planById(current).call}</span></button>
      {PLANS.filter((plan) => plan.id !== current).map((plan) => <button key={plan.id} type="button" className="qr-plan" onClick={() => onCall(plan.id)}>
        <b>{plan.name}</b><span>{plan.call}</span>
      </button>)}
    </div>
    <p className="qr-call-takeover"><button type="button" className="button ghost" onClick={onTakeOver}>Take over</button> <span>Fight the rest yourself on the mat. Your score then counts as played by hand, and the coaching stops.</span></p>
  </div>;
}

/** Under the panel after an attempt: the score, the week's best, the calls and what it paid. */
function ReviewReport({ report, week }: { report: Report; week: string }) {
  return <section className="qr-verdict" aria-label="Review report">
    <span className="eyebrow">Review filed · {report.rounds} rounds</span>
    <p><b>{report.damage} damage</b> to the {REVIEW.bossTitle}. {report.improved ? (report.previous ? `A new best this week (up from ${report.previous}).` : "Your first score this week.") : `Your best this week is still ${report.best}.`}</p>
    <p className="qr-calls">Your calls: {report.calls.map((id) => planById(id).name).join(" → ")}</p>
    <RewardGap week={week} best={report.best} paid={Boolean(report.payroll?.eligible)} />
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

/** Under a finished attempt's result: the damage, the week's best, and any milestones it reached (paid once). */
type Filed = { improved: boolean; previous: number; best: number; payroll: Payroll | null };
// Filed once per result, even when the result screen renders more than once.
const filedResults = new Map<string, Filed>();
/** `bossRevision`: the Boss rules the attempt was dealt on, which choose the week's milestone table. */
function fileResult(week: string, damage: number, fighterId: string, resultId: string, bossRevision?: number | null): Filed {
  const known = filedResults.get(resultId);
  if (known) return known;
  const { record, improved, previous } = fileDamage(week, damage, fighterId);
  const payroll = careerStore.get().status === "career" ? careerStore.recordWeeklyBoss({ week, damage, bossRevision }) : null;
  const filed = { improved, previous, best: record.best, payroll };
  filedResults.set(resultId, filed);
  return filed;
}

export function QuarterlyVerdict({ week, damage, fighterId, resultId, attemptId, rounds, matchPayroll, bossRevision }: { week: string; damage: number; fighterId: string; resultId: string; attemptId?: string; rounds: number; matchPayroll: Payroll | null; bossRevision?: number | null }) {
  const { improved, previous, best, payroll } = fileResult(week, damage, fighterId, resultId, bossRevision);
  useEffect(() => {
    if (attemptId && !careerStore.get().unsaved) closeCoachedAttempt(week, attemptId, savedReport(attemptId, damage, rounds, matchPayroll, payroll));
  }, [week, attemptId, damage, rounds, matchPayroll, payroll]);
  return <VerdictPanel label={REVIEW.title} eyebrow={REVIEW.title} onward={<LeadOn label="Back to the review" onPress={() => navigate({ page: "review" })} />}>
    <p><b>{damage} damage</b> to the {REVIEW.bossTitle}. {improved ? (previous ? `A new best this week (up from ${previous}).` : "Your first score this week.") : `Your best this week is still ${best}.`}</p>
    <RewardGap week={week} best={best} paid={Boolean(payroll?.eligible)} />
    <FoldPay id="quarterly-milestone" label="Quarterly Review milestone" payroll={payroll}>{payroll?.eligible ? <PayrollReceipt payroll={payroll} startDelay={200} /> : null}</FoldPay>
  </VerdictPanel>;
}
