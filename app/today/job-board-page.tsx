// The Job Board (#jobs): today's three contracts, one per tier, and the in-tray's unfinished ones, as compact rows
// (title, client, tier, fee, Take) that open for the brief and the terms. Pick the fighter you take jobs as and take
// one; the bout is a Quick Duel set up from the contract (app/today/job-board.ts). The verdict under its result lives in
// app/today/job-verdict.tsx; the fee and the bonus clause are filed with the bout (app/result/match-kind-filers.ts).
// Open contracts come first; past VISIBLE_ROWS, the older and finished ones fold behind one "Show N more" line, so a
// veteran's full in-tray still fits a phone.
import { useEffect, useMemo, useState } from "react";
import cardsJson from "../data/cards.json";
import { artistUrl, facingProps, fighterIllustrationUrl } from "../cards/card-art";
import { careerStore, economy } from "../career/career";
import { readCollection } from "../collection/collection";
import { fighterShortName } from "../play/fighter-roster";
import { matchTable } from "../result/match-edition";
import { BOARD, boardDay, bonusClauseOf, canReroll, contractSetup, IN_TRAY_DAYS, isEpilogue, postings, readJobs, rerollFor, rerollToday, tierOf, twistLines, type Posting } from "./job-board";
import { BONUS_CLAUSE_PAY, FULL_BOARD_BONUS, grantWords, PUNCH_PRIZE } from "./job-pay";
import { PUNCHES_PER_CARD, tallyJobs, TRUST_JOBS } from "./job-progress";
import { COSMETICS, requirementLabel } from "../collection/cosmetics";
import { OFFERS_AUTO, queueLaunch } from "../play/launch-queue";
import { jobCardName } from "./job-cards";
import { isQuotaContract, QUOTA_JOB, QUOTA_LABEL } from "./quota-contract";
import { settleRetiredDispatches } from "./job-settle";
import { navigate } from "../shell/routing";
import "./job-board.css";
import { HeroIntro } from "../home/hero-intro";
import { currentWorldFlags } from "../story/world-state.ts";

type Card = { catalogId: string; name: string; cardType: string };
const CARDS = (cardsJson as unknown as { cards: Card[] }).cards;
const BY_ID = new Map(CARDS.map((card) => [card.catalogId, card]));
const portrait = (id: string) => { const card = BY_ID.get(id); return card ? fighterIllustrationUrl(card) ?? artistUrl(card) : undefined; };
export const shortName = fighterShortName;
const cardName = jobCardName;
type Fee = { merit?: number; "booster-ticket"?: number; "ticket-stub"?: number };
const FEES = (economy.packs.earnRules as { jobBoard?: { fees: Record<string, Fee> } }).jobBoard?.fees ?? {};
function feeLabel(tier: string) {
  const fee = FEES[tier] ?? {};
  return [fee.merit ? `${fee.merit} Merit` : "", fee["booster-ticket"] ? "a Booster Ticket" : "", fee["ticket-stub"] ? "a Ticket Stub" : ""].filter(Boolean).join(" + ") || "No fee";
}
// Contracts are dealt in the printing the edition policy names for them (content/edition-policy.json).
const TABLE = (houseRules: string[]) => matchTable("contract", { tempo: true, locations: false, balancedMarket: true, houseRules });
const LONG_DAY = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" });
const WEEKDAY = new Intl.DateTimeFormat(undefined, { weekday: "short" });
/** "Tue": the weekday a posted day ("2026-12-08") fell on, in the player's own calendar. */
const weekdayOf = (day: string) => { const [year, month, date] = day.split("-").map(Number); return WEEKDAY.format(new Date(year, month - 1, date)); };

function Portrait({ id, className }: { id: string; className: string }) {
  const url = portrait(id);
  return <span className={className} aria-hidden="true">{url && <img src={url} alt="" loading="lazy" decoding="async" {...facingProps(url)} />}</span>;
}

type RowProps = { posting: Posting; today: string; fighterId: string; reroll: (() => void) | null };

/** The bonus clause in the terms: what it asks and what it pays. */
function bonusTerm(posting: Posting) {
  const clause = bonusClauseOf(posting.contract);
  if (!clause) return null;
  const pay = Object.keys(BONUS_CLAUSE_PAY).length ? `: ${grantWords(BONUS_CLAUSE_PAY)} with the fee, when you fight it yourself` : "";
  return `Bonus clause: ${clause.label}${pay}`;
}

/** One contract as a row: client, title, who you fight, tier, fee and Take; "Read brief" opens the rest, with Start bout
    beside the terms (UX-11). */
function ContractRow({ posting, today, fighterId, reroll }: RowProps) {
  const { day, contract, done } = posting;
  const tier = tierOf(contract);
  const twists = twistLines(contract, cardName);
  const againstSelf = fighterId === contract.opponent;
  const carried = day !== today;
  const take = () => {
    const setup = contractSetup(day, contract, fighterId);
    queueLaunch({ mode: "quick-duel", fighterId: setup.fighterId, opponentId: setup.opponentId, seed: setup.seed, table: TABLE(setup.houseRules), difficulty: setup.difficulty, event: setup.event, position: setup.position, auto: OFFERS_AUTO });
    navigate({ page: "playtest" });
  };
  const titleId = titleIdOf(posting);
  const swapIn = reroll ? rerollFor(today, contract.id) : undefined;
  const [open, setOpen] = useState(false);
  const bodyId = `${contract.id}-${day}-terms`;
  const bonus = bonusTerm(posting);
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
          {carried && <span className="job-posted">Posted {weekdayOf(day)}</span>}
          {done && <span className="job-paid">Paid</span>}
        </p>
        <button type="button" className="job-more" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen(!open)}>
          {open ? "Hide brief" : "Read brief"}<span className="sr-only">: {contract.title}</span>
        </button>
      </div>
      <button type="button" className={`button job-take ${done ? "ghost" : "primary"}`} onClick={take} disabled={!fighterId || againstSelf}
        aria-label={againstSelf ? `${contract.title}: you can't take a job against yourself` : `${done ? "Fight again" : "Take"}: ${contract.title}`}>
        {againstSelf ? "Not you" : done ? "Again" : "Take"}
      </button>
    </div>
    {open && <div className="job-row-body" id={bodyId}>
        <p className="job-client-line"><small>Posted by</small> {shortName(contract.client)}{carried ? ` on ${weekdayOf(day)}` : ""}</p>
        <p className="job-brief">{contract.brief}</p>
        <div className="job-target"><Portrait id={contract.opponent} className="job-face job-face--target" /><span><small>The job</small>Beat {shortName(contract.opponent)}</span></div>
        <div className="job-terms-row"><ul className="job-terms">
          <li>{tier.label} · {tier.difficulty} opponent</li>
          {isQuotaContract(contract) && <li>{QUOTA_LABEL}: {QUOTA_JOB}</li>}
          {twists.map((line) => <li key={line}>{line}</li>)}
          <li>Fee: {feeLabel(contract.tier)}{done ? " (paid)" : ""}</li>
          {bonus && <li>{bonus}</li>}
          {isEpilogue(contract) && <li>A Story follow-up: it stays on the board until you finish it once</li>}
        </ul>
        <button type="button" className="button primary job-start" onClick={take} disabled={!fighterId || againstSelf}>{againstSelf ? "Not against yourself" : "Start bout"}</button></div>
        {reroll && swapIn && <button type="button" className="button ghost job-reroll" onClick={reroll}>Swap for another {tier.label} job <small>(one swap a day)</small></button>}
      </div>}
  </article>;
}

/** Rows shown before the fold: a day's three. */
const VISIBLE_ROWS = 3;
/** Open contracts first (today's, then the in-tray's, newest first), finished ones last. */
const byUrgency = (board: Posting[]) => [...board.filter((posting) => !posting.done), ...board.filter((posting) => posting.done)];

/** The id of a row's title, the focus target when the row appears. */
const titleIdOf = ({ contract, day }: Posting) => `${contract.id}-${day}-title`;

/** What the fold hides, in words: "4 from earlier days, 2 finished". */
function describeFolded(folded: Posting[], today: string) {
  const count = (keep: (posting: Posting) => boolean) => folded.filter(keep).length;
  const finished = count((posting) => posting.done);
  const earlier = count((posting) => !posting.done && posting.day !== today);
  const open = folded.length - finished - earlier;
  return [open && `${open} open today`, earlier && `${earlier} from earlier days`, finished && `${finished} finished`].filter(Boolean).join(", ");
}

const LEDGER_REWARDS = [...COSMETICS.title, ...COSMETICS.cardBack].filter((item) => item.contracts !== undefined).sort((a, b) => (a.contracts ?? 0) - (b.contracts ?? 0));

/** The punch card (every contract won punches one hole) and the contract ledger (different contracts completed). */
function JobRecords() {
  const tally = tallyJobs(readJobs());
  const prize = grantWords(PUNCH_PRIZE, "a prize");
  const next = LEDGER_REWARDS.find((item) => (item.contracts ?? 0) > tally.ledger);
  return <section className="jobs-records" aria-label="Your Job Board record">
    <div className="jobs-punch paper-stack">
      <span className="eyebrow">Punch card{tally.cardsFilled ? ` · ${tally.cardsFilled} filled` : ""}</span>
      <ol aria-label={`${tally.punches} of ${PUNCHES_PER_CARD} punched`}>{Array.from({ length: PUNCHES_PER_CARD }, (_, index) => <li key={index} className={index < tally.punches ? "is-punched" : ""} aria-hidden="true" />)}</ol>
      <small>Every contract you win punches a hole. A full card pays {prize}.</small>
    </div>
    <div className="jobs-ledger paper-stack">
      <span className="eyebrow">Contract ledger</span>
      <b>{tally.ledger} <small>of {BOARD.contracts.length} contracts filed</small></b>
      <small>{next ? `Next: ${next.name} (${requirementLabel(next).replace(/^C/, "c")}).` : "Every contract is on file. The Fixer, at your service."} Clients you do {TRUST_JOBS} jobs for trust you with their confidential file.</small>
    </div>
  </section>;
}

export default function JobBoardPage() {
  // A save from before Dispatch was retired: its unpaid crews are settled once, before the board is read.
  useState(settleRetiredDispatches);
  const today = boardDay();
  const [progress, setProgress] = useState(readJobs);
  const board = postings(today, progress, currentWorldFlags());
  const owns = useMemo(() => readCollection("career", careerStore.get()).owns, []);
  const roster = CARDS.filter((card) => card.cardType === "Character" && owns(card.catalogId));
  const [picked, setFighterId] = useState(() => roster[0]?.catalogId ?? "");
  const fighterId = roster.some((card) => card.catalogId === picked) ? picked : roster[0]?.catalogId ?? "";
  const fresh = board.filter((posting) => posting.day === today);
  const finished = fresh.filter((posting) => posting.done).length;
  const rerollLeft = !(progress.rerolls ?? {})[today];
  // A swap replaces the row it was pressed in: focus moves to the contract that took its place.
  const [focusId, setFocusId] = useState("");
  useEffect(() => { if (focusId) document.getElementById(focusId)?.focus(); }, [focusId]);
  const swap = (contractId: string) => {
    const next = rerollToday(contractId, today);
    setProgress(next);
    setUnfolded(true);
    const swapIn = rerollFor(today, contractId);
    if (swapIn && next.rerolls?.[today] === contractId) setFocusId(titleIdOf({ contract: swapIn, day: today, done: false }));
  };
  const [unfolded, setUnfolded] = useState(false);
  const rows = byUrgency(board);
  const folded = unfolded || rows.length <= VISIBLE_ROWS + 1 ? [] : rows.slice(VISIBLE_ROWS);
  const shown = folded.length ? rows.slice(0, VISIBLE_ROWS) : rows;
  const row = (posting: Posting) => <li key={`${posting.day}/${posting.contract.id}`}>
    <ContractRow posting={posting} today={today} fighterId={fighterId}
      reroll={canReroll(today, progress, posting.contract.id) && posting.day === today ? () => swap(posting.contract.id) : null} />
  </li>;
  const bonus = Object.keys(FULL_BOARD_BONUS).length ? ` (${grantWords(FULL_BOARD_BONUS)})` : "";
  return <main className="page-shell shell jobs-page" aria-labelledby="jobs-title">
    <header className="page-hero">
      <div>
        <span className="eyebrow">Posted {LONG_DAY.format(new Date())} · new contracts at midnight</span>
        <h1 id="jobs-title">{BOARD.title}</h1>
        <HeroIntro>Three contracts a day, one per tier: Routine, Standard and Hazardous. Win one and the client pays its fee, once per contract; the bout pays Merit as a match on top. Clear all three of a day's for a full board{bonus}. Each contract has a bonus clause: meet it in a bout you fight yourself for {grantWords(BONUS_CLAUSE_PAY, "the client's thanks")}. An unfinished contract stays {IN_TRAY_DAYS} more days, and once a day you can swap an open one for another of its tier. Busy? Hand the bout to Auto on the mat. Everyone sees the same board today.</HeroIntro>
      </div>
      <div className="page-hero-tally"><b>{finished}</b><span>of {fresh.length} done today</span></div>
    </header>
    <label className="jobs-fighter"><span>Taking jobs as</span>
      <select value={fighterId} onChange={(event) => setFighterId(event.target.value)}>{roster.map((card) => <option key={card.catalogId} value={card.catalogId}>{card.name}</option>)}</select>
    </label>
    <p className="jobs-status" aria-live="polite">{finished === fresh.length && fresh.length ? `Full board today${bonus}.` : `Swap: ${rerollLeft ? "one left today" : "used today"}.`}</p>
    <ul className="jobs-board" aria-label="Contracts on the board">{shown.map(row)}</ul>
    {folded.length > 0 && <button type="button" className="jobs-fold" onClick={() => { setUnfolded(true); setFocusId(titleIdOf(folded[0])); }}>
      Show {folded.length} more <small>({describeFolded(folded, today)})</small>
    </button>}
    <details className="reference-disclosure jobs-record-drawer"><summary>Contract records</summary><JobRecords /></details>
  </main>;
}
