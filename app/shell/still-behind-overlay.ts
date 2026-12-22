// The page holds still behind an overlay. The site frame's paper lines drift by animating background-position, which the
// compositor cannot run: every frame restyled and repainted the whole viewport, behind a reel or sheet that covers it
// (a 2x auto-battle reel at 4x CPU: about 35% of its paint). While an overlay holds the shell (app/shell/shell-busy.ts)
// the frame is marked covered and the drift pauses where it is, so nothing jumps when the overlay closes. The mark is set
// on the element directly, so opening a modal re-renders nothing.
import { useEffect } from "react";
import { shellOverlayHeld, subscribeShellBusy } from "./shell-busy.ts";

const COVERED = "site-frame--covered";

/** Marks `frame` covered whenever an overlay holds the shell; returns the unsubscribe. */
export function markCoveredFrame(frame: Element, overlayHeld: () => boolean = shellOverlayHeld, subscribe = subscribeShellBusy): () => void {
  const apply = () => frame.classList.toggle(COVERED, overlayHeld());
  apply();
  const unsubscribe = subscribe(apply);
  return () => { unsubscribe(); frame.classList.remove(COVERED); };
}

/** Rendered inside the site frame: keeps its frame marked while covered. Renders nothing. */
export function StillBehindOverlay() {
  useEffect(() => {
    const frame = document.querySelector(".site-frame");
    return frame ? markCoveredFrame(frame) : undefined;
  }, []);
  return null;
}
