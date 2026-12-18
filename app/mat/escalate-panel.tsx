// Escalate to HR on the mat (engine/table-rules/stakes.mjs): the stake on the table, whose memo it is, and the Escalate
// button when the rules allow it. The other side answers in the mat's own decision sheet (a pending "escalation"
// choice); a computer answers with seeded rollouts of the real engine, played in the one bout worker so the mat never
// stalls. Renders nothing at a table without raised stakes.
import { useEffect, useRef, useState } from "react";
import type { MatSlotProps } from "./mat-slots";
import type { SavedSession } from "./engine-session.ts";
import { primeEscalationOdds } from "../../engine/table-rules/stakes.mjs";
import { softFailure } from "../platform/soft-failure.ts";
import "./escalate-panel.css";

type Stakes = { stake: number; holder: number | null };
type StakesTable = { tableOptions?: { stakes?: { doubling?: boolean; limit?: number } }; stakes?: Stakes };

// The bout worker, started the first time a computer must answer an escalation (lazy: most matches never escalate).
let worker: Worker | null = null;
let nextId = 1;

/** The answering side's odds, measured in the bout worker from the saved match with `seat`'s escalation applied. */
function askOdds(saved: SavedSession, seat: number): Promise<number> {
  worker ??= new Worker(new URL("./bout.worker.ts", import.meta.url), { type: "module" });
  const id = nextId++;
  const running = worker;
  return new Promise((resolve, reject) => {
    const onMessage = (event: MessageEvent<{ id?: number; result?: number; error?: string }>) => {
      if (event.data?.id !== id) return;
      running.removeEventListener("message", onMessage);
      if (typeof event.data.result === "number") resolve(event.data.result); else reject(new Error(event.data.error ?? "No odds came back."));
    };
    running.addEventListener("message", onMessage);
    running.addEventListener("error", () => { if (worker === running) worker = null; reject(new Error("The bout worker stopped.")); }, { once: true });
    running.postMessage({ job: "escalation-odds", id, saved, seat });
  });
}

/** What the latest answer to an escalation was, in words for the seat the mat is drawn for. */
function answerWords(events: { type: string; player?: unknown; stake?: unknown }[], seat: number): string {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index];
    const mine = Number(event.player) === seat;
    if (event.type === "escalation-accepted") return mine ? `You signed. The stake is ×${event.stake}.` : `They signed. The stake is ×${event.stake}.`;
    if (event.type === "escalation-settled") return mine ? `You settled at ×${event.stake}.` : `They settled at ×${event.stake}. The bout is yours.`;
  }
  return "";
}

export default function EscalatePanel({ session, game, seat, layout, tick, act }: MatSlotProps) {
  const table = game as unknown as StakesTable;
  const [asking, setAsking] = useState(false);
  const live = useRef(true);
  useEffect(() => () => { live.current = false; }, []);
  const on = Boolean(table.tableOptions?.stakes?.doubling) && game.players.length === 2;
  if (!on) return null;
  const stakes: Stakes = table.stakes ?? { stake: 1, holder: null };
  const limit = table.tableOptions?.stakes?.limit ?? 4;
  const other = 1 - seat;
  const legal = !asking && game.winner === null && session.legalFor(seat).some((action) => action.type === "escalate");
  const memo = stakes.holder === null ? "No memo yet" : stakes.holder === seat ? "Your memo" : "Their memo";
  const hint = stakes.stake >= limit ? `The stake is at its ×${limit} limit.`
    : stakes.holder === other ? "Only they can escalate next."
    : stakes.holder === seat ? "Only you can escalate next, at the start of your turn."
    : "Either side can escalate at the start of their turn.";

  const escalate = async () => {
    if (!session.isHuman(other)) {
      // The computer reads the match off the main thread first; the engine then answers at once from the same odds.
      setAsking(true);
      try { primeEscalationOdds(game, await askOdds(session.save(), seat)); } catch (error) { softFailure("escalation-odds", error); }
      if (!live.current) return;
      setAsking(false);
    }
    act({ type: "escalate", playerId: seat });
  };

  return <section className={`escalate-panel escalate-panel--${layout}`} aria-label="Escalate to HR" data-tick={tick}>
    <div className="escalate-panel__stake">
      <span className="escalate-panel__eyebrow">On the table</span>
      <b role="img" aria-label={`Stake times ${stakes.stake}`}>×{stakes.stake}</b>
    </div>
    <span className={`escalate-panel__memo${stakes.holder === null ? "" : stakes.holder === seat ? " is-mine" : " is-theirs"}`}>{memo}</span>
    {legal || asking
      ? <button type="button" className="escalate-panel__button" onClick={escalate} disabled={asking} aria-busy={asking || undefined}>{asking ? "HR is reading the match…" : `Escalate to ×${stakes.stake * 2}`}</button>
      : <p className="escalate-panel__hint">{hint}</p>}
    <p className="escalate-panel__note" role="status" aria-live="polite">{answerWords(game.events, seat)}</p>
  </section>;
}
