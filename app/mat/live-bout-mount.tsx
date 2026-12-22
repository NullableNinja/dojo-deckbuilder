// Where the live bout pop-up lives in the app shell (docs/auto-battle-reel-plan.md §3.1, §3.7). Mounted once, outside the
// keyed page stage, so it survives every route change. Light on purpose: it only reads the duel save and the waiting
// result (app/mat/auto-finished.ts, no engine) and loads the pop-up itself (app/mat/live-bout-dock.tsx, with the engine) when
// there is something to show: a bout moved in from the mat, a save the pop-up was playing before a reload, a save left
// to Auto to finish, or a result waiting. It is drawn in a host that stays above any open modal dialog
// (app/mat/live-bout-host.ts), so a sheet opened over a playing bout never shuts out Take over or Done.
import { lazy, Suspense, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { liveBoutHost } from "./live-bout-host.ts";
import { AUTO_FINISHED_EVENT, LIVE_BOUT_EVENT, readFinishedAway, reelSaveWaiting, unattendedSaveWaiting } from "./auto-finished.ts";

const LiveBoutDock = lazy(async () => (await import("./live-bout-loader")).loadLiveBoutDock());

/** Something for the pop-up to play or show. A save left unattended counts only off Play (Play's mat finishes it). */
const somethingToShow = (onPlay: boolean) => reelSaveWaiting() || Boolean(readFinishedAway()) || (!onPlay && unattendedSaveWaiting());

export function LiveBoutMount({ onPlay }: { onPlay: boolean }) {
  const [wanted, setWanted] = useState(() => somethingToShow(onPlay));
  useEffect(() => {
    if (wanted) return;
    const check = () => { if (somethingToShow(onPlay)) setWanted(true); };
    const moved = () => setWanted(true);
    check();
    window.addEventListener(LIVE_BOUT_EVENT, moved);
    window.addEventListener(AUTO_FINISHED_EVENT, check);
    document.addEventListener("visibilitychange", check);
    return () => { window.removeEventListener(LIVE_BOUT_EVENT, moved); window.removeEventListener(AUTO_FINISHED_EVENT, check); document.removeEventListener("visibilitychange", check); };
  }, [wanted, onPlay]);
  return wanted ? createPortal(<Suspense fallback={null}><LiveBoutDock onPlay={onPlay} /></Suspense>, liveBoutHost()) : null;
}
