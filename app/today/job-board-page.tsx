// The Job Board (#jobs): today's contracts pinned to a board. Pick the fighter you take jobs as, read a contract and
// take it; the bout is a Quick Duel set up from the contract (app/today/job-board.ts). The verdict under its result lives in
// app/today/job-verdict.tsx.
import { useMemo, useState } from "react";
import cardsJson from "../data/cards.json";
import { artistUrl, facingProps, fighterIllustrationUrl } from "../cards/card-art";
import { careerStore, economy } from "../career/career";
import { readCollection } from "../collection/collection";
import { fighterShortName } from "../play/fighter-roster";
import { matchTable } from "../result/match-edition";
import { BOARD, boardDay, boardFor, completedOn, contractSetup, readJobs, tierOf, twistLines, type Contract } from "./job-board";
import { PUNCHES_PER_CARD, tallyJobs, TRUST_JOBS } from "./job-progress";
import { COSMETICS, requirementLabel } from "../collection/cosmetics";
import { OFFERS_AUTO, queueLaunch } from "../play/launch-queue";
import { awayFighters } from "./job-dispatch";
import { earlierDispatches } from "./job-dispatch-earlier";
import { DispatchPanel } from "./job-dispatch-panel";
import { jobCardName } from "./job-cards";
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
const TABLE = () => matchTable("contract", { tempo: true, locations: false, balancedMarket: true, houseRules: [] as string[] });
const LONG_DAY = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" });

function Portrait({ id, className }: { id: string; className: string }) {
  const url = portrait(id);
  return <span className={className} aria-hidden="true">{url && <img src={url} alt="" loading="lazy" decoding="async" {...facingProps(url)} />}</span>;
}

function ContractCard({ contract, day, fighterId, done, roster, away, onChange }: { contract: Contract; day: string; fighterId: string; done: boolean; roster: string[]; away: Map<string, string>; onChange: () => void }) {
  const tier = tierOf(contract);
  const twists = twistLines(contract, cardName);
  const againstSelf = fighterId === contract.opponent;
  const take = () => {
    const setup = contractSetup(day, contract, fighterId);
    queueLaunch({ mode: "quick-duel", fighterId: setup.fighterId, opponentId: setup.opponentId, seed: setup.seed, table: TABLE(), difficulty: setup.difficulty, event: setup.event, position: setup.position, auto: OFFERS_AUTO });
    navigate({ page: "playtest" });
  };
  const titleId = `${contract.id}-title`;
  return <article className={`job-card paper-stack is-${contract.tier}${done ? " is-done" : ""}`} aria-labelledby={titleId}>
    <i className="fastener tape-strip job-tape" aria-hidden="true" />
    <header className="job-head">
      <span className="job-tier">{tier.label}</span>
      {done && <span className="job-paid" role="img" aria-label="Completed today">Paid</span>}
    </header>
    <h2 id={titleId}>{contract.title}</h2>
    <div className="job-client"><Portrait id={contract.client} className="job-face" /><span><small>Posted by</small>{shortName(contract.client)}</span></div>
    <p className="job-brief">{contract.brief}</p>
    <div className="job-target"><Portrait id={contract.opponent} className="job-face job-face--target" /><span><small>The job</small>Beat {shortName(contract.opponent)}</span></div>
    <ul className="job-terms">
      <li>{tier.label} · {tier.difficulty} opponent</li>
      {twists.map((line) => <li key={line}>{line}</li>)}
      <li className="job-fee">Fee: {feeLabel(contract.tier)}{done ? " (paid today)" : ""}</li>
    </ul>
    <button type="button" className={`button ${done ? "ghost" : "primary"}`} onClick={take} disabled={!fighterId || againstSelf}>
      {againstSelf ? "You can't take a job against yourself" : done ? "Fight it again" : "Take the job"} {!againstSelf && <span aria-hidden="true">→</span>}
    </button>
    <DispatchPanel contract={contract} day={day} roster={roster} away={away} done={done} onChange={onChange} />
  </article>;
}

const PUNCH_PRIZE = (economy.packs.earnRules as { jobBoard?: { punchCard?: { "booster-ticket"?: number; merit?: number } } }).jobBoard?.punchCard;
const LEDGER_REWARDS = [...COSMETICS.title, ...COSMETICS.cardBack].filter((item) => item.contracts !== undefined).sort((a, b) => (a.contracts ?? 0) - (b.contracts ?? 0));

/** The punch card (every contract won punches one hole) and the contract ledger (different contracts completed). */
function JobRecords() {
  const tally = tallyJobs(readJobs());
  const prize = PUNCH_PRIZE?.["booster-ticket"] ? `${PUNCH_PRIZE["booster-ticket"]} booster packs` : PUNCH_PRIZE?.merit ? `${PUNCH_PRIZE.merit} Merit` : "a prize";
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

/** Crews sent on an earlier day: their contract is off today's board, so their report is read here. */
function EarlierCrews({ day, onChange }: { day: string; onChange: () => void }) {
  // Kept for the visit, so a report stays on screen after it is read.
  const [crews] = useState(() => earlierDispatches(day).flatMap((dispatch) => { const contract = (BOARD.contracts as Contract[]).find((entry) => entry.id === dispatch.contractId); return contract ? [{ dispatch, contract }] : []; }));
  if (!crews.length) return null;
  return <section className="jobs-earlier" aria-labelledby="jobs-earlier-title">
    <h2 id="jobs-earlier-title" className="eyebrow">Crews back from earlier jobs</h2>
    <ul>{crews.map(({ dispatch, contract }) => <li key={dispatch.id} className="paper-stack">
      <b>{contract.title}</b>
      <DispatchPanel contract={contract} day={dispatch.day} roster={[]} away={new Map()} done onChange={onChange} />
    </li>)}</ul>
  </section>;
}

export default function JobBoardPage() {
  const day = boardDay();
  const board = boardFor(day, currentWorldFlags());
  const done = completedOn(day);
  const owns = useMemo(() => readCollection("career", careerStore.get()).owns, []);
  const [, refresh] = useState(0);
  const away = awayFighters();
  const owned = CARDS.filter((card) => card.cardType === "Character" && owns(card.catalogId));
  const roster = owned.filter((card) => !away.has(card.catalogId));
  const [picked, setFighterId] = useState(() => roster[0]?.catalogId ?? "");
  const fighterId = roster.some((card) => card.catalogId === picked) ? picked : roster[0]?.catalogId ?? "";
  const finished = board.filter((contract) => done.has(contract.id)).length;
  return <main className="page-shell shell jobs-page" aria-labelledby="jobs-title">
    <header className="page-hero">
      <div>
        <span className="eyebrow">Posted {LONG_DAY.format(new Date())} · new contracts at midnight</span>
        <h1 id="jobs-title">{BOARD.title}</h1>
        <HeroIntro>Fighters around the Dojo need a hand. Each contract is a short story that ends in a fight. Win it and the client pays a fee, once per contract each day; the bout pays Merit as a match on top. Busy? Send a crew instead: they handle it on their own for half the fee. Everyone sees the same board today.</HeroIntro>
      </div>
      <div className="page-hero-tally"><b>{finished}</b><span>of {board.length} done today</span></div>
    </header>
    <label className="jobs-fighter"><span>Taking jobs as</span>
      <select value={fighterId} onChange={(event) => setFighterId(event.target.value)}>{roster.map((card) => <option key={card.catalogId} value={card.catalogId}>{card.name}</option>)}</select>
    </label>
    <EarlierCrews day={day} onChange={() => refresh((value) => value + 1)} />
    <ul className="jobs-board" aria-label="Today's contracts" data-pager-ignore="">{board.map((contract) => <li key={contract.id}>
      <ContractCard contract={contract} day={day} fighterId={fighterId} done={done.has(contract.id)} roster={owned.map((card) => card.catalogId)} away={away} onChange={() => refresh((value) => value + 1)} />
    </li>)}</ul>
    <details className="reference-disclosure jobs-record-drawer"><summary>Contract records</summary><JobRecords /></details>
  </main>;
}
