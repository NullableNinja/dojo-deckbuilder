// A special match's verdict (app/result/verdicts-by-kind.tsx: the Daily Bout's score, a Case File, the Quarterly Review,
// the Fundamentals exam, ...), loaded only for a special match, so an ordinary duel never downloads any of them
// (docs/perf/mat-first-frame-plan.md, step 1). A verdict can file what it shows (the Quarterly Review's week, an exam),
// so a special match does not start until the verdicts are here: useVerdictsGate holds the face-off's Fight, and the
// mat waits on its loading card when a bout opens without one. A load that fails shows the lazy-retry notice.
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { matchIdFor } from "../career/career";
import { softFailure } from "../platform/soft-failure";
import { lazyWithRetry } from "../shell/lazy-with-retry";
import type { EngineGame, SessionSetup } from "../mat/engine-session";
import type { FiledMatch } from "./match-filing";

type VerdictsModule = typeof import("./verdicts-by-kind");
let pending: Promise<VerdictsModule> | null = null;
let loaded: VerdictsModule | null = null;

/** Fetches the verdicts once (a failed fetch may be tried again). */
export function loadVerdicts(): Promise<VerdictsModule> {
  return pending ??= import("./verdicts-by-kind").then((module) => (loaded = module), (error) => { pending = null; throw error; });
}

/** Rendered in place of a held mat after a failed fetch: it tries once more, and shows the lazy-retry notice if that fails too. */
const VerdictsRetry = lazyWithRetry(() => loadVerdicts().then(() => ({ default: function Retried({ onReady }: { onReady: () => void }) { useEffect(onReady, [onReady]); return null; } })));

/**
 * Whether a match of event `kind` may start: at once for an ordinary match (no kind), once the verdicts are loaded for a
 * special one. `retry` is what to show instead of the mat after a failed fetch (null otherwise).
 */
function useVerdictsGate(kind: string | undefined) {
  const [state, setState] = useState<"loading" | "ready" | "failed">(() => !kind || loaded ? "ready" : "loading");
  useEffect(() => {
    if (state !== "loading") return;
    let live = true;
    loadVerdicts().then(() => { if (live) setState("ready"); }, (error) => { softFailure("verdicts-load", error); if (live) setState("failed"); });
    return () => { live = false; };
  }, [state]);
  const retry = state === "failed" ? <Suspense fallback={null}><VerdictsRetry onReady={() => setState("ready")} /></Suspense> : null;
  return { ready: state === "ready", retry };
}

/** Whether a special match's verdicts are here (always, for an ordinary match): the Face-off's Fight waits for it. */
export const useVerdictsReady = (kind: string | undefined) => useVerdictsGate(kind).ready;

/**
 * Holds a special match's mat until its verdicts are here when `holdsMat` (a bout that opens without the Face-off, such
 * as a resumed save); otherwise the mat opens at once and the Face-off holds Fight. After a failed fetch it shows the
 * lazy-retry notice instead of the mat.
 */
export function VerdictsGate({ kind, holdsMat, children }: { kind: string | undefined; holdsMat: boolean; children: () => ReactNode }) {
  const { ready, retry } = useVerdictsGate(kind);
  if (retry) return <main className="page-shell shell">{retry}</main>;
  if (!ready && holdsMat) return <p className="mat-loading paper-stack" role="status">Getting the table ready…</p>;
  return <>{children()}</>;
}

const LazyVerdict = lazyWithRetry(() => loadVerdicts().then((module) => ({ default: module.Verdict })));

/**
 * The verdict for a finished special match, or null for an ordinary one. `decisions` makes the result id unique.
 * `held` is true while something else is still on top of the result (the payroll pop-up): scenes wait for it.
 * `assisted`: Auto played some of the player's turns (the Daily Bout marks its score Assisted). `filed`: what the mat
 * filed when the match ended; a verdict files for itself only when it is absent.
 */
export function EventVerdict({ game, setup, human, decisions, held = false, assisted = false, filed = null }: { game: EngineGame; setup: SessionSetup; human: number; decisions: number; held?: boolean; assisted?: boolean; filed?: FiledMatch | null }) {
  const kind = setup.event?.kind;
  if (!kind) return null;
  const match = { game, setup, human, resultId: `${matchIdFor(setup)}:${decisions}`, id: setup.event?.id ?? "", held, assisted, filed };
  // Loaded before the bout began (useVerdictsGate), so the verdict renders, and files, in the same frame as the result.
  if (loaded) return <loaded.Verdict kind={kind} match={match} />;
  return <Suspense fallback={null}><LazyVerdict kind={kind} match={match} /></Suspense>;
}
