// The Quarterly Review as a weekly raid (#review while content `raidRevision` is 2; docs/quarterly-review-v2.md): this
// week's raid Boss, its three phases and their mechanics, your best damage and mechanics handled, the milestones, today's
// attempts and the button that starts one. Loaded lazily by app/today/quarterly-review-panel.tsx, so neither Home nor the
// classic review carries it. An attempt is the same coached auto-battle as the classic review (app/today/
// quarterly-coaching.ts) on a one-stage Boss Blitz under Boss rules revision 2: the corner calls a plan every few rounds
// and at each new phase, where the phase's own plan joins the standing ones. Take over plays on from the beat on screen
// on the #play mat. Personal records only: nothing here compares you with anyone else.
import { useEffect, useMemo, useRef, useState } from "react";
import cardsJson from "../data/cards.json";
import type { ArtCard } from "../cards/card-art";
import { facingProps } from "../cards/card-art";
import { BoutReelDialog } from "../mat/bout-reel-dialog";
import type { ReelBeat } from "../mat/bout-reel";
import { matchReceipt } from "../career/career-match";
import { careerStore, type Payroll } from "../career/career";
import { launch } from "../play/launch";
import { PayrollReceipt } from "../career/career-payroll";
import { readCollection } from "../collection/collection";
import { catalogCardName, fighterPortrait, fighterShortName } from "../play/fighter-roster";
import { matchTable } from "../result/match-edition";
import type { TableOptions } from "../mat/engine-session";
import { NEEDS_THE_PLAYER } from "../play/launch-queue";
import { attemptsLeft, readReview, REVIEW, spendAttempt, weekKey } from "./quarterly-review";
import { PLANS, coach, currentPlan, planById, playStretch, reviewDamage, reviewDone, reviewPhase, startReview, takeOverReview, type CoachedReview } from "./quarterly-coaching";
import { phasePlan, RAID, raidBossFor, raidMechanics, raidSetup, type RaidBoss, type RaidEncounter } from "./quarterly-raid";
import { damageLine, fileResult, handledLine, Milestones, type Filed } from "./quarterly-review-panel";
import "./quarterly-review.css";

type Card = { catalogId: string; name: string; cardType: string };
const CARDS = (cardsJson as unknown as { cards: Card[] }).cards;
const BY_ID = new Map(CARDS.map((card) => [card.catalogId, card]));
const REVIEW_TABLE: TableOptions = { tempo: true, locations: false, balancedMarket: true, houseRules: [] };
const TABLE = () => matchTable("weekly", REVIEW_TABLE, "dojo-drama");
const cardName = (id: string) => catalogCardName(id) ?? BY_ID.get(id)?.name ?? "a card";
/** A part's or a deadline's id as words ("evidence-binder" → "evidence binder"). */
const words = (id: string) => id.replaceAll("-", " ");

/** When a phase begins, in words (the first phase opens the raid). */
function gateWords(encounter: RaidEncounter, index: number) {
  const trigger = encounter.phases[index].trigger as Record<string, number | string> | undefined;
  if (!trigger) return "From the first bell";
  if (trigger.hpFractionAtMost !== undefined) return `At ${Math.floor(encounter.hp * Number(trigger.hpFractionAtMost))} HP`;
  if (trigger.hpAtMost !== undefined) return `At ${trigger.hpAtMost} HP`;
  if (trigger.partBroken !== undefined) return `Once the ${words(String(trigger.partBroken))} breaks`;
  if (trigger.deadlineFired !== undefined) return `When the ${words(String(trigger.deadlineFired))} runs out`;
  return `From round ${trigger.round}`;
}

/** What a phase brings onto the mat: its armor parts and deadlines, in words. */
function mechanicWords(encounter: RaidEncounter, index: number) {
  return (encounter.phases[index].start ?? []).map((step) => step.verb === "armorPart"
    ? `${words(String(step.id))}: ${step.hp} HP, soaks up to ${step.reduction} of each hit; aim at it to break it`
    : `${words(String(step.id))}: due in ${step.turns} Boss turns; ${(step.postpone as { damage: number }).damage} damage pushes it back`);
}

/** The raid's three phases as a track: name, when it begins, what it brings, and its own coaching plan. */
function RaidPhases({ boss }: { boss: RaidBoss }) {
  return <ol className="qr-phases" aria-label={`${boss.title}: phases`}>
    {boss.encounter.phases.map((phase, index) => <li key={phase.id}>
      <span className="qr-phase-gate">{gateWords(boss.encounter, index)}</span>
      <b>{phase.name}</b>
      {mechanicWords(boss.encounter, index).map((line) => <span key={line} className="qr-phase-mechanic">{line}</span>)}
      <span className="qr-phase-plan">Phase call: {phasePlan(boss, index)?.name}</span>
    </li>)}
  </ol>;
}

export function QuarterlyRaid() {
  const week = weekKey();
  const [record, setRecord] = useState(() => readReview(week));
  const owns = useMemo(() => readCollection("career", careerStore.get()).owns, []);
  const roster = CARDS.filter((card) => card.cardType === "Character" && owns(card.catalogId));
  const [fighterId, setFighterId] = useState(() => record.bestFighter && roster.some((card) => card.catalogId === record.bestFighter) ? record.bestFighter : roster[0]?.catalogId ?? "");
  const left = attemptsLeft(record);
  const setup = fighterId ? raidSetup(week, fighterId) : null;
  const boss = raidBossFor(week);
  const { attempt, report, start, call, close, takeOver } = useRaidAttempt(week, setup, () => setRecord(readReview(week)));
  const art = fighterPortrait(boss.encounter.profile);
  return <section className="qr-panel qr-raid" aria-labelledby="qr-title">
    <header className="qr-header">
      <span className="eyebrow">Weekly raid · New raid Boss every Monday</span>
      <h1 id="review-title">{REVIEW.title}</h1>
    </header>
    <div className="qr-manager">
      <span className="eyebrow">Raid Boss · {week.replace("-W", ", week ")}</span>
      <h2 id="qr-title">{boss.title}</h2>
      <p className="qr-facts">{fighterShortName(boss.encounter.profile)} · {boss.encounter.hp} HP · {boss.encounter.phases.length} phases</p>
      <p className="qr-attempts">{left ? `${left} ${left === 1 ? "attempt" : "attempts"} left today` : "No attempts left today"}</p>
    </div>
    {art && <div className="qr-boss" aria-hidden="true"><img src={art} alt="" decoding="async" {...facingProps(art)} /></div>}
    <div className="qr-body">
      <div className="qr-actions">
        <label className="qr-fighter"><span>Your fighter leads</span>
          <select value={fighterId} onChange={(event) => setFighterId(event.target.value)}>{roster.map((card) => <option key={card.catalogId} value={card.catalogId}>{card.name}</option>)}</select>
        </label>
        {setup && <p className="qr-rules">On loan this week: {setup.team.slice(1).map(fighterShortName).join(" and ")}.</p>}
        <p className="qr-rules">Coach every {RAID.coaching.every} rounds and at each new phase · score = damage, plus mechanics handled</p>
        <button type="button" className="button primary" onClick={start} disabled={!left || !setup}>{left ? "Start the raid" : "Back tomorrow"} <span aria-hidden="true">→</span></button>
      </div>
      {report && <RaidReport report={report} boss={boss} />}
      <RaidScorecard week={week} record={record} />
      <RaidPhases boss={boss} />
      <details className="qr-details">
        <summary>Raid briefing</summary>
        <p className="qr-briefing">{boss.briefing}</p>
        <p>Your fighter leads a team of three. Your agent fights on its own, and you call the plan every {RAID.coaching.every} rounds and whenever a new phase begins, or take over and fight the rest yourself. Your score is the damage you deal before your team goes down; breaking parts and pushing deadlines back count as mechanics handled. Milestones pay once a week, on damage.</p>
      </details>
    </div>
    {attempt && <BoutReelDialog beats={attempt.beats} start={attempt.start} place={boss.title} cardName={cardName} onClose={close}
      fighters={[{ card: BY_ID.get(attempt.fighterId) as unknown as ArtCard, name: fighterShortName(attempt.fighterId), maxHp: attempt.maxHp[0] }, { card: { catalogId: boss.encounter.profile, name: cardName(boss.encounter.profile) }, name: fighterShortName(boss.encounter.profile), maxHp: attempt.maxHp[1] }]}
      stamp={reviewDone(attempt.review) ? `${reviewDamage(attempt.review)} dmg` : undefined}
      onTakeOver={(eventIndex) => takeOver(eventIndex)}
      between={<RaidCall review={attempt.review} boss={boss} beats={attempt.beats} names={[fighterShortName(attempt.fighterId), fighterShortName(boss.encounter.profile)]} onCall={call} onTakeOver={() => takeOver(null)} />} />}
  </section>;
}

/** This week's personal records: best damage, best mechanics handled, last week's damage, and the milestones. */
function RaidScorecard({ week, record }: { week: string; record: ReturnType<typeof readReview> }) {
  return <div className="qr-scorecard">
    <h3>Your records this week</h3>
    <dl className="qr-stats">
      <div><dt>Best damage</dt><dd>{record.best}{record.bestFighter ? <small> led by {fighterShortName(record.bestFighter)}</small> : null}</dd></div>
      <div><dt>Best mechanics handled</dt><dd>{record.bestHandled ?? 0}</dd></div>
      {record.lastWeek && <div><dt>Last week</dt><dd>{record.lastWeek.best}</dd></div>}
    </dl>
    <Milestones week={week} best={record.best} />
  </div>;
}

type RaidStart = ReturnType<typeof raidSetup>;
/** An attempt in progress: the coached raid and every beat played so far. */
type Attempt = { review: CoachedReview; fighterId: string; setup: RaidStart; beats: ReelBeat[]; start: [number, number]; maxHp: [number, number]; resultId: string };
type Mechanics = ReturnType<typeof raidMechanics>;
type Report = Filed & { damage: number; rounds: number; calls: string[]; mechanics: Mechanics; matchPayroll: Payroll | null };

/** One coached raid at a time: start it, play it stretch by stretch, file it when the reel ends, or hand it to the mat. */
function useRaidAttempt(week: string, setup: RaidStart | null, refresh: () => void) {
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const start = () => {
    if (!setup) return;
    const spent = spendAttempt(week);
    refresh();
    if (!spent) return;
    setReport(null);
    const dealt = raidSetup(week, setup.fighterId);
    const { fighters, rosters, bossProfiles, bossStages, bossRevision, bossEncounters, difficulty, event, seed, mode } = dealt;
    const coached = startReview({ mode, seed, fighters, rosters, table: TABLE(), difficulty, event, bossProfiles, bossStages, bossRevision, bossEncounters }, RAID.coaching);
    const game = coached.session.game as unknown as { players: { hp: number; maxHp: number; isBoss?: boolean }[] };
    const raidBoss = game.players.find((seat) => seat.isBoss) ?? game.players[1];
    setAttempt(play({ review: coached, fighterId: setup.fighterId, setup: dealt, beats: [], start: [game.players[0].hp, raidBoss.hp], maxHp: [game.players[0].maxHp, raidBoss.maxHp], resultId: `${week}:${Date.now()}` }));
  };
  const play = (current: Attempt): Attempt => {
    const from = current.review.shown;
    const stretch = playStretch(current.review);
    return { ...current, beats: [...current.beats, ...stretch.beats.map((beat) => ("at" in beat ? { ...beat, at: beat.at + from } : beat))] };
  };
  const call = (planId: string) => { if (!attempt) return; coach(attempt.review, planId); setAttempt(play(attempt)); };
  const unfiled = useRef<Attempt | null>(null);
  unfiled.current = attempt;
  useEffect(() => () => { const left = unfiled.current; if (left && reviewDone(left.review)) fileRaid(week, left); }, [week]);
  const close = () => {
    if (attempt && reviewDone(attempt.review)) { setReport(fileRaid(week, attempt)); refresh(); }
    setAttempt(null);
  };
  const takeOver = (eventIndex: number | null) => {
    if (!attempt) return;
    const saved = takeOverReview(attempt.review, eventIndex, week);
    unfiled.current = null;
    setAttempt(null);
    const { setup: dealt } = attempt;
    launch({ mode: "dojo-drama", fighterId: attempt.fighterId, opponentId: dealt.opponentId, team: dealt.team, seed: saved.setup.seed, table: saved.setup.table as TableOptions, difficulty: dealt.difficulty, event: { kind: "weekly", id: week }, bossProfiles: dealt.bossProfiles, bossStages: dealt.bossStages, bossRevision: dealt.bossRevision, restore: saved, auto: NEEDS_THE_PLAYER });
  };
  return { attempt, report, start, call, close, takeOver };
}

/** File a finished raid once: the week's damage and mechanics, its milestones, and the bout through the one reward door. */
const filedRaids = new Map<string, Report>();
function fileRaid(week: string, attempt: Attempt): Report {
  const known = filedRaids.get(attempt.resultId);
  if (known) return known;
  const { review } = attempt;
  const damage = reviewDamage(review);
  const mechanics = raidMechanics((review.session.game as unknown as { events: { type: string }[] }).events);
  const filed = fileResult(week, damage, attempt.fighterId, attempt.resultId, mechanics.handled);
  const receipt = matchReceipt(review.session, { auto: true });
  const matchPayroll = receipt ? careerStore.fileResult(receipt) : null;
  const report = { ...filed, damage, mechanics, rounds: (review.session.game as unknown as { round: number }).round, calls: [...review.calls], matchPayroll };
  filedRaids.set(attempt.resultId, report);
  return report;
}

/** The corner's call: where the raid stands, the standing plans plus this phase's own, and Take over. */
function RaidCall({ review, boss, beats, names, onCall, onTakeOver }: { review: CoachedReview; boss: RaidBoss; beats: ReelBeat[]; names: [string, string]; onCall: (planId: string) => void; onTakeOver: () => void }) {
  const currentRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { currentRef.current?.focus(); }, []);
  const last = beats.at(-1);
  const hp = last?.hp[0] ?? 0;
  const current = currentPlan(review);
  const index = Math.max(0, reviewPhase(review));
  const phase = boss.encounter.phases[index];
  const own = phasePlan(boss, index);
  const plans = own ? [own, ...PLANS] : PLANS;
  return <div className="qr-call" role="group" aria-labelledby="qr-call-title">
    <dl className="qr-call-score" aria-label="Where the raid stands"><div><dt>Round</dt><dd>{last?.round ?? 1}</dd></div><div><dt>{names[0]}</dt><dd>{hp} HP</dd></div><div><dt>{names[1]}</dt><dd>{last?.hp[1] ?? 0} HP</dd></div></dl>
    <p id="qr-call-title"><b>Your call, coach.</b> Phase {index + 1} of {boss.encounter.phases.length}: {phase.name}. {reviewDamage(review)} damage dealt, {hp} HP left. How should your agent fight from here?</p>
    <div className="qr-call-plans qr-call-plans--raid">{plans.map((plan) => <button key={plan.id} type="button" ref={plan.id === current ? currentRef : undefined} className={`qr-plan${plan.id === current ? " is-current" : ""}${plan === own ? " is-phase" : ""}`} onClick={() => onCall(plan.id)}>
      <b>{plan.name}{plan === own ? <small> · this phase</small> : null}{plan.id === current ? <small> · current plan</small> : null}</b><span>{plan.call}</span>
    </button>)}</div>
    <p className="qr-call-takeover"><button type="button" className="button ghost" onClick={onTakeOver}>Take over</button> <span>Fight the rest yourself on the mat. Your score then counts as played by hand, and the coaching stops.</span></p>
  </div>;
}

/** Under the panel after a raid: both scores, the phases reached, the calls and what it paid. */
function RaidReport({ report, boss }: { report: Report; boss: RaidBoss }) {
  const { mechanics } = report;
  return <section className="qr-verdict" aria-label="Raid report">
    <span className="eyebrow">Raid filed · {report.rounds} rounds · phase {mechanics.deepestPhase + 1} of {boss.encounter.phases.length} reached</span>
    {damageLine(report.damage, boss.title, report)}
    {handledLine(report)}
    <p className="qr-calls">Parts broken: {mechanics.partsBroken} · Deadlines pushed back: {mechanics.deadlinesPushedBack}</p>
    <p className="qr-calls">Your calls: {report.calls.map((id) => planById(id).name).join(" → ")}</p>
    {report.payroll?.eligible ? <PayrollReceipt payroll={report.payroll} startDelay={200} /> : null}
    {report.matchPayroll?.eligible ? <PayrollReceipt payroll={report.matchPayroll} startDelay={400} /> : null}
  </section>;
}
