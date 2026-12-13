// Haptic feedback, guarded (AGENTS.md: an enhancement only, never the only feedback). One door for every vibration:
// nothing when the browser has no vibration, when the player asked for reduced motion (the setting or the system), or
// when their impact intensity is "quiet"; a browser that refuses (no recent tap) is recorded, never thrown.
import { prefersReducedMotion } from "./paper-toast-context.ts";
import { softFailure } from "../platform/soft-failure.ts";

/** Whether a vibration may play now. */
export function hapticsAllowed(): boolean {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return false;
  if (typeof document !== "undefined" && document.documentElement.dataset.effectIntensity === "quiet") return false;
  return !prefersReducedMotion();
}

/** Vibrate `pattern` when allowed; returns whether it was asked for. */
export function haptic(pattern: number | number[]): boolean {
  if (!hapticsAllowed()) return false;
  try { navigator.vibrate(pattern); return true; } catch (error) { softFailure("haptic", error); return false; }
}
