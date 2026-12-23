// Warms the mat from a page that opens it (the Daily Bout desk, the Job Board), so the tap on its Fight button does not
// wait for the play page and mat files, or for the first build of the game's rules data. Measured on the phone profile
// (docs/decisions/speed-battle.md B32, B33): desk to the face-off's Fight button.
import { useEffect } from "react";
import { mayPrefetch } from "../shell/prefetch-network";
import { softFailure } from "../platform/soft-failure.ts";

/** How long the page must go without a scroll before a warm-up step may start. */
const STILL_MS = 1_500;

/**
 * Runs `work` once the page has gone STILL_MS without a scroll and the browser then has an idle moment (Safari, which
 * has no idle callback, runs it at the end of the still spell). A scroll before it starts calls it off and waits for the
 * next still spell, so a long step never starts under a scrolling thumb. Returns how to call it off for good.
 */
function whenStill(work: () => void): () => void {
  let timer = 0;
  let idle: number | null = null;
  const cancelPending = () => {
    window.clearTimeout(timer);
    if (idle !== null) window.cancelIdleCallback(idle);
    idle = null;
  };
  const start = () => { stop(); work(); };
  const arm = () => {
    cancelPending();
    timer = window.setTimeout(() => {
      if (typeof window.requestIdleCallback === "function") idle = window.requestIdleCallback(start);
      else start();
    }, STILL_MS);
  };
  function stop() {
    cancelPending();
    window.removeEventListener("scroll", arm, true);
  }
  window.addEventListener("scroll", arm, { capture: true, passive: true });
  arm();
  return stop;
}

const fetchMatFiles = () => Promise.all([import("../play/play-setup"), import("./match-table.tsx"), import("./engine-session.ts")]);

let rulesStarted = false;

/**
 * The Second Printing rules data a new table plays with: about 1 s of 4x CPU in one piece (an engine build, not split
 * here), then kept for the page load so the mat finds it ready. Its own still spell, after the files.
 */
function warmRules() {
  if (rulesStarted || !mayPrefetch(navigator)) return;
  rulesStarted = true;
  void import("./engine-session.ts").then(({ EngineSession }) => { EngineSession.secondPrintingData(); }).catch((error: unknown) => softFailure("warm-mat-rules", error));
}

/** Spread on the page's Fight button: a touch, focus or hover before the still spell came builds the rules data then. */
export const WARM_ON_INTENT = { onPointerDown: warmRules, onFocus: warmRules, onMouseEnter: warmRules } as const;

/**
 * While the page is still, fetch the play page's and the mat's files (the same imports the route and the play page
 * make, so the browser keeps one copy of each), then, in the next still spell, build the rules data. Not on a slow or
 * metered link, nor offline (a fetch that failed then would leave a failed module behind for the real tap). A failed
 * fetch costs only the warm-up: the tap loads them as it always did, with the usual load-failed notice if they still
 * cannot come.
 */
export function useWarmMat(): void {
  useEffect(() => {
    if (!mayPrefetch(navigator)) return;
    let left = false;
    let cancelRules = () => {};
    const cancelFiles = whenStill(() => {
      void fetchMatFiles().then(() => { if (!left) cancelRules = whenStill(warmRules); }).catch((error: unknown) => softFailure("warm-mat", error));
    });
    return () => { left = true; cancelFiles(); cancelRules(); };
  }, []);
}
