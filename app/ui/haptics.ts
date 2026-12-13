// Haptic feedback, guarded (AGENTS.md: an enhancement only, never the only feedback). One door for every vibration:
// nothing when the browser has no vibration, when the player asked for reduced motion (the setting or the system), or
// when their impact intensity is "quiet"; a browser that refuses (no recent tap) is recorded, never thrown.
import { softFailure } from "../platform/soft-failure.ts";

/** Whether a vibration may play now. */
export function hapticsAllowed(): boolean {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return false;
  const root = typeof document !== "undefined" ? document.documentElement.dataset : {};
  if (root.effectIntensity === "quiet" || root.motion === "reduced") return false;
  // The system setting too (the same test as paperScrollBehavior's, app/ui/paper-toast-context.ts).
  return !(typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
}

/** Vibrate `pattern` when allowed; returns whether it was asked for. */
export function haptic(pattern: number | number[]): boolean {
  if (!hapticsAllowed()) return false;
  try { navigator.vibrate(pattern); return true; } catch (error) { softFailure("haptic", error); return false; }
}
