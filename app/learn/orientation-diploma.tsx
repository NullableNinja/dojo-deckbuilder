// Orientation Day's graduation. The match itself is taught by the first-match spotlight tour (app/learn/tour); the engine
// plays a normal Quick Duel underneath. The result says the rest (app/result/result-view-model.ts): "You're oriented.", the
// ORIENTED stamp on the player's card, the Certificate of Orientation filed on the receipt, and one way on, The
// Fundamentals (owner, Dec 12: "Fundamentals after Orientation"). This only files that the day is done.
import { useEffect } from "react";
import { completeOrientation } from "./orientation-launch.ts";

/** Files Orientation Day as completed (once); the result shows the certificate. */
export function OrientationDiploma({ won }: { won: boolean }) {
  useEffect(() => completeOrientation(won), [won]);
  return null;
}
