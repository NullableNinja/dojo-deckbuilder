// The order of things after a knockout (docs/design/result-page/plan.md M1): one short K.O. beat, then one settled
// result. Nothing opens over the result by itself: the payroll, the Incident Report, the K.O. Comic and Sensei's Review
// are sheets the player opens, one at a time, and closing one returns to the result. Pure, so node tests read it.

export type ResultSheet = "pay" | "ir" | "comic" | "sensei" | "redo";
type ResultPhase = "playing" | "beat" | "result";
type ResultFlow = { phase: ResultPhase; sheet: ResultSheet | null };

type ResultEvent =
  | { type: "settled"; skipBeat: boolean }
  | { type: "beat-done" }
  | { type: "open"; sheet: ResultSheet }
  | { type: "close" }
  | { type: "reset" };

/** How long the K.O. beat holds before the result (owner, Dec 12: "Keep the 1.4s K.O."). */
export const KO_BEAT_MS = 1400;

export const initialFlow = (): ResultFlow => ({ phase: "playing", sheet: null });

/**
 * The K.O. beat is skipped under reduced motion, and when the player already saw how the bout ended: they arrived from
 * the Auto pop-up's or the finished card's "See the result".
 */
export const skipsBeat = ({ reducedMotion, arrivedFinished }: { reducedMotion: boolean; arrivedFinished: boolean }) => reducedMotion || arrivedFinished;

export function resultFlow(state: ResultFlow, event: ResultEvent): ResultFlow {
  switch (event.type) {
    case "settled": return state.phase === "playing" ? { phase: event.skipBeat ? "result" : "beat", sheet: null } : state;
    case "beat-done": return state.phase === "beat" ? { phase: "result", sheet: null } : state;
    // A sheet opens only over a settled result, and only one at a time.
    case "open": return state.phase === "result" ? { ...state, sheet: event.sheet } : state;
    case "close": return state.sheet ? { ...state, sheet: null } : state;
    case "reset": return initialFlow();
  }
}
