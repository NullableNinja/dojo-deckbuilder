// The Quarterly Review page (#review): this week's Regional Manager, your best damage, the week's milestones, today's
// attempts and the button that starts one. An attempt is a coached auto-battle (owner decision 185): it plays in the
// bout reel, stopping every few rounds for your call (app/today/quarterly-coaching.ts), and is filed the moment it ends.
// QuarterlyVerdict remains for a review fought on the mat before the change (an unfinished saved session).
import { useEffect, useMemo, useRef, useState } from "react";
import cardsJson from "../data/cards.json";
import { artistUrl, facingProps, fighterIllustrationUrl, type ArtCard } from "../cards/card-art";
import { BoutReelDialog } from "../mat/bout-reel-dialog";
import type { ReelBeat } from "../mat/bout-reel";
import { matchReceipt } from "../career/career-match";
import { COACHING, CoachedBout, PLANS, planById } from "./quarterly-coaching";
import { careerStore, economy, type Payroll } from "../career/career";
import { PayrollReceipt } from "../career/career-payroll";
import { readCollection } from "../collection/collection";
import { fighterShortName } from "../play/fighter-roster";
import { matchTable, useMatchEdition } from "../result/match-edition";
import { editionOf } from "../play/editions";
import type { TableOptions } from "../mat/engine-session";
import { attemptsLeft, fileDamage, readReview, REVIEW, reviewCardName, reviewFor, reviewSetup, spendAttempt, weekKey } from "./quarterly-review";
import { navigate } from "../shell/routing";
import "./quarterly-review.css";
import { FoldPay, LeadOn } from "../result/result-primary";

type Card = { catalogId: string; name: string; cardType: string };
const CARDS = (cardsJson as unknown as { cards: Card[] }).cards;
const BY_ID = new Map(CARDS.map((card) => [card.catalogId, card]));
const portrait = (id: string) => { const card = BY_ID.get(id); return card ? fighterIllustrationUrl(card) ?? artistUrl(card) : undefined; };
const shortName = fighterShortName;
const cardName = (id: string) => BY_ID.get(id)?.name ?? "a card";
const MILESTONES = economy.packs.earnRules.weeklyBoss?.milestones ?? [];
const paidMilestone = (week: string, damage: number) => Boolean(careerStore.get().state?.receipts.some((entry) => entry.matchId === `weekly:${week}:${damage}`));
// The review is dealt in the printing the edition policy names for it (content/edition-policy.json): the same table for
// everyone. Its Equipment is drawn from the printing the table deals (app/today/quarterly-review.ts).
const REVIEW_TABLE: TableOptions = { tempo: true, locations: false, balancedMarket: true, houseRules: [] };
const TABLE = () => matchTable("weekly", REVIEW_TABLE);

function Milestones({ week, best }: { week: string; best: number }) {
  const top = MILESTONES.at(-1)?.damage ?? 1;
  return <ol className="qr-milestones" aria-label="This week's damage milestones">
    <i className="qr-milestones-fill" style={{ width: `${Math.min(100, (best / top) * 100)}%` }} aria-hidden="true" />
    {MILESTONES.map((milestone) => {
      const reached = best >= milestone.damage || paidMilestone(week, milestone.damage);
      const reward = [milestone.merit ? `${milestone.merit} Merit` : "", milestone["booster-ticket"] ? "a Booster Ticket" : "", milestone["ticket-stub"] ? "a Ticket Stub" : ""].filter(Boolean).join(" + ");
      return <li key={milestone.damage} className={reached ? "is-reached" : ""} style={{ left: `${(milestone.damage / top) * 100}%` }}>
        <b>{milestone.damage}</b><span className="sr-only">{` damage: ${reward}${reached ? ", reached" : ""}`}</span>
      </li>;
    })}
  </ol>;
}

export function QuarterlyReview() {
  const week = weekKey();
  const edition = useMatchEdition("weekly");
  const review = reviewFor(week, edition);
  const [record, setRecord] = useState(() => readReview(week));
  const owns = useMemo(() => readCollection("career", careerStore.get()).owns, []);
  const roster = CARDS.filter((card) => card.cardType === "Character" && owns(card.catalogId));
  const [fighterId, setFighterId] = useState(() => record.bestFighter && roster.some((card) => card.catalogId === record.bestFighter) ? record.bestFighter : roster[0]?.catalogId ?? "");
  const left = attemptsLeft(record);
  const setup = fighterId ? reviewSetup(week, fighterId, edition) : null;
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const start = () => {
    if (!setup) return;
    const spent = spendAttempt(week);
    setRecord(readReview(week));
    if (!spent) return;
    setReport(null);
    // The Equipment comes from the printing this table deals, whatever the page showed a render ago.
    const table = TABLE();
    const dealt = reviewSetup(week, setup.fighterId, editionOf({ mode: "quick-duel", table }));
    const bout = new CoachedBout({ mode: "quick-duel", seed: dealt.seed, fighters: [dealt.fighterId, dealt.opponentId], table, difficulty: dealt.difficulty, event: dealt.event, position: dealt.position });
    const game = bout.session.game as unknown as { players: { hp: number; maxHp: number }[] };
    const opening: Attempt = { bout, fighterId: setup.fighterId, bossId: setup.opponentId, beats: [], start: [game.players[0].hp, game.players[1].hp], maxHp: [game.players[0].maxHp, game.players[1].maxHp], report: null, resultId: `${week}:${Date.now()}` };
    setAttempt(play(opening));
  };
  /** Play the next stretch and add its beats; file the attempt the moment the bout ends. */
  const play = (current: Attempt): Attempt => {
    const stretch = current.bout.playStretch();
    const next = { ...current, beats: [...current.beats, ...stretch.beats] };
    if (stretch.done) next.report = fileAttempt(week, current, stretch.damage, stretch.round);
    return next;
  };
  const call = (planId: string) => { if (!attempt) return; attempt.bout.coach(planId); setAttempt(play(attempt)); };
  const close = () => { if (attempt?.report) { setReport(attempt.report); setRecord(readReview(week)); } setAttempt(null); };
  const boss = setup?.opponentId ?? review.bossId;
  const bossArt = portrait(boss);
  return <section className="qr-panel" aria-labelledby="qr-title">
    <header className="qr-header">
      <span className="eyebrow">Weekly boss · New Manager every Monday</span>
      <h1 id="review-title">{REVIEW.title}</h1>
    </header>
    <div className="qr-manager">
      <span className="eyebrow">{REVIEW.bossTitle} · {week.replace("-W", ", week ")}</span>
      <h2 id="qr-title">{shortName(boss)}</h2>
      <p className="qr-facts">{REVIEW.bossHp} HP · {REVIEW.difficulty} difficulty</p>
      <p className="qr-attempts">{left ? `${left} ${left === 1 ? "attempt" : "attempts"} left today` : "No attempts left today"}</p>
    </div>
    {bossArt && <div className="qr-boss" aria-hidden="true"><img src={bossArt} alt="" decoding="async" {...facingProps(bossArt)} /></div>}
    <div className="qr-body">
      <div className="qr-actions">
        <label className="qr-fighter"><span>Your fighter</span>
          <select value={fighterId} onChange={(event) => setFighterId(event.target.value)}>{roster.map((card) => <option key={card.catalogId} value={card.catalogId}>{card.name}</option>)}</select>
        </label>
        <button type="button" className="button primary" onClick={start} disabled={!left || !setup}>{left ? "Start the review" : "Back tomorrow"} <span aria-hidden="true">→</span></button>
      </div>
      {report && <ReviewReport report={report} />}
      <div className="qr-scorecard">
        <h3>This week's damage</h3>
        <dl className="qr-stats">
          <div><dt>Your best</dt><dd>{record.best}{record.bestFighter ? <small> with {shortName(record.bestFighter)}</small> : null}</dd></div>
          {record.lastWeek && <div><dt>Last week</dt><dd>{record.lastWeek.best}</dd></div>}
        </dl>
        <Milestones week={week} best={record.best} />
      </div>
      <details className="qr-details">
        <summary>Review briefing</summary>
        <p className="qr-briefing">{review.briefing}</p>
        <p>The Manager carries {reviewCardName(review.equipment) ?? "something heavy"}. Your agent fights on its own, and you call the plan every {COACHING.every} rounds. Your score is the damage you deal before you go down. Milestones pay once a week.</p>
      </details>
    </div>
    {attempt && <BoutReelDialog beats={attempt.beats} start={attempt.start} place={REVIEW.title} cardName={cardName} onClose={close}
      fighters={[{ card: BY_ID.get(attempt.fighterId) as unknown as ArtCard, name: shortName(attempt.fighterId), maxHp: attempt.maxHp[0] }, { card: BY_ID.get(attempt.bossId) as unknown as ArtCard, name: shortName(attempt.bossId), maxHp: attempt.maxHp[1] }]}
      stamp={attempt.report ? `${attempt.report.damage} dmg` : undefined}
      between={<CoachCall bout={attempt.bout} beats={attempt.beats} onCall={call} />} />}
  </section>;
}

/** An attempt in progress: the coached bout and every beat played so far. */
type Attempt = { bout: CoachedBout; fighterId: string; bossId: string; beats: ReelBeat[]; start: [number, number]; maxHp: [number, number]; report: Report | null; resultId: string };
type Report = Filed & { damage: number; rounds: number; calls: string[]; matchPayroll: Payroll | null };

function fileAttempt(week: string, attempt: Attempt, damage: number, rounds: number): Report {
  const filed = fileResult(week, damage, attempt.fighterId, attempt.resultId);
  const receipt = matchReceipt(attempt.bout.session, { auto: true });
  const matchPayroll = receipt && careerStore.get().status === "career" ? careerStore.recordMatch(receipt) : null;
  return { ...filed, damage, rounds, calls: [...attempt.bout.plans], matchPayroll };
}

/** The corner's call at a break: where the bout stands and the three game plans. */
function CoachCall({ bout, beats, onCall }: { bout: CoachedBout; beats: ReelBeat[]; onCall: (planId: string) => void }) {
  const currentRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { currentRef.current?.focus(); }, []);
  const last = beats.at(-1);
  const hp = last?.hp[0] ?? 0;
  return <div className="qr-call" role="group" aria-labelledby="qr-call-title">
    <p id="qr-call-title"><b>Your call, coach.</b> {bout.damage} damage dealt, {hp} HP left. How should your agent fight the next {COACHING.every} rounds?</p>
    <div className="qr-call-plans">{PLANS.map((plan) => <button key={plan.id} type="button" ref={plan.id === bout.plan ? currentRef : undefined} className={`qr-plan${plan.id === bout.plan ? " is-current" : ""}`} onClick={() => onCall(plan.id)}>
      <b>{plan.name}{plan.id === bout.plan ? <small> · current plan</small> : null}</b><span>{plan.call}</span>
    </button>)}</div>
  </div>;
}

/** Under the panel after an attempt: the score, the week's best, the calls and what it paid. */
function ReviewReport({ report }: { report: Report }) {
  return <section className="qr-verdict" aria-label="Review report">
    <span className="eyebrow">Review filed · {report.rounds} rounds</span>
    <p><b>{report.damage} damage</b> to the {REVIEW.bossTitle}. {report.improved ? (report.previous ? `A new best this week (up from ${report.previous}).` : "Your first score this week.") : `Your best this week is still ${report.best}.`}</p>
    <p className="qr-calls">Your calls: {report.calls.map((id) => planById(id).name).join(" → ")}</p>
    {report.payroll?.eligible ? <PayrollReceipt payroll={report.payroll} startDelay={200} /> : null}
    {report.matchPayroll?.eligible ? <PayrollReceipt payroll={report.matchPayroll} startDelay={400} /> : null}
  </section>;
}

/** Under a finished attempt's result: the damage, the week's best, and any milestones it reached (paid once). */
type Filed = { improved: boolean; previous: number; best: number; payroll: Payroll | null };
// Filed once per result, even when the result screen renders more than once.
const filedResults = new Map<string, Filed>();
function fileResult(week: string, damage: number, fighterId: string, resultId: string): Filed {
  const known = filedResults.get(resultId);
  if (known) return known;
  const { record, improved, previous } = fileDamage(week, damage, fighterId);
  const payroll = careerStore.get().status === "career" ? careerStore.recordWeeklyBoss({ week, damage }) : null;
  const filed = { improved, previous, best: record.best, payroll };
  filedResults.set(resultId, filed);
  return filed;
}

export function QuarterlyVerdict({ week, damage, fighterId, resultId }: { week: string; damage: number; fighterId: string; resultId: string }) {
  const { improved, previous, best, payroll } = fileResult(week, damage, fighterId, resultId);
  return <section className="qr-verdict" aria-label={REVIEW.title}>
    <span className="eyebrow">{REVIEW.title}</span>
    <p><b>{damage} damage</b> to the {REVIEW.bossTitle}. {improved ? (previous ? `A new best this week (up from ${previous}).` : "Your first score this week.") : `Your best this week is still ${best}.`}</p>
    <FoldPay id="quarterly-milestone" label="Quarterly Review milestone" payroll={payroll}>{payroll?.eligible ? <PayrollReceipt payroll={payroll} startDelay={200} /> : null}</FoldPay>
    <LeadOn label="Back to the review" onPress={() => navigate({ page: "review" })} />
  </section>;
}
