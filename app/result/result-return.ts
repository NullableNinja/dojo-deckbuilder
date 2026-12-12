// The way back from the Instant Replay to the match result it was opened from (docs/design/result-page/plan.md M5).
// "Watch the replay" on a result that the bout reel cannot play opens the replay page, which unmounts the mat; the
// finished save is kept for the rest of the visit, so the replay page can offer "‹ Back to the result" and reopen the
// same result the way the Auto card's "See the result" does (no K.O. beat, nothing filed or paid twice).
import type { SavedSession } from "../mat/engine-session.ts";
import { visitStorage } from "../platform/save-store.ts";

import { saveKey } from "../platform/save-manifest.ts";
const KEY = saveKey("paper-fu-result-return-v1");
type Kept = { code: string; saved: SavedSession };

/** Keep the result's finished save for its replay code, just before the replay page opens. */
export function keepResultFor(code: string, saved: SavedSession) {
  try { visitStorage.setItem(KEY, JSON.stringify({ code, saved } satisfies Kept)); } catch { /* storage blocked: no way back, as before */ }
}

/** The finished save whose result opened this replay, or null (a replay opened from the archive or a shared link). */
export function resultFor(code: string | undefined): SavedSession | null {
  if (!code) return null;
  try {
    const kept = JSON.parse(visitStorage.getItem(KEY) ?? "null") as Kept | null;
    return kept && kept.code === code && kept.saved?.setup ? kept.saved : null;
  } catch { /* storage blocked or the record unreadable: use the fallback */ return null; }
}

/** The way back was taken (or is no longer wanted). */
export function forgetResult() {
  try { visitStorage.removeItem(KEY); } catch { /* blocked */ }
}
