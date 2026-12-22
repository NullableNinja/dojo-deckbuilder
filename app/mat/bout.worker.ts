// The one bout worker (docs/auto-play.md §7, M6): every bout the app plays with nobody watching runs here, off the main
// thread, through `playOut` (app/mat/play-out.ts). Each request names its job; the job posts its own messages back:
// - "away": the sparring reports (app/career/away-sim.ts). Posts each report's facts as it finishes ("report", or
//   "skipped" on an engine fault), then "done". `saved` adds each report's save (Watch it back).
// - "forge-sparring": the Card Forge's sparring study (app/forge/forge-sparring.ts). Posts "progress", then "done" with
//   the report, or "failed".
// - "story-odds": a batch of Story bouts' odds, each from the fixed seed set (engine/story/odds.mjs), in the order asked;
//   a bout that throws gives `{ error }` in its place, so the others still come back.
//   "story-play": one bout played from its own seed for Quick-file (app/story/story-bout-play.ts). Each posts
//   `{ id, result }` or `{ id, error }`.
// - "escalation-odds": Escalate to HR (engine/table-rules/stakes.mjs). The saved match is restored, `seat` escalates, and
//   the other side's seeded rollouts are played. Posts `{ id, result: odds }` or `{ id, error }`.
// Callers start it with `new Worker(new URL("../mat/bout.worker.ts", import.meta.url), { type: "module" })` and
// terminate it to cancel.
import { playReport, type ReportSpec } from "../career/away-sim.ts";
import { runSparring, type SparringSpec } from "../forge/forge-sparring.ts";
import { boutOdds } from "../../engine/story/odds.mjs";
import { playSagaBout, quickFileSagaBout, type BoutToPlay } from "../story/story-bout-play.ts";
import { EngineSession, type SavedSession, type TableOptions } from "./engine-session.ts";
import { escalationOdds } from "../../engine/table-rules/stakes.mjs";

type BoutJob =
  | { job: "away"; specs: ReportSpec[]; saved?: boolean }
  | { job: "forge-sparring"; spec: SparringSpec; pairs: number }
  | { job: "story-odds"; id: number; setups: BoutToPlay[]; table: TableOptions }
  | { job: "story-play"; id: number; setup: BoutToPlay; table: TableOptions }
  | { job: "escalation-odds"; id: number; saved: SavedSession; seat: number };

const post = (message: unknown) => self.postMessage(message);
const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

function playAway({ specs, saved = false }: Extract<BoutJob, { job: "away" }>) {
  for (const spec of specs) {
    try {
      const report = playReport(spec);
      post({ type: "report", facts: report.facts, ...(saved ? { saved: report.saved } : {}) });
    } catch (error) {
      post({ type: "skipped", n: spec.n, message: messageOf(error) });
    }
  }
  post({ type: "done" });
}

function playForgeSparring({ spec, pairs }: Extract<BoutJob, { job: "forge-sparring" }>) {
  try {
    const report = runSparring(spec, pairs, (done, total) => post({ type: "progress", done, total }));
    post({ type: "done", report });
  } catch (error) {
    post({ type: "failed", message: messageOf(error) });
  }
}

function playStory(request: Extract<BoutJob, { job: "story-odds" | "story-play" }>) {
  const { id, table } = request;
  try {
    const result = request.job === "story-odds"
      ? request.setups.map((setup) => { try { return boutOdds(setup, (seeded: BoutToPlay) => playSagaBout(seeded, table)); } catch (error) { return { error: messageOf(error) }; } })
      : quickFileSagaBout(request.setup, table);
    post({ id, result });
  } catch (error) {
    post({ id, error: messageOf(error) });
  }
}

function playEscalation({ id, saved, seat }: Extract<BoutJob, { job: "escalation-odds" }>) {
  try {
    const session = EngineSession.restore(saved);
    if (!session || !session.act({ type: "escalate", playerId: seat })) throw new Error("The escalation could not be replayed.");
    post({ id, result: escalationOdds(session.game) });
  } catch (error) {
    post({ id, error: messageOf(error) });
  }
}

self.onmessage = (event: MessageEvent<BoutJob>) => {
  const request = event.data;
  if (request.job === "away") playAway(request);
  else if (request.job === "escalation-odds") playEscalation(request);
  else if (request.job === "forge-sparring") playForgeSparring(request);
  else playStory(request);
};
