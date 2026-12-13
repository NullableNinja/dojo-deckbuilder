// Haptic feedback, guarded (AGENTS.md: an enhancement only, never the only feedback). One door for every vibration:
// nothing when the browser has no vibration, when the player asked for reduced motion (the setting, or the system's as
// paperScrollBehavior reads it, app/ui/paper-toast-context.ts), or when their impact intensity is "quiet"; a browser that
// refuses (no recent tap) is recorded, never thrown. Returns whether a vibration was asked for.
import { softFailure } from "../platform/soft-failure.ts";

export function haptic(pattern: number | number[]): boolean {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return false;
  const root = typeof document !== "undefined" ? document.documentElement.dataset : {};
  if (root.effectIntensity === "quiet" || root.motion === "reduced" || (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)) return false;
  try { navigator.vibrate(pattern); return true; } catch (error) { softFailure("haptic", error); return false; }
}
