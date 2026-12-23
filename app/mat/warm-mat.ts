// Warms the mat while a page that opens it (the Daily Bout desk, the Job Board) sits idle, so the tap on its Fight
// button does not wait for the play page and mat files and for the first build of the game's rules data. Measured on the
// phone profile (docs/decisions/speed-battle.md B32): Daily Bout desk to the face-off's Fight button.
import { useEffect } from "react";
import { softFailure } from "../platform/soft-failure.ts";

/** Runs `work` when the main thread is free (at most `timeoutMs` later); returns how to call it off. */
function whenIdle(work: () => void, timeoutMs: number): () => void {
  if (typeof window.requestIdleCallback === "function") {
    const handle = window.requestIdleCallback(work, { timeout: timeoutMs });
    return () => window.cancelIdleCallback(handle);
  }
  const handle = window.setTimeout(work, timeoutMs);
  return () => window.clearTimeout(handle);
}

/**
 * Once the page is idle: the play page's and the mat's files (the same imports the route and the play page make, so
 * the browser keeps one copy of each), then, in a later idle moment, the Second Printing rules data a new table plays
 * with. Each is built once per page load and kept, so the mat finds them ready. A failed fetch only costs the warm-up:
 * the tap loads them as it always did, and shows the usual load-failed notice if they still cannot come.
 */
export function useWarmMat(): void {
  useEffect(() => {
    let cancelled = false;
    let cancelRules = () => {};
    const cancelFiles = whenIdle(() => {
      void Promise.all([import("../play/play-setup"), import("./match-table.tsx"), import("./engine-session.ts")])
        .then(([, , { EngineSession }]) => { if (!cancelled) cancelRules = whenIdle(() => EngineSession.secondPrintingData(), 4_000); })
        .catch((error: unknown) => softFailure("warm-mat", error));
    }, 2_000);
    return () => { cancelled = true; cancelFiles(); cancelRules(); };
  }, []);
}
