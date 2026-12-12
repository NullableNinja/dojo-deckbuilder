// Idea 2, Redo the Meeting (dev only): a real bout you lost, a scrubber over the start of each of your turns, and a
// genuine takeover. The takeover is the bout's own save (setup + decisions) cut at that turn with your seat made
// human, so the engine replays everything before it exactly and then waits for you.
import { useMemo, useState } from "react";
import { EngineSession, type EngineAction, type SavedSession } from "../engine-session.ts";
import { cardName, describe, setupFor, shortName } from "./engine-bouts.ts";
import { Versus } from "./parts.tsx";

const FIGHTERS: [string, string] = ["DDB-CHR-CORE-001", "DDB-CHR-CORE-019"];
const SEED = 13;

type Turn = { decision: number; round: number; phase: string; hp: [number, number]; hand: string[] };

/** The lost bout, and the moment each of your turns started (the first of your decisions in each round's Initiate). */
function lostBout() {
  const setup = setupFor({ seed: SEED, fighters: FIGHTERS });
  const played = new EngineSession(setup);
  played.runToEnd();
  const saved = played.save();
  const walk = new EngineSession(setup);
  const turns: Turn[] = [];
  saved.decisions.forEach((decision, index) => {
    walk.game.advanceAutomaticEvents();
    const { game } = walk;
    const seat = decision.kind === "action" ? decision.action.playerId : game.pendingChoice?.playerId;
    const last = turns.at(-1);
    if (seat === 0 && (!last || last.round !== game.round)) turns.push({ decision: index, round: game.round, phase: game.phase, hp: [game.players[0].hp, game.players[1].hp], hand: game.players[0].hand.map((card) => card.catalogId) });
    if (decision.kind === "action") walk.act(decision.action); else walk.choose(decision.optionId);
  });
  return { saved, turns, result: { winner: played.game.winner, rounds: played.game.round, hp: [played.game.players[0].hp, played.game.players[1].hp] as [number, number], maxHp: [played.game.players[0].maxHp, played.game.players[1].maxHp] as [number, number] } };
}

const VERB: Record<string, string> = { pass: "Pass / next phase", "play-card": "Play", "play-attack": "Attack with", "bad-habit-focus": "Burn for Focus", practice: "Practice", purchase: "Buy", hide: "Hide", promote: "Promote", "activate-equipment": "Use", "activate-combo": "Combo", "use-location": "Use the Location", "learn-combo": "Learn", "decline-combo": "Decline Combo", "answer-combo-offer": "Answer Combo offer" };
const actionLabel = (action: EngineAction) => [VERB[action.type] ?? action.type, action.cardId ? cardName(action.cardId) : "", action.zone ? `(${action.zone})` : ""].filter(Boolean).join(" ");

/** Let the bot play until it is your move or the bout is over (stepBots pauses after every visible beat). */
function settle(session: EngineSession) {
  for (let guard = 0; guard < 200 && !session.over && !session.personToAct(); guard += 1) {
    const before = session.game.events.length;
    session.stepBots(200);
    if (session.game.events.length === before && !session.personToAct()) break;
  }
}

function takeOver(saved: SavedSession, decision: number) {
  const session = EngineSession.restore({ ...saved, setup: { ...saved.setup, humanSeats: [0] }, decisions: saved.decisions.slice(0, decision) });
  if (session) settle(session);
  return session;
}

export default function RedoMeeting() {
  const { saved, turns, result } = useMemo(lostBout, []);
  const [at, setAt] = useState(Math.max(0, turns.length - 2));
  const [live, setLive] = useState<EngineSession | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [, bump] = useState(0);
  const turn = turns[at];

  const start = () => { setLive(takeOver(saved, turn.decision)); setLog([]); };
  const after = (session: EngineSession, before: number) => {
    settle(session);
    const names = session.game.players.map((seat) => seat.character.name.split(",")[0]);
    setLog((lines) => [...lines, ...session.game.events.slice(before).flatMap((event) => describe(event, names))].slice(-30));
    bump((n) => n + 1);
  };

  if (live) {
    const { game } = live;
    const pending = game.pendingChoice && game.pendingChoice.playerId === 0 ? game.pendingChoice : null;
    const legal = pending ? [] : live.legalFor(0);
    const before = game.events.length;
    return <>
      <section className="il-sheet il-sheet--clip" aria-labelledby="rm-live">
        <span className="il-tape" aria-hidden="true" />
        <h2 id="rm-live">Round {game.round} · your seat</h2>
        <Versus left={{ name: game.players[0].character.name, hp: game.players[0].hp, maxHp: game.players[0].maxHp }} right={{ name: game.players[1].character.name, hp: game.players[1].hp, maxHp: game.players[1].maxHp }} />
        <p className="il-small il-muted" style={{ marginTop: 8 }}>{game.phase} · Focus {game.players[0].focus} · Hand: {game.players[0].hand.map((card) => cardName(card.catalogId)).join(", ") || "empty"}</p>
        {game.winner !== null
          ? <p><span className={`il-stamp ${game.winner === 0 ? "il-stamp--brass" : "il-stamp--danger"}`}>{game.winner === 0 ? "Turned it around" : "Same result"}</span> <span className="il-small">The first time: {result.winner === 0 ? "a win" : "a loss"} in round {result.rounds}.</span></p>
          : <>{pending && <p className="il-small" style={{ margin: "8px 0 0" }}><b>The engine asks:</b> {pending.kind.replace(/^sp-/, "").replace(/-/g, " ").replace(/^program$/, "a card's choice")}{game.phase === "Honor" ? " (buy from the Market, or Done)" : ""}</p>}<div className="il-actions" role="group" aria-label={pending ? "Choose" : "Your legal moves"}>
            {pending ? pending.options.map((option) => <button key={option.id} type="button" className="il-btn" onClick={() => { live.choose(option.id); after(live, before); }}>{option.cardId ? cardName(option.cardId) : option.label}</button>)
              : legal.map((action) => <button key={JSON.stringify(action)} type="button" className={`il-btn${action.type === "pass" ? " il-btn--quiet" : ""}`} onClick={() => { live.act(action); after(live, before); }}>{actionLabel(action)}</button>)}
          </div></>}
        <div className="il-actions"><button type="button" className="il-btn il-btn--quiet" onClick={() => setLive(null)}>Back to the replay</button></div>
      </section>
      <section className="il-sheet" aria-labelledby="rm-log"><h3 id="rm-log">What happened</h3><ol className="il-log" aria-live="polite">{log.map((line, index) => <li key={index}>{line}</li>)}</ol></section>
    </>;
  }

  return <>
    <section className="il-sheet il-sheet--clip" aria-labelledby="rm-replay">
      <h2 id="rm-replay">Instant Replay: a loss</h2>
      <p className="il-small">{shortName(FIGHTERS[0])} lost to {shortName(FIGHTERS[1])} in round {result.rounds}, {result.hp[0]}–{result.hp[1]} HP. Pick the turn that went wrong.</p>
      <label className="il-small" htmlFor="rm-scrub" style={{ display: "block", fontWeight: 700 }}>Your turn in round {turn.round}</label>
      <input id="rm-scrub" type="range" min={0} max={turns.length - 1} value={at} onChange={(event) => setAt(Number(event.target.value))} style={{ width: "100%", minHeight: 44 }} aria-valuetext={`Round ${turn.round}`} />
      <Versus left={{ name: shortName(FIGHTERS[0]), hp: turn.hp[0], maxHp: result.maxHp[0] }} right={{ name: shortName(FIGHTERS[1]), hp: turn.hp[1], maxHp: result.maxHp[1] }} />
      <p className="il-small" style={{ marginTop: 8 }}><b>Your hand then:</b> {turn.hand.map(cardName).join(", ")}</p>
      <div className="il-actions"><button type="button" className="il-btn il-btn--primary il-btn--wide" onClick={start}>Take over from round {turn.round}</button></div>
      <p className="il-small il-muted">Same seed, same shuffle, same opponent. Only your choices change.</p>
    </section>
  </>;
}
