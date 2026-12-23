// "Department payroll": the stamped slip on an engine table's result screen. It records the finished
// match in the career once (app/career/career-match.ts) and shows what it paid: Merit, tickets and stubs,
// any Clearance Level reached with its rewards, and the wallet afterwards.
import { haptic } from "../ui/haptics.ts";
import { useEffect, useMemo, useRef, useState } from "react";
import { LevelUpCeremony } from "./level-up-ceremony";
import { quarterWhere } from "./level-meter";
import { modeIsOpen, packsLockedAt } from "../play/mode-gate";
import { UnlockReveal, type Unlock } from "../shell/unlock-reveal";
import { careerStore, economy, walletOf, type CareerState, type Payroll, type PayrollLine } from "./career";
import { isTestBench, recordSessionResult } from "./career-match";
import { forgeReceiptSentence } from "../forge/forge-ledger";
import { recordForgeMatch, type ForgeMatchRecord } from "../forge/forge-ledger-record";
import "../forge/forge-stamps.css";
import { eventLabel } from "../result/match-events";
import type { EngineSession } from "../mat/engine-session";
import type { FiledMatch } from "../result/match-filing";
import { navigate } from "../shell/routing";
import { payrollSplitWords } from "../result/merit-split";
import { paidTimeOffLineWords, timesheetExemptWords, timesheetLineWords } from "./timesheet-words";
import { Term } from "../ui/term-lazy";
import { plural, rewardLabel, surpriseLabels, ticketActionLabel, titleCase } from "./career-labels";
import { cardMotionDisabled } from "../cards/card-motion";
import { REFUSALS } from "./payroll-refusals.ts";
export { refusalWords } from "./payroll-refusals.ts";
import { levelMeritOf, revealBeats, revealState, type RevealInput } from "../result/payroll-reveal";
import { clearanceSplitWords } from "./clearance-words";
import { playFoley } from "../ui/paper-foley";
import "./career-payroll.css";
import { FIGHTER_CARDS } from "../cards/card-index.ts";
import { SECOND_PRINTING_RUNTIME_CARDS } from "../cards/runtime-card-index.ts";
import { formatAmount } from "../ui/amount.ts";

// Labels for the earn rules' `when` vocabulary (content/packs.json earnRules.bonuses).
const BONUS_LABELS: Record<string, (times: number) => string> = {
  "first-win-local-day": () => "First win of the day",
  "every-third-consecutive-win": () => "Three wins in a row",
  "each-in-match-belt-promotion": (times) => `Belt promotions ×${times}`,
  "win-against-master-difficulty": () => "Beat a Master opponent",
};

// Effort bonuses are keyed by mode or by event kind (app/result/match-events.ts names the events).
const MODE_NAMES: Record<string, string> = { "tag-team": "Tag Team", "dojo-drama": "Boss Fight", "standard-clash": "Free-for-All" };
const effortName = (key: string) => MODE_NAMES[key] ?? eventLabel(key) ?? titleCase(key);

/** The payroll lines a Field Manual entry explains: their value ends in its ⓘ (A11Y-D24, a row ends in its chip). The
 *  Timesheet and Paid Time Off are parts of the Merit entry (NM-10 folded them there), so their ⓘ opens at that part. */
const LINE_TERMS: Record<string, string> = { timesheet: "merit/timesheet", "timesheet-exempt": "merit/timesheet", "paid-time-off": "merit/paid-time-off" };
const lineCell = (line: PayrollLine) => { const value = lineValue(line) || "—", term = LINE_TERMS[line.id]; return term ? <Term id={term}>{value}</Term> : value; };

function lineLabel(line: PayrollLine) {
  if (line.id === "win" || line.id === "loss") {
    const base = line.id === "win" ? "Match won" : "Match closed";
    return line.multiplier && line.multiplier.value !== 1 ? `${base} · ${titleCase(line.multiplier.key)} ×${line.multiplier.value}` : base;
  }
  if (line.id === "contract-fee") return `Job Board contract fee · ${titleCase(line.tier ?? "")}${line.dispatched ? " · dispatched" : ""}`;
  if (line.id === "punch-card") return `Job Board punch card #${line.times ?? 1} filled`;
  if (line.id === "weekly-milestone") return `Quarterly Review: ${line.times ?? 0} damage`;
  if (line.id === "timesheet") return timesheetLineWords(line);
  if (line.id === "timesheet-exempt") return timesheetExemptWords();
  if (line.id === "paid-time-off") return paidTimeOffLineWords(line);
  if (line.id === "hands-on") return "Hands-on bonus";
  if (line.id === "sparring-reports") return `Sparring reports ×${line.times ?? 0} · ${line.wins ?? 0} won`;
  // Slips filed before the Timesheet carried the old per-table cap: the same limit, so the same name.
  if (line.id === "daily-cap") return `Timesheet full · auto battle (${formatAmount(line.cap ?? 0)} Merit)`;
  if (line.id === "auto-share") return payrollSplitWords([line]) ?? "Auto played none of your turns";
  if (line.id === "story-replay") return storyReplayWords(line);
  if (line.id === "watched-time") return "Watched reel: level progress follows your time";
  if (line.id === "field-floors") return `Floors cleared ×${line.times ?? 1}`;
  if (line.id === "field-pass") return "Corporate Ladder climbed";
  if (line.id === "field-first-pass") return "First pass with this fighter";
  if (line.id === "stake") return stakeWords(line as PayrollLine & { stake?: number; forfeited?: number });
  if (line.id === "extra-opponents") return `Extra opponents ×${line.times ?? 1}`;
  // An effort bonus paid only for the turns played or watched (earnRules.autoPlay.unwatchedEffortShare) says so.
  if (line.id === "effort") return `Effort bonus · ${effortName(line.multiplier?.key ?? "")} ×${line.multiplier?.value ?? 1}${line.rate !== undefined && line.rate < 1 ? " · less for skipped Auto turns" : ""}`;
  const when = economy.packs.earnRules.bonuses.find((bonus) => bonus.id === line.id)?.when ?? "";
  return BONUS_LABELS[when]?.(line.times ?? 1) ?? titleCase(line.id);
}

/** A Story bout paid less because it was played before (earnRules.storyReplay): the fight, or its whole chapter. */
const storyReplayWords = ({ share = 1, slotPays }: PayrollLine) => `${slotPays !== undefined ? "Replayed fight" : "Replayed chapter"}: ${share <= 0 ? "no Merit" : share === 0.5 ? "half pay" : `${Math.round(share * 100)}% pay`}`;

/** Escalate to HR's line (engine/economy/payroll.mjs stakeLine): won at a raised stake, or lost there and the Merit forfeited. */
const stakeWords = ({ stake = 2, forfeited }: { stake?: number; forfeited?: number }) => (forfeited !== undefined ? `Escalated to HR · lost at ×${stake}, ${formatAmount(forfeited)} Merit forfeited` : `Escalated to HR · won at ×${stake}`);

function lineValue(line: PayrollLine) {
  const merit = !line.merit ? "" : line.counted !== undefined && line.counted < line.merit ? `+${formatAmount(line.merit)} Merit (${formatAmount(line.counted)} toward your level)` : `+${formatAmount(line.merit)} Merit`;
  return [merit, line.tickets ? `+${plural(line.tickets, "Booster Ticket")}` : "", line.stubs ? `+${plural(line.stubs, "Ticket Stub")}` : ""].filter(Boolean).join(" · ");
}

/** A number that counts toward its target (rAF); jumps straight there when motion is off. */
function useTally(target: number, still: boolean, ms = 600) {
  const [shown, setShown] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    if (still || from.current === target) { from.current = target; setShown(target); return; }
    const start = performance.now(), origin = from.current;
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      const value = Math.round(origin + (target - origin) * (1 - (1 - t) ** 3));
      from.current = value; setShown(value);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, still]); // eslint-disable-line react-hooks/exhaustive-deps
  return shown;
}

/** Walks the reveal beats on a timer; `skip` jumps to the end. With motion off it starts finished. */
function useReveal(beatMs: number[], still: boolean, startDelay: number) {
  const [done, setDone] = useState(still ? beatMs.length : 0);
  useEffect(() => {
    if (done >= beatMs.length) return;
    const timer = window.setTimeout(() => setDone(done + 1), done === 0 ? startDelay : beatMs[done - 1]);
    return () => window.clearTimeout(timer);
  }, [done, beatMs, startDelay]);
  return { done, finished: done >= beatMs.length, skip: () => setDone(beatMs.length) };
}

/** `startDelay`: milliseconds to wait before the slip starts filing, e.g. for a K.O. slam to finish first. */
/** A card's name for a stamp key: a card by its collection key ("SP:" + catalog ID), a fighter by its catalog ID. */
const STAMP_NAMES = new Map([...FIGHTER_CARDS.map((fighter) => [fighter.catalogId, fighter.name] as const), ...SECOND_PRINTING_RUNTIME_CARDS.map((card) => [`SP:${card.catalogId}`, card.name] as const)]);
const stampCardName = (key: string) => STAMP_NAMES.get(key) ?? key.replace(/^SP:/, "");

/**
 * The payroll of a finished engine match. `filed`: what the mat filed when the match ended (app/result/match-filing.ts), shown
 * as filed; a host that does not file at match end (the Clash table) leaves it out and the slip records the match once.
 */
/** `ceremony` false: a level-up stays a line on the slip and its ceremony waits until the player leaves the result
 * (app/collection/deferred-ceremony.ts), and its links to other pages are left out, so nothing on it leaves the match. */
export function PayrollSlip({ session, filed, motion, startDelay = 450, ceremony = true }: { session: EngineSession; filed?: Pick<FiledMatch, "payroll" | "forge"> | null; motion?: string; startDelay?: number; ceremony?: boolean }) {
  const [payroll] = useState<Payroll | null>(() => filed ? filed.payroll : recordSessionResult(session));
  // The Card Forge's test bench (forged cards dealt into a deck): say so, rather than the Open Dojo note.
  const testBench = isTestBench(session.setup.table);
  // The Forge Five in the Market: what each one did and who bought it, paid or not (recorded in the Forge's ledger once).
  const [forge] = useState<ForgeMatchRecord>(() => filed ? (filed.forge as ForgeMatchRecord | undefined) ?? { lines: [], awarded: [] } : recordForgeMatch(session));
  return <>
    <PayrollReceipt payroll={payroll && testBench && !payroll.eligible ? { ...payroll, reason: "forge" } : payroll} motion={motion} startDelay={startDelay} ceremony={ceremony} />
    <ForgeFiveReceipt record={forge} />
  </>;
}

/** The receipt's Forge Five line, and any pride stamp a forged card earned in this match. */
function ForgeFiveReceipt({ record }: { record: ForgeMatchRecord }) {
  if (!record.lines.length) return null;
  return <div className="payroll-forge-five">
    <p><b aria-hidden="true">★ </b>{forgeReceiptSentence(record.lines)}.</p>
    {record.awarded.map((award) => <p key={`${award.uid}-${award.stamp.id}`} className={`payroll-forge-stamp is-${award.stamp.ink}`}><span className="forge-pride-stamp" data-ink={award.stamp.ink}>{award.stamp.label}</span> {award.name}: {award.stamp.blurb}</p>)}
  </div>;
}

/** The slip for a payroll already filed elsewhere (a Corporate Ladder auto-battle or run commendation). */
export function PayrollReceipt({ payroll, motion, startDelay = 450, ceremony = true }: { payroll: Payroll | null; motion?: string; startDelay?: number; ceremony?: boolean }) {
  if (!payroll || payroll.reason === "unlock-everything") return null;
  if (!payroll.eligible) {
    const refusal = REFUSALS[payroll.reason ?? "no-career"] ?? REFUSALS["no-career"];
    return <section className="payroll-slip is-refused" aria-labelledby="payroll-title">
      <span className="payroll-stamp" aria-hidden="true">{refusal.stamp}</span>
      <span className="eyebrow">Department payroll</span>
      <h3 id="payroll-title">No payroll this time</h3>
      <p>{refusal.text()}</p>
    </section>;
  }
  return <FiledSlip payroll={payroll} motion={motion} startDelay={startDelay} ceremony={ceremony} />;
}

/** The career's level progress with `merit` counted toward it, held at its level floor as every meter holds it (economy.progressOf). */
const progressAt = (state: CareerState | null, merit: number) => economy.progressOf(state ? { ...state, merit } : null);

function FiledSlip({ payroll, motion, startDelay, ceremony }: { payroll: Payroll; motion?: string; startDelay: number; ceremony: boolean }) {
  const state = careerStore.get().state;
  const wallet = walletOf(state);
  const meritAfter = state?.merit ?? 0;
  const [still] = useState(() => cardMotionDisabled(motion));
  const input = useMemo<RevealInput>(() => {
    const meritBefore = meritAfter - levelMeritOf(payroll);
    return { payroll, meritAfter, before: progressAt(state, meritBefore), after: progressAt(state, meritAfter) };
  }, [payroll, meritAfter]); // eslint-disable-line react-hooks/exhaustive-deps
  const beats = useMemo(() => revealBeats(input), [input]);
  const beatMs = useMemo(() => beats.map((beat) => beat.ms), [beats]);
  const { done, finished, skip } = useReveal(beatMs, still, startDelay);
  const shown = revealState(input, beats, done);
  const levelled = payroll.levelAfter > payroll.levelBefore;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const merit = useTally(shown.totals.merit, still);
  const meterMerit = useTally(shown.merit, still, 900);
  useSlipFoley(beats, done, still, levelled);

  // The level the meter shows, read as the other meters read it: Merit into this level of the level's span (app/career/level-meter.tsx).
  const meterLevel = progressAt(state, shown.meter.level === input.before.level ? meritAfter - levelMeritOf(payroll) : meritAfter);
  const meterNext = meterLevel.next === null ? null : meterLevel.next - meterLevel.floor;
  const meterInto = Math.max(0, meterMerit - meterLevel.floor);
  const headline = `+${formatAmount(payroll.merit)} Merit${payroll.tickets ? ` · +${plural(payroll.tickets, "Booster Ticket")}` : ""}${payroll.stubs ? ` · +${plural(payroll.stubs, "Ticket Stub")}` : ""}`;
  const skipNow = () => { skip(); headingRef.current?.focus(); };
  // New fighters and Bosses are unmasked on their own stage once the slip has filed.
  const unlocks = useMemo<Unlock[]>(() => [...payroll.unlocked.characters.map((catalogId) => ({ catalogId, kind: "fighter" as const })), ...payroll.unlocked.bosses.map((catalogId) => ({ catalogId, kind: "boss" as const }))], [payroll]);
  const [revealDone, setRevealDone] = useState(false);
  const [ceremonyDone, setCeremonyDone] = useState(false);
  // Quarter milestones (25, 50, 75% of the way to a level) are listed on the slip; level-ups get their own ceremony.
  const quarters = payroll.levels.filter((entry) => entry.quarter);
  const levelUps = payroll.levels.filter((entry) => !entry.quarter);
  const levelRewards = levelUps.flatMap((entry) => entry.rewards);
  const marks = state && shown.meter.level === payroll.levelAfter ? economy.progressOf(state).quarters : [];
  const split = clearanceSplitWords(payroll);

  return <section className={`payroll-slip${still ? " is-still" : ""}${levelled ? " has-level-up" : ""}${finished ? " is-filed" : " is-filing"}${shown.levelUpShown && !finished ? " is-flash" : ""}`} aria-labelledby="payroll-title" onClick={finished ? undefined : skipNow}>
    <span className={`payroll-stamp${shown.stamped ? " is-stamped" : ""}`} aria-hidden="true">{payroll.unsaved ? "Not saved" : levelled ? "Promoted" : "Paid"}</span>
    <span className="eyebrow">Department payroll · Form PF-1</span>
    <h3 id="payroll-title" ref={headingRef} tabIndex={-1} aria-label={headline}><span aria-hidden="true">+{merit} Merit{shown.totals.tickets ? ` · +${plural(shown.totals.tickets, "Booster Ticket")}` : ""}{shown.totals.stubs ? ` · +${plural(shown.totals.stubs, "Ticket Stub")}` : ""}</span></h3>
    <dl className="payroll-lines">
      {payroll.lines.map((line, index) => <div key={line.id} className={index < shown.linesShown ? (index === shown.linesShown - 1 && !finished ? "is-landing" : "is-filed") : "is-pending"}><dt>{lineLabel(line)}</dt><dd>{lineCell(line)}</dd></div>)}
      {payroll.stubsExchanged > 0 && <div className={shown.exchangeShown ? (finished ? "is-filed" : "is-landing") : "is-pending"}><dt>Ticket Stubs exchanged</dt><dd>{plural(payroll.stubsExchanged * wallet.stubRate, "Ticket Stub")} → {plural(payroll.stubsExchanged, "Booster Ticket")}</dd></div>}
      {payroll.ticketsConverted > 0 && <div className={shown.collectionShown ? (finished ? "is-filed" : "is-landing") : "is-pending"}><dt>Collection complete</dt><dd>{plural(payroll.ticketsConverted, "Booster Ticket")} → +{payroll.meritFromTickets} Merit</dd></div>}
    </dl>
    {split && <ClearanceSplit split={split} merit={payroll.merit} finished={finished} />}{payroll.unsaved && <UnsavedNote />}
    {levelled && <SlipLevelUp level={payroll.levelAfter} levelUps={levelUps} state={shown.levelUpShown ? (finished ? " is-filed" : " is-burst") : " is-pending"} />}
    {quarters.length > 0 && <SlipMilestones quarters={quarters} />}
    {(payroll.stamps?.length ?? 0) > 0 && <SlipCardStamps stamps={payroll.stamps!} />}
    <SlipWallet payroll={payroll} wallet={wallet} shown={shown} finished={finished} meterMerit={meterInto} meterNext={meterNext} marks={marks} />
    {!finished && <button type="button" className="button ghost payroll-skip" onClick={(event) => { event.stopPropagation(); skipNow(); }}>Skip</button>}
    {ceremony && finished && levelled && !ceremonyDone && <LevelUpCeremony level={payroll.levelAfter} rewards={levelRewards} motion={motion} onDone={() => { setCeremonyDone(true); if (!unlocks.length) headingRef.current?.focus(); }} />}
    {ceremony && finished && (ceremonyDone || !levelled) && unlocks.length > 0 && !revealDone && <UnlockReveal unlocks={unlocks} level={payroll.levelAfter} motion={motion} onDone={() => { setRevealDone(true); headingRef.current?.focus(); }} />}
    {finished && ceremony && <SlipLinks state={state} tickets={wallet.tickets} />}
  </section>;
}

/** A payroll held in memory only (its save failed): said plainly on the slip, with the same retry as the shell's notice. */
function UnsavedNote() {
  const [saved, setSaved] = useState(false);
  if (saved) return <p className="payroll-unsaved is-saved" role="status">Saved. This payroll is in your career now.</p>;
  return <div className="payroll-unsaved" role="alert">
    <p><b>Not saved yet.</b> This browser refused the save (storage full or blocked), so a reload would lose this payroll.</p>
    <button type="button" className="button ghost" onClick={(event) => { event.stopPropagation(); setSaved(careerStore.retrySave()); }}>Retry save</button>
  </div>;
}

/** Paper Foley: each beat of the slip has its own office sound, and one short pulse as the stamp lands. */
function useSlipFoley(beats: ReturnType<typeof revealBeats>, done: number, still: boolean, levelled: boolean) {
  const stampBeat = beats.findIndex((beat) => beat.kind === "stamp");
  useEffect(() => {
    // Paper Foley: each beat of the slip has its own office sound (a stamp per line, a register for tickets).
    const beat = beats[done - 1];
    if (still || !beat) return;
    if (beat.kind === "line") playFoley(beat.tickets ? "register" : "stamp", 0.55);
    else if (beat.kind === "exchange" || beat.kind === "collection") playFoley("register");
    else if (beat.kind === "level-up") playFoley("fanfare");
    else if (beat.kind === "stamp") playFoley("stamp", 1.15);
  }, [done]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // One short pulse as the stamp lands; a bonus on top of the stamp, never the only signal.
    if (!still && stampBeat >= 0 && done === stampBeat + 1) haptic(levelled ? [14, 40, 14] : 10);
  }, [done]); // eslint-disable-line react-hooks/exhaustive-deps
}

type LevelEntry = Payroll["levels"][number];

function ClearanceSplit({ split, merit, finished }: { split: NonNullable<ReturnType<typeof clearanceSplitWords>>; merit: number; finished: boolean }) {
  return <div className={`payroll-clearance${split.meritOnly ? " has-merit-only" : ""}${finished ? " is-filed" : " is-pending"}`}>
    <b>{split.meritOnly ? <Term id="merit-only">{split.title}</Term> : split.title}</b>
    <span className="payroll-clearance-bar" aria-hidden="true"><i style={{ width: `${Math.round((split.counted / Math.max(1, merit)) * 100)}%` }} /></span>
    <small>{split.detail}</small>
  </div>;
}

function SlipLevelUp({ level, levelUps, state }: { level: number; levelUps: LevelEntry[]; state: string }) {
  return <div className={`payroll-level-up${state}`} role="status">
    <b>Clearance Level {level}</b>
    {/* The modes this opened stay unnamed here: the unlock reveal on Home shows them (app/mode-reveal.tsx). */}
    <ul>{levelUps.flatMap((entry) => surpriseLabels(entry.rewards).map((label, index) => <li key={`${entry.level}-${entry.bonus ?? 0}-${index}`} style={{ "--reward-index": index } as React.CSSProperties}>{label}</li>))}</ul>
  </div>;
}

function SlipMilestones({ quarters }: { quarters: LevelEntry[] }) {
  return <div className="payroll-milestones" role="status">
    <b>Milestones</b>
    <ul>{quarters.map((entry) => <li key={`${entry.level}-${entry.quarter}`}><span>{quarterWhere(entry.level, entry.quarter!)}</span><em>{entry.rewards.map(rewardLabel).join(", ")}</em></li>)}</ul>
  </div>;
}

function SlipCardStamps({ stamps }: { stamps: NonNullable<Payroll["stamps"]> }) {
  const filed = stamps.filter((entry) => entry.stamp === "filed").length;
  return <div className="payroll-stamps" role="status">
    <b>Card stamps</b>
    <ul>{stamps.filter((entry) => entry.stamp !== "filed").slice(0, 6).map((entry) => <li key={`${entry.key}-${entry.stamp}`} className={`is-${entry.stamp}`}><span>{stampCardName(entry.key)}</span><em>{economy.stampLadder.find((rung) => rung.id === entry.stamp)?.name}{entry.unlocks === "foil" ? " · foil filed" : ""}</em></li>)}</ul>
    {filed > 0 && <small>{filed} new {filed === 1 ? "card" : "cards"} filed by playing them.</small>}
  </div>;
}

/** Inside a match result nothing here leaves the match: the links wait for the slip shown elsewhere. */
function SlipLinks({ state, tickets }: { state: CareerState | null; tickets: number }) {
  return <div className="payroll-links">
    {tickets > 0 && packsLockedAt() === null && <button type="button" className="button ghost payroll-open" onClick={() => navigate({ page: "collection" })}>{ticketActionLabel(state, tickets)} at the Pack Counter <span aria-hidden="true">→</span></button>}
    {modeIsOpen("collection") && <button type="button" className="button ghost payroll-open" onClick={() => navigate({ page: "collection" })}>See your Collection <span aria-hidden="true">→</span></button>}
  </div>;
}

type SlipWalletProps = {
  payroll: Payroll; wallet: ReturnType<typeof walletOf>; shown: ReturnType<typeof revealState>; finished: boolean;
  meterMerit: number; meterNext: number | null; marks: { quarter: number; claimed: boolean }[];
};

/** The wallet under the slip: tickets, stub pips and the Clearance meter, each catching up beat by beat. */
function SlipWallet({ payroll, wallet, shown, finished, meterMerit, meterNext, marks }: SlipWalletProps) {
  // Stub pips: the stubs held before, the new ones tearing in, then an exchange turning a full set into a ticket.
  const rate = wallet.stubRate;
  const heldBefore = Math.max(0, Math.min(rate, wallet.stubs - payroll.stubs + payroll.stubsExchanged * rate));
  const held = shown.exchangeShown || finished ? wallet.stubs : Math.min(rate, heldBefore + shown.totals.stubs);
  const pendingLineTickets = payroll.lines.slice(shown.linesShown).reduce((sum, line) => sum + (line.tickets ?? 0), 0);
  const tickets = finished ? wallet.tickets : Math.max(0, wallet.tickets - pendingLineTickets - (shown.exchangeShown ? 0 : payroll.stubsExchanged));
  return <div className="payroll-wallet">
    <span className="payroll-holdings">
      <b key={tickets} className="payroll-tickets">{plural(tickets, "Booster Ticket")}</b>
      <span className="payroll-pips" role="img" aria-label={`${wallet.stubs} of ${rate} Ticket Stubs`}>{Array.from({ length: rate }, (_, pip) => <i key={pip} className={pip < held ? (pip >= heldBefore && !finished ? "is-new" : "is-held") : ""} />)}</span>
      <small aria-hidden="true">{held}/{rate} Ticket Stubs</small>
    </span>
    <span className="payroll-level">Clearance Level {shown.meter.level}{meterNext !== null && <> · {formatAmount(meterMerit)} / {formatAmount(meterNext)} Merit</>}</span>
    <span className="payroll-meter" aria-hidden="true"><i className={shown.meter.reset ? "is-reset" : ""} style={{ width: `${shown.meter.pct}%` }} />{marks.map((mark) => <span key={mark.quarter} className={`payroll-meter-mark${mark.claimed ? " is-paid" : ""}`} style={{ left: `${mark.quarter}%` }} />)}</span>
  </div>;
}
