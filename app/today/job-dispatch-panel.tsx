// The dispatch corner of a contract card (owner decision 162): pick a crew of one to three fighters and send them; the
// bout is played out by the computer at once (seeded) and its report opens when the crew is back. Logic lives in
// app/today/job-dispatch.ts; this file only plays the bout and shows it.
import { useEffect, useState } from "react";
import { difficultyPolicy } from "../../engine/bots/difficulty.mjs";
import { jobCardName } from "./job-cards";
import { PayrollReceipt } from "../career/career-payroll";
import { matchTable } from "../result/match-edition";
import { EngineSession, type BotPolicy } from "../mat/engine-session";
import { type Contract } from "./job-board";
import { awayMinutes, backIn, dispatchFor, fileDispatch, KIT_SIZE, markCollected, MAX_CREW, packName, planDispatch, synergyOf, teamFor, type Dispatch, type Tie } from "./job-dispatch";
import { PUNCHES_PER_CARD } from "./job-progress";
import { settleContract, type Settled } from "./job-settle";
import { loadDossier } from "../career/living-dojo-load";

const nameOf = (id: string) => jobCardName(id).split(",")[0];
const cardName = jobCardName;
const listNames = (ids: string[]) => ids.map(nameOf).join(", ");
// Dispatches are dealt in the printing the edition policy names for them (content/edition-policy.json).
const TABLE = () => matchTable("dispatch", { tempo: true, locations: false, balancedMarket: true, houseRules: [] as string[] });

/** The crew plays its best ("master"); the other side plays at the contract's difficulty. */
function seatPolicy(mine: BotPolicy, theirs: BotPolicy): BotPolicy {
  const seatOf = (game: { pendingChoice?: { playerId: number } | null; activePlayer: number }) => game.pendingChoice ? game.pendingChoice.playerId : game.activePlayer;
  return {
    chooseAction: (game, legal) => (seatOf(game as never) === 0 ? mine : theirs).chooseAction(game, legal),
    chooseChoice: (game, pending) => ((pending as { playerId: number }).playerId === 0 ? mine : theirs).chooseChoice(game, pending),
  };
}

/** The relationship ties among some fighters, from their Personnel dossiers. */
async function tiesAmong(ids: string[]): Promise<Tie[]> {
  const dossiers = await Promise.all(ids.map(loadDossier));
  return dossiers.flatMap((dossier) => dossier ? dossier.relationships.map((tie) => ({ a: dossier.id, b: tie.targetId, type: tie.type })) : []);
}

/** Plays a dispatch out on the engine with the computer on both sides and files it. */
async function sendCrew(day: string, contract: Contract, crew: string[]): Promise<Dispatch> {
  const ties = await tiesAmong(teamFor(contract, crew));
  const plan = planDispatch(day, contract, crew, ties);
  const policy = seatPolicy(difficultyPolicy("master") as BotPolicy, difficultyPolicy(plan.setup.difficulty) as BotPolicy);
  const session = new EngineSession({ ...plan.setup, humanSeats: [], rulesVersion: "job-dispatch", table: TABLE() }, policy);
  for (let guard = 0; guard < 3000 && session.game.winner === null; guard += 1) session.stepBots(200);
  const now = new Date();
  const dispatch: Dispatch = {
    id: plan.id, day, contractId: contract.id, crew, team: plan.team, opponents: plan.opponents, pack: plan.pack, kits: plan.kits, synergy: plan.synergy,
    startedAt: now.toISOString(), readyAt: new Date(now.getTime() + awayMinutes(contract) * 60_000).toISOString(),
    won: session.game.winner === 0, rounds: session.game.round, collected: false,
  };
  fileDispatch(dispatch);
  return dispatch;
}

function SynergyLine({ team }: { team: string[] }) {
  const [ties, setTies] = useState<Tie[] | null>(null);
  useEffect(() => { let live = true; setTies(null); tiesAmong(team).then((found) => { if (live) setTies(found); }); return () => { live = false; }; }, [team.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  if (team.length < 2) return null;
  if (!ties) return <p className="job-synergy">Checking the Personnel Files…</p>;
  const synergy = synergyOf(team, ties);
  if (!synergy.friends.length && !synergy.rivals.length) return <p className="job-synergy">No history between them. Strictly professional.</p>;
  return <p className="job-synergy">
    {synergy.friends.map((tie) => <span key={`${tie.a}${tie.b}`} className="is-friend">{nameOf(tie.a)} &amp; {nameOf(tie.b)} work well together (+1 Focus)</span>)}
    {synergy.rivals.map((tie) => <span key={`${tie.a}${tie.b}`} className="is-rival">{nameOf(tie.a)} &amp; {nameOf(tie.b)} bicker the whole way (−2 HP)</span>)}
  </p>;
}

function Report({ dispatch, settled }: { dispatch: Dispatch; settled: Settled | null }) {
  return <div className="job-report" role="status">
    <b>{dispatch.won ? "Job done." : "The crew came back empty-handed."}</b>
    <span>{listNames(dispatch.team)} vs {listNames(dispatch.opponents)} · {dispatch.rounds} rounds.</span>
    {dispatch.won && settled && <span>{settled.filledCard ? `Punch card #${settled.filledCard} is full!` : `Punch card: ${settled.punches} of ${PUNCHES_PER_CARD}.`}</span>}
    {settled?.payroll?.eligible ? <PayrollReceipt payroll={settled.payroll} startDelay={150} /> : null}
    {settled?.punch?.eligible ? <PayrollReceipt payroll={settled.punch} startDelay={300} /> : null}
  </div>;
}

function Kits({ dispatch }: { dispatch: Dispatch }) {
  return <details className="job-kits"><summary>Field kits from {packName(dispatch.pack)}</summary>
    <ul>{dispatch.crew.map((id) => <li key={id}><b>{nameOf(id)}</b> {dispatch.kits[id]?.map(cardName).join(" · ")}</li>)}</ul>
  </details>;
}

/** The dispatch corner: send a crew, watch the clock, open the report. */
export function DispatchPanel({ contract, day, roster, away, done, onChange }: { contract: Contract; day: string; roster: string[]; away: Map<string, string>; done: boolean; onChange: () => void }) {
  const [crew, setCrew] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [settled, setSettled] = useState<Settled | null>(null);
  const [, tick] = useState(0);
  const dispatch = dispatchFor(day, contract.id);
  const out = dispatch && Date.parse(dispatch.readyAt) > Date.now();
  useEffect(() => { if (!out) return; const timer = window.setInterval(() => tick((value) => value + 1), 15_000); return () => window.clearInterval(timer); }, [out]);

  if (dispatch && out) return <div className="job-dispatch is-out"><p><b>On the job:</b> {listNames(dispatch.crew)} · {backIn(dispatch.readyAt)}.</p><Kits dispatch={dispatch} /></div>;
  if (dispatch && !dispatch.collected) {
    const collect = () => { setSettled(dispatch.won ? settleContract(day, contract, dispatch.crew, true) : null); markCollected(dispatch.id); onChange(); };
    return <div className="job-dispatch is-back"><p><b>The crew is back.</b> {listNames(dispatch.crew)} would like to tell you all about it.</p><button type="button" className="button primary" onClick={collect}>Read the report <span aria-hidden="true">→</span></button></div>;
  }
  if (dispatch) return <div className="job-dispatch is-filed"><Report dispatch={dispatch} settled={settled} /><Kits dispatch={dispatch} /></div>;
  if (done) return null;

  const choices = roster.filter((id) => id !== contract.opponent && id !== contract.client && !away.has(id));
  const toggle = (id: string) => setCrew((current) => current.includes(id) ? current.filter((entry) => entry !== id) : current.length < MAX_CREW ? [...current, id] : current);
  const send = async () => { setBusy(true); await sendCrew(day, contract, crew); setBusy(false); setCrew([]); onChange(); };
  const team = teamFor(contract, crew);
  return <details className="job-dispatch">
    <summary>Send a crew instead <small>· {awayMinutes(contract)} min · half the fee</small></summary>
    <fieldset>
      <legend>Pick one to three fighters{crew.length === 2 ? `; ${nameOf(contract.client)} comes along as the third` : ""}</legend>
      <div className="job-crew">{choices.map((id) => <label key={id} className={crew.includes(id) ? "is-picked" : ""}><input type="checkbox" checked={crew.includes(id)} disabled={!crew.includes(id) && crew.length >= MAX_CREW} onChange={() => toggle(id)} /> {nameOf(id)}</label>)}</div>
    </fieldset>
    {crew.length > 0 && <SynergyLine team={team} />}
    <p className="job-dispatch-note">Each fighter tears open a loaner pack and takes {KIT_SIZE} of its cards along, for this job only. The crew is away for {awayMinutes(contract)} minutes and cannot fight meanwhile. One dispatch per contract a day.</p>
    <button type="button" className="button ghost" onClick={send} disabled={!crew.length || busy}>{busy ? "Briefing the crew…" : `Send ${crew.length ? listNames(crew) : "a crew"}`}</button>
  </details>;
}
