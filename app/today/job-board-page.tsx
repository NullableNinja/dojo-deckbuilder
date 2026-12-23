// The Job Board (#jobs): today's three contracts, one per tier, and the in-tray's unfinished ones, as compact rows
// (title, client, tier, fee, Fight) that open for the brief and the terms. Pick a fighter and start the contract; the bout is a Quick Duel set up from the contract (app/today/job-board.ts). The verdict under its result lives in
// app/today/job-verdict.tsx; the fee and the bonus clause are filed with the bout (app/result/match-kind-filers.ts).
// Today's work, expiring postings and the recent filing history use separate views.
import { useEffect, useRef, useState } from "react";
import cardsJson from "../data/cards.json";
import { artistUrl, facingProps, fighterIllustrationUrl } from "../cards/card-art";
import { careerStore, forecastContractPay } from "../career/career";
import { levelMeritOf } from "../result/payroll-reveal";
import { winPayLine } from "../result/win-pay";
import { catalogCardName, fighterShortName, ownedFighters, pickerFighter } from "../play/fighter-roster";
import { FighterPickerChip } from "../ui/fighter-picker-chip";
import { matchTable } from "../result/match-edition";
import { BACKUP_LOSSES, BACKUP_TEAM_SIZE, BOARD, boardDay, contractById, dayBoard, IN_TRAY_DAYS, isEpilogue, readJobs, rerollFor, RETRY_FOCUS, shiftDay, tierOf } from "./job-board";
import { bonusClauseOf, contractSetup, twistLines } from "./job-bout";
import { BONUS_CLAUSE_BY_HAND_ONLY, BONUS_CLAUSE_PAY, feeLabel, FULL_BOARD_BONUS, grantWords, PUNCH_PRIZE } from "./job-pay";
import { jobsForClient, PUNCHES_PER_CARD, tallyJobs, TRUST_JOBS, type JobProgress } from "./job-progress";
import { COSMETICS, requirementLabel } from "../collection/cosmetics";
import { OFFERS_AUTO } from "../play/launch-queue";
import { activityIsSaved, openActivityBout } from "./event-handoff";
import { jobCardName } from "./job-cards";
import { isQuotaContract, QUOTA_JOB, QUOTA_LABEL } from "./quota-contract";
import { canReroll, postings, rerollToday, type Posting, openJobBoard, settleTeamBackup } from "./job-support";
import "./job-board.css";
import { navigate } from "../shell/routing";
import { saveKey } from "../platform/save-manifest";
import { visitStorage } from "../platform/save-store";
import { currentWorldFlags } from "../story/world-state.ts";
import { DetailModal } from "../ui/detail-modal";
import { PageTabs, type PageTab } from "../ui/page-tabs";
import { AutoPayLine } from "../career/auto-pay-line";
import { FileSheet } from "../ui/file-sheet";
import { PfScreen, usePfScreen } from "../ui/pf-screen";
import "./job-board-phone.css";
import { useWarmMat, WARM_ON_INTENT } from "../mat/warm-mat";
import { LaunchNote, LaunchStatus, useLaunchPress } from "../ui/launch-press";

type Card = { catalogId: string; name: string };
const CARDS = (cardsJson as unknown as { cards: Card[] }).cards;
const BY_ID = new Map(CARDS.map((card) => [card.catalogId, card]));
const portrait = (id: string) => { const card = BY_ID.get(id); return card ? fighterIllustrationUrl(card) ?? artistUrl(card) : undefined; };
export const shortName = fighterShortName;
const cardName = jobCardName;
// Contracts are dealt in the printing the edition policy names for them (content/edition-policy.json).
const TABLE = (houseRules: string[]) => matchTable("contract", { tempo: true, locations: false, balancedMarket: true, houseRules });
const LONG_DAY = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" });
const WEEKDAY = new Intl.DateTimeFormat(undefined, { weekday: "short" });
const JOB_FIGHTER = saveKey("job-board-fighter");
/** "Tue": the weekday a posted day ("2026-12-08") fell on, in the player's own calendar. */
const weekdayOf = (day: string) => { const [year, month, date] = day.split("-").map(Number); return WEEKDAY.format(new Date(year, month - 1, date)); };

function Portrait({ id, className }: { id: string; className: string }) {
  const url = portrait(id);
  return <span className={className} aria-hidden="true">{url && <img src={url} alt="" loading="lazy" decoding="async" {...facingProps(url)} />}</span>;
}

type RowProps = { posting: Posting; today: string; fighterId: string; chooseFighter: () => void; expanded?: boolean; onArrived?: () => void; reroll: (() => void) | null; sendTeam: (() => void) | null };

function FeeForecast({ posting }: { posting: Posting }) {
  const state = careerStore.get().state;
  if (!state || posting.done) return null;
  const { day, contract } = posting;
  const unattended = { turns: 1, autoTurns: 1, unwatchedTurns: 1 };
  const fees = [["By hand", null], ["Unwatched Auto", unattended]] as const;
  return <dl className="job-fee-forecast" aria-label="Contract fee on a win">{fees.map(([label, control]) => {
    const request = { day, contractId: contract.id, tier: contract.tier, control };
    const payroll = forecastContractPay(state, request);
    const extras = [payroll.tickets && `${payroll.tickets} ${payroll.tickets === 1 ? "Ticket" : "Tickets"}`, payroll.stubs && `${payroll.stubs} ${payroll.stubs === 1 ? "Stub" : "Stubs"}`].filter(Boolean).join(" + ");
    return <div key={label}><dt>{label}</dt><dd><b>{payroll.merit} Merit</b>{extras && ` + ${extras}`}<small>{levelMeritOf(payroll)} toward your level</small></dd></div>;
  })}</dl>;
}
const backupRoster = (roster: string[], posting: Posting) => roster.filter((id) => id !== posting.contract.opponent);

function TeamBackup({ posting, fighters, onConfirm, onClose }: { posting: Posting; fighters: string[]; onConfirm: (ids: string[]) => boolean; onClose: () => void }) {
  const [team, setTeam] = useState(() => Array<string>(BACKUP_TEAM_SIZE).fill(""));
  const [failed, setFailed] = useState(false);
  const ready = team.every(Boolean) && new Set(team).size === BACKUP_TEAM_SIZE;
  return <DetailModal eyebrow={posting.contract.title} title="Send a team" accent="gold" variant="sheet" onClose={onClose} closeLabel="Cancel team backup">
    <form className="job-team-form" onSubmit={(event) => {
      event.preventDefault();
      if (ready && !onConfirm(team)) setFailed(true);
    }}>
      <p>Pick {BACKUP_TEAM_SIZE} fighters for an immediate, guaranteed clear.</p>
      <p>Earn the contract fee and credit toward your punch card and a full board. Match Merit and any bonus clause are earned in bouts.</p>
      <div className="job-team-picks">
        {team.map((id, slot) => <label key={slot}>Fighter {slot + 1}
          <select value={id} onChange={(event) => {
            const picked = event.target.value;
            setTeam((previous) => previous.map((member, index) => index === slot ? picked : member));
          }}>
            <option value="">Choose a fighter</option>
            {fighters.map((fighter) => <option key={fighter} value={fighter} disabled={id !== fighter && team.includes(fighter)}>{catalogCardName(fighter) ?? fighter}</option>)}
          </select>
        </label>)}
      </div>
      {failed && <p className="job-team-error" role="alert">This job is no longer available for team backup. Close this form to see the current board.</p>}
      <div className="job-team-actions">
        <button type="button" className="button ghost" onClick={onClose}>Cancel</button>
        <button type="submit" className="button primary" disabled={!ready || failed}>Send team</button>
      </div>
    </form>
  </DetailModal>;
}

/** The bonus clause in the terms: what it asks and what it pays. */
function bonusTerm(posting: Posting) {
  const clause = bonusClauseOf(posting.contract);
  if (!clause) return null;
  // Only "when you fight it yourself" while the rule says so (byHandOnly): Auto meeting it is paid too (owner, Dec 17).
  const pay = Object.keys(BONUS_CLAUSE_PAY).length ? `: ${grantWords(BONUS_CLAUSE_PAY)} with the fee${BONUS_CLAUSE_BY_HAND_ONLY ? ", when you fight it yourself" : ""}` : "";
  return `Bonus clause: ${clause.label}${pay}`;
}

/** Each card names the opponent and fee, and opens the full terms without moving the fight action. */
function ContractRow({ posting, today, fighterId, chooseFighter, expanded, onArrived, reroll, sendTeam }: RowProps) {
  const { day, contract, done } = posting;
  const losses = done ? 0 : posting.losses ?? 0;
  const setup = contractSetup(day, contract, fighterId, losses);
  const event = { ...setup.event, from: "#today/jobs", context: { title: contract.title, badge: "Job Board", facts: [{ label: "Fee on a win", value: feeLabel(contract.tier) }] } };
  const resume = activityIsSaved(event);
  const action = resume ? "Resume" : done ? "Fight again" : losses ? "Retry" : "Fight";
  const tier = tierOf(contract);
  const twists = twistLines(contract, cardName);
  const againstSelf = fighterId === contract.opponent;
  const carried = day !== today;
  const endsToday = carried && !isEpilogue(contract) && !done && shiftDay(day, IN_TRAY_DAYS) === today;
  const take = () => openActivityBout({ mode: "quick-duel", fighterId: setup.fighterId, opponentId: setup.opponentId, seed: setup.seed, table: TABLE(setup.houseRules), difficulty: setup.difficulty, event, position: setup.position, auto: OFFERS_AUTO }, { fighterName: shortName(fighterId) });
  const needsFighter = !resume && (!fighterId || againstSelf);
  const launch = useLaunchPress(take);
  const titleId = titleIdOf(posting);
  const swapIn = reroll ? rerollFor(today, contract.id) : undefined;
  const [open, setOpen] = useState(Boolean(expanded));
  const winLine = winPayLine(setup, done ? null : { day, contractId: contract.id, tier: contract.tier });
  const bodyId = `${contract.id}-${day}-terms`;
  const bonus = bonusTerm(posting);
  // An upright phone opens the brief as the contract's own sheet, its Fight in the sheet's foot (APP-FEEL); wider
  // screens unfold it under the row, Fight beside the terms, as before.
  const asSheet = usePfScreen();
  // A contract's address opens its sheet once (the page then forgets it, so a tab switch never reopens it); closing
  // that sheet gives focus to this row's Read brief and brings the row into view, as nothing on the page opened it.
  const [fromAddress] = useState(() => Boolean(expanded) && asSheet);
  const readBrief = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (fromAddress) onArrived?.(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const start = <button type="button" className="button primary job-start" {...WARM_ON_INTENT} {...launch.buttonProps} onClick={needsFighter ? chooseFighter : launch.press}>{needsFighter ? "Choose another fighter" : action}</button>;
  const brief = <div className="job-row-body" id={bodyId}>
        <p className="job-client-line"><small>Posted by</small> {shortName(contract.client)}{carried ? ` on ${weekdayOf(day)}` : ""}</p>
        <p className="job-brief">{contract.brief}</p>
        <div className="job-target"><Portrait id={contract.opponent} className="job-face job-face--target" /><span><small>The job</small>Beat {shortName(contract.opponent)}</span></div>
        <div className="job-terms-row"><ul className="job-terms">
          <li>{tier.label} · {tier.difficulty} opponent</li>
          {isQuotaContract(contract) && <li>{QUOTA_LABEL}: {QUOTA_JOB}</li>}
          {twists.map((line) => <li key={line}>{line}</li>)}
          <li>{done ? "Fee already paid. This bout still earns match Merit." : `Contract fee on a win: ${feeLabel(contract.tier)}`}</li>
          {bonus && <li>{bonus}</li>}
          {carried && !isEpilogue(contract) && !done && <li>Expires after {weekdayOf(shiftDay(day, IN_TRAY_DAYS))}</li>}
          {isEpilogue(contract) && <li>A Story follow-up: it stays on the board until you finish it once</li>}
        </ul>
        {!asSheet && start}</div>
        <FeeForecast posting={posting} />
        {!posting.done && <AutoPayLine className="job-auto-pay" />}
      </div>;
  return <article className={`job-row is-${contract.tier}${done ? " is-done" : ""}${carried ? " is-carried" : ""}`} aria-labelledby={titleId}>
    <div className="job-row-main">
      <Portrait id={contract.client} className="job-face" />
      <div className="job-row-text">
        <h2 id={titleId} tabIndex={-1}>{contract.title}</h2>
        <p className="job-row-meta">
          <span className="job-vs">vs {shortName(contract.opponent)}</span>
          <span className="job-tier">{tier.label}</span>
          <span className="job-fee">{feeLabel(contract.tier)}</span>
          {isQuotaContract(contract) && <span className="job-posted">{QUOTA_LABEL}</span>}
          {isEpilogue(contract) && <span className="job-posted">Story follow-up</span>}
          {carried && <span className="job-posted">{endsToday ? "Ends tonight" : `Posted ${weekdayOf(day)}`}</span>}
          {done && <span className="job-paid">Paid</span>}
        </p>
        {winLine && <p className="job-win-pay">{winLine}</p>}
        {asSheet ? <button type="button" ref={readBrief} className="job-more" aria-haspopup="dialog" onClick={() => setOpen(true)}>Read brief<span className="sr-only">: {contract.title}</span></button>
          : <button type="button" className="job-more" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen(!open)}>
            {open ? "Hide brief" : "Read brief"}<span className="sr-only">: {contract.title}</span>
          </button>}
      </div>
      <div className={`job-row-actions${needsFighter ? " is-choosing" : ""}`}>
        <button type="button" className={`button job-take ${done || needsFighter ? "ghost" : "primary"}`} {...WARM_ON_INTENT} {...launch.buttonProps} onClick={needsFighter ? chooseFighter : launch.press}
          aria-label={needsFighter ? `Choose another fighter for ${contract.title}` : `${action}: ${contract.title}`}>
          {needsFighter ? "Choose another fighter" : action}<LaunchNote shown={launch.settingUp} />
        </button><LaunchStatus shown={launch.settingUp} />
        {reroll && swapIn && <button type="button" className="job-swap" onClick={reroll} aria-label={`Swap ${contract.title}`}>Swap</button>}
      </div>
    </div>
    {losses > 0 && <div className="job-retry-support">
      <div>
        <p><strong>Retry boost</strong> · +{RETRY_FOCUS} starting Focus and a fresh shuffle.</p>
        {losses < BACKUP_LOSSES && <p>Team backup is available after {BACKUP_LOSSES} losses.</p>}
        {losses >= BACKUP_LOSSES && <p>{sendTeam ? `A team of ${BACKUP_TEAM_SIZE} can guarantee a clear.` : `Team backup needs ${BACKUP_TEAM_SIZE} fighters from your roster besides the opponent.`}</p>}
      </div>
      {losses >= BACKUP_LOSSES && sendTeam && <button type="button" className="button ghost" onClick={sendTeam} aria-label={`Send a team for ${contract.title}`}>Send a team</button>}
    </div>}
    {open && !asSheet && brief}
    {asSheet && <FileSheet open={open} onClose={() => setOpen(false)} className="job-sheet" eyebrow={`${BOARD.title} · ${tier.label} · ${feeLabel(contract.tier)}`} title={contract.title} foot={start} returnFocus={fromAddress ? readBrief : undefined}>{brief}</FileSheet>}
  </article>;
}

/** The id of a row's title, the focus target when the row appears. */
const titleIdOf = ({ contract, day }: Posting) => `${contract.id}-${day}-title`;

type JobView = "today" | "expiring" | "filed";
const viewOf = (posting: Posting, today: string): JobView => posting.done ? "filed" : posting.day === today ? "today" : "expiring";

const LEDGER_REWARDS = [...COSMETICS.title, ...COSMETICS.cardBack].filter((item) => item.contracts !== undefined).sort((a, b) => (a.contracts ?? 0) - (b.contracts ?? 0));

/**
 * The punch card, always in view under the board's hero (design study W2-09): every contract won punches one of its ten
 * holes, and a full card pays the prize content/packs.json names. The holes are decorative; the line says the count.
 */
function PunchStrip({ progress }: { progress: JobProgress }) {
  const tally = tallyJobs(progress);
  return <div className="jobs-punch-strip" role="group" aria-label="Punch card">
    <span className="jobs-punch-strip__label">Punch card{tally.cardsFilled ? ` · ${tally.cardsFilled} filled` : ""}</span>
    <ol aria-hidden="true">{Array.from({ length: PUNCHES_PER_CARD }, (_, index) => <li key={index} className={index < tally.punches ? "is-punched" : ""} />)}</ol>
    <span className="jobs-punch-strip__count"><b>{tally.punches}/{PUNCHES_PER_CARD}</b> · full card: {grantWords(PUNCH_PRIZE, "a prize")}</span>
  </div>;
}

/** The contract ledger (different contracts completed) and client trust; the punch card is always in view (PunchStrip). */
function JobRecords({ progress }: { progress: JobProgress }) {
  const tally = tallyJobs(progress);
  const clients = [...new Set(progress.completions.map(({ client }) => client).filter(Boolean))]
    .map((id) => ({ id, jobs: jobsForClient(progress, id) }))
    .sort((a, b) => b.jobs - a.jobs);
  const next = LEDGER_REWARDS.find((item) => (item.contracts ?? 0) > tally.ledger);
  return <section className="jobs-records" aria-label="Your Job Board record">
    <div className="jobs-ledger paper-stack">
      <span className="eyebrow">Contract ledger</span>
      <b>{tally.ledger} <small>of {BOARD.contracts.length} contracts filed</small></b>
      <small>{next ? `Next: ${next.name} (${requirementLabel(next).replace(/^C/, "c")}).` : "Every contract is on file. The Fixer, at your service."}</small>
      <small>Complete {TRUST_JOBS} jobs for a client to open their confidential file.</small>
      {clients.length > 0 && <ul className="job-client-progress" aria-label="Client trust">{clients.map(({ id, jobs }) => <li key={id}>
        <span>{shortName(id)} · {Math.min(jobs, TRUST_JOBS)} of {TRUST_JOBS} jobs</span>
        {jobs >= TRUST_JOBS && <button type="button" className="button ghost" aria-label={`Read ${shortName(id)}'s file`} onClick={() => navigate({ page: "personnel", fighterId: id })}>Read file</button>}
      </li>)}</ul>}
    </div>
  </section>;
}

export default function JobBoardPage({ focusPosting }: { focusPosting?: { day: string; contractId: string } } = {}) {
  useWarmMat();
  const today = boardDay();
  const [progress, setProgress] = useState(openJobBoard);
  const [backupPosting, setBackupPosting] = useState<Posting | null>(null);
  const [teamNotice, setTeamNotice] = useState("");
  const board = postings(today, progress, currentWorldFlags());
  const roster = ownedFighters();
  const knownFighter = progress.completions.at(-1)?.fighters?.[0];
  const fallback = knownFighter && roster.includes(knownFighter) ? knownFighter : roster[0] ?? "";
  const [picked, setFighterId] = useState(() => visitStorage.getItem(JOB_FIGHTER) ?? fallback);
  const fighterPicker = useRef<HTMLButtonElement>(null);
  // A row's "Choose another fighter" opens the same picker; closing it brings focus back to that row's button.
  const chooseFighter = () => fighterPicker.current?.click();
  const pickerRoster = roster.map((id) => pickerFighter({ catalogId: id, name: catalogCardName(id) ?? id }));
  const fighterId = roster.includes(picked) ? picked : fallback;
  const daily = dayBoard(today, progress.rerolls);
  const completed = new Set(progress.completions.filter((entry) => entry.day === today).map((entry) => entry.contractId));
  const finished = daily.filter((contract) => completed.has(contract.id)).length;
  const rerollLeft = !(progress.rerolls ?? {})[today];
  const archived: Posting[] = [...progress.completions].reverse().flatMap(({ day, contractId }) => { const contract = contractById(contractId); return contract ? [{ day, contract, done: true }] : []; });
  const current = [...board.filter((posting) => !posting.done), ...archived];
  const target = focusPosting && current.find((posting) => posting.day === focusPosting.day && posting.contract.id === focusPosting.contractId);
  const targetId = target && titleIdOf(target);
  const [view, selectView] = useState<JobView>(() => target ? viewOf(target, today) : "today");
  // Upright phones: the board is one screen (APP-FEEL), and a contract's address opens its sheet once, on arrival.
  const screen = usePfScreen();
  const [arrival, setArrival] = useState(targetId);
  const [showAll, setShowAll] = useState(false);
  // A swap replaces the row it was pressed in: focus moves to the contract that took its place.
  const [focusTarget, setFocusTarget] = useState<{ id: string } | null>(null);
  const setFocusId = (id: string) => setFocusTarget({ id });
  useEffect(() => { if (targetId && !screen) document.getElementById(targetId)?.focus(); }, [targetId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (focusTarget) document.getElementById(focusTarget.id)?.focus(); }, [focusTarget]);
  const swap = (contractId: string) => {
    const replacement = rerollFor(today, contractId);
    if (!replacement || !window.confirm(`Use today's only swap to replace this job with ${replacement.title}?`)) return;
    const next = rerollToday(contractId, today);
    setProgress(next);
    if (next.rerolls?.[today] === contractId) setFocusId(titleIdOf({ contract: replacement, day: today, done: false }));
  };
  const sendTeam = (posting: Posting, fighters: string[]) => {
    const settled = settleTeamBackup(posting.day, posting.contract.id, fighters);
    setProgress(readJobs());
    if (!settled) return false;
    setBackupPosting(null);
    setTeamNotice(`${posting.contract.title} cleared by your team.${settled.payroll?.eligible ? " Contract fee paid." : ""}`);
    selectView("filed");
    setFocusId(titleIdOf(posting));
    return true;
  };
  const tabs: PageTab<JobView>[] = [{ id: "today", label: "Today" }, { id: "expiring", label: "Expiring" }, { id: "filed", label: "Filed" }];
  const rows = current.filter((posting) => viewOf(posting, today) === view);
  if (view === "expiring") rows.reverse();
  const shown = view === "filed" && !showAll ? rows.filter((posting, index) => index < 6 || titleIdOf(posting) === targetId) : rows;
  const earlier = view === "filed" ? rows.slice(6).find((posting) => titleIdOf(posting) !== targetId) : undefined;
  const toggleFilings = () => {
    if (!earlier) return;
    setShowAll(!showAll);
    setFocusId(showAll ? "jobs-fold-filings" : titleIdOf(earlier));
  };
  const row = (posting: Posting) => <li key={`${posting.day}/${posting.contract.id}`}>
    <ContractRow posting={posting} today={today} fighterId={fighterId} chooseFighter={chooseFighter} expanded={titleIdOf(posting) === (screen ? arrival : targetId)} onArrived={() => setArrival(undefined)}
      reroll={canReroll(today, progress, posting.contract.id) && posting.day === today ? () => swap(posting.contract.id) : null}
      sendTeam={backupRoster(roster, posting).length >= BACKUP_TEAM_SIZE ? () => setBackupPosting(posting) : null} />
  </li>;
  // The full-board bonus as content/packs.json writes it (W2-09: the hero says what a full board pays); never hardcoded.
  const bonus = Object.keys(FULL_BOARD_BONUS).length ? ` for ${grantWords(FULL_BOARD_BONUS)}` : "";
  const todayFollowUps = view === "today" ? shown.filter((posting) => isEpilogue(posting.contract)) : [];
  const primaryRows = view === "today" ? shown.filter((posting) => !isEpilogue(posting.contract)) : shown;
  // The board scrolls inside the screen; each contract's Fight is the action, in its row and in its sheet, so the
  // screen has no action row of its own.
  return <main className={`page-shell shell jobs-page${screen ? " is-screen" : ""}`} aria-labelledby="jobs-title">
    <PfScreen>
    <header className="page-hero">
      <div>
        <span className="eyebrow">Posted {LONG_DAY.format(new Date())} · new contracts at midnight</span>
        <h1 id="jobs-title">{BOARD.title}</h1>
        <p className="jobs-objective">Defeat the target to collect the contract fee.</p>
      </div>
      <div className="page-hero-tally"><b>{finished}</b><span>of {daily.length} daily jobs</span>{bonus && <small className="jobs-full-board">Full board: {grantWords(FULL_BOARD_BONUS)}</small>}</div>
      <PunchStrip progress={progress} />
    </header>
    <FighterPickerChip className="jobs-fighter" label="Taking jobs as" eyebrow={BOARD.title} fighters={pickerRoster} value={fighterId} chipRef={fighterPicker} onChange={(selected) => {
      setFighterId(selected);
      try { visitStorage.setItem(JOB_FIGHTER, selected); } catch { /* the picker still works when tab storage is blocked */ }
    }} />
    <p className="jobs-status" id="jobs-status" tabIndex={-1} aria-live="polite">{teamNotice && `${teamNotice} `}{finished === daily.length && daily.length ? "Full board today." : `Swap: ${rerollLeft ? "one left today" : "used today"}.`}</p>
    <PageTabs id="job-postings" label="Contract views" tabs={tabs} value={view} onChange={selectView}>
      {primaryRows.length === 0 && <p className="jobs-status">{view === "filed" ? "No contracts filed yet." : view === "expiring" ? "No earlier contracts due to expire." : "Today's contracts are filed."}</p>}
      {primaryRows.length > 0 && <ul className="jobs-board" aria-label="Contracts on the board">{primaryRows.map(row)}</ul>}
      {todayFollowUps.length > 0 && <section aria-labelledby="job-followups"><h2 id="job-followups">Story follow-ups</h2>
        <p className="jobs-status">These stay open until filed.</p>
        <ul className="jobs-board" aria-label="Story follow-up contracts">{todayFollowUps.map(row)}</ul>
      </section>}
      {earlier && <button type="button" id="jobs-fold-filings" className="jobs-fold" aria-expanded={showAll} onClick={toggleFilings}>{showAll ? "Show recent filings only" : `Show ${rows.length - shown.length} earlier filings`}</button>}
    </PageTabs>
    <details className="reference-disclosure jobs-record-drawer"><summary>How contracts work</summary>
      <dl className="job-board-guide">
        <div><dt>Deadlines</dt><dd>New jobs arrive at local midnight. Unfinished daily jobs stay {IN_TRAY_DAYS} more days. Swap one open daily job for another of its tier.</dd></div>
        <div><dt>Full board</dt><dd>Clear the day's three posted jobs{bonus}. Story follow-ups have their own fees.</dd></div>
        <div><dt>Bonus clauses</dt><dd>Meet the clause in a bout you fight yourself for {grantWords(BONUS_CLAUSE_PAY, "the client's thanks")}.</dd></div>
        <div><dt>Auto</dt><dd>Hand the bout to Auto on the mat.</dd></div>
        <div><dt>Retry and backup</dt><dd>Get extra Focus after a loss. After {BACKUP_LOSSES} losses on the same job, you can send a team.</dd></div>
      </dl>
    </details>
    <details className="reference-disclosure jobs-record-drawer"><summary>Contract ledger</summary><JobRecords progress={progress} /></details>
    {backupPosting && <TeamBackup posting={backupPosting} fighters={backupRoster(roster, backupPosting)}
      onConfirm={(fighters) => sendTeam(backupPosting, fighters)} onClose={() => setBackupPosting(null)} />}
    </PfScreen>
  </main>;
}
