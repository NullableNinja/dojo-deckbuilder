// The history entries the shell's sheets (the Desk, the Field Agent ID card) hold while open, so the phone's Back
// gesture closes a sheet instead of changing the page behind it (mobile audit shell-1). Framework-free, so Node tests
// every step against a stand-in history; app/shell/use-back-closes.ts is the React hook over it.
import { OVERLAY_STATE_KEY } from "./routing.ts";
import { beginRelease } from "./history-settle.ts";

/** The overlays that hold a history entry right now. */
const openOverlays = new Set<string>();
/**
 * Steps back this module asked for (closing an overlay in place) that the browser has not delivered yet, and whether the
 * popstate being handled now is one of them. history.back() lands a moment later: an overlay opened in that moment (the
 * Desk again from "/", the ID card) must not take the late step for the player's Back and close at once. Registered
 * when the module loads, so it runs before every overlay's own listener.
 */
let ownBacks = 0;
let popIsOwn = false;
/** What to run when each own step back lands (a release's end, so a replace waiting on it goes ahead). */
const onOwnLanding: (() => void)[] = [];
// Guarded for Node tests whose stand-in window has no event target.
if (typeof window !== "undefined" && typeof window.addEventListener === "function") window.addEventListener("popstate", () => {
  popIsOwn = ownBacks > 0;
  if (!popIsOwn) return;
  ownBacks -= 1;
  onOwnLanding.shift()?.();
});
const stepBack = (landed: () => void = () => {}) => { ownBacks += 1; onOwnLanding.push(landed); window.history.back(); };
/** A step back that never lands (no entry to go back to) must not hold replaces forever. */
const RELEASE_GIVE_UP_MS = 400;
/** Each overlay's latest hold, so a close from an earlier hold (StrictMode's mount, cleanup, mount) changes nothing. */
const holds = new Map<string, number>();

/**
 * While an overlay is open it owns one history entry at the same address (marked with its `id`). Back pops that entry,
 * so the page stays put and `close` runs. The returned release is for any other way of closing (its X, Escape, a tap
 * outside): it steps back over the entry it pushed, so Back afterwards goes where it went before. Navigating from
 * inside the overlay takes over the marked entry (app/shell/routing.ts), so Back and Forward never land on a dead "close" step.
 */
export function holdOverlayEntry(id: string, close: () => void): () => void {
  const hold = (holds.get(id) ?? 0) + 1;
  holds.set(id, hold);
  const markOf = (): unknown => window.history.state?.[OVERLAY_STATE_KEY];
  const marked = () => markOf() === id;
  // An entry marked by an overlay that is no longer open (the Desk closing as the ID card opens, in one commit) is
  // taken over, never stacked on, so it cannot stay behind as a dead Back step.
  const mark = () => {
    if (marked()) return;
    const state = { ...(window.history.state ?? {}), [OVERLAY_STATE_KEY]: id };
    const other = markOf();
    if (typeof other === "string" && !openOverlays.has(other)) window.history.replaceState(state, "", window.location.href);
    else window.history.pushState(state, "", window.location.href);
  };
  mark();
  let poppedByBack = false;
  const onPop = () => {
    // Our own late step back from a close just before this open: mark a fresh entry for this overlay and stay open.
    if (popIsOwn) { mark(); return; }
    if (marked()) return;
    poppedByBack = true;
    close();
  };
  window.addEventListener("popstate", onPop);
  openOverlays.add(id);
  return () => {
    openOverlays.delete(id);
    window.removeEventListener("popstate", onPop);
    // Closed in place (not by Back, not by a navigation that pushed a new entry): drop the entry it pushed. A tick
    // later, and only if it has not been held again meanwhile.
    if (poppedByBack) return;
    const end = beginRelease();
    window.setTimeout(() => {
      if (holds.get(id) !== hold || !marked()) { end(); return; }
      stepBack(end);
      window.setTimeout(end, RELEASE_GIVE_UP_MS);
    }, 0);
  };
}

/** Back onto an entry an overlay still left behind (the tab reloaded with a sheet open) steps on past it. */
export function skipStaleOverlayEntries() {
  if (typeof window === "undefined") return () => {};
  const onPop = () => {
    if (popIsOwn) return;
    if (window.history.state?.[OVERLAY_STATE_KEY] && openOverlays.size === 0) stepBack();
  };
  window.addEventListener("popstate", onPop);
  return () => window.removeEventListener("popstate", onPop);
}
