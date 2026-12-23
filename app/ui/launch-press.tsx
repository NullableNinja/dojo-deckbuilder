// A launch tap's feedback (docs/decisions/speed-battle.md B33): the button that opens the mat (the Daily Bout desk's
// Fight, a Job Board posting's Take) shows pressed in the tap's own frame, and its launch runs after that paint. If
// the mat is not up LAUNCH_NOTE_MS later, a small paper note over the button says it is being set up, so the wait
// never reads as a frozen screen. The page leaving takes the note with it; the mat's own loading note follows.
import { useEffect, useState } from "react";
import { afterNextPaint } from "../mat/press-then-run";
import "./launch-press.css";

/** How long a pressed launch may go without a note: about a quick launch's own length, so a fast phone never sees it. */
const LAUNCH_NOTE_MS = 300;
/** A launch still on the page by now went nowhere (a failed load shows its own notice): the button is offered again. */
const LAUNCH_GIVE_UP_MS = 12_000;

export const SETTING_UP_WORDS = "Setting up the mat…";

type LaunchPhase = "ready" | "pressed" | "setting-up";

/**
 * A launch button's state. `launch` returns (or resolves to) false when it did not start (the player kept a saved
 * match), which offers the button again. One press is one launch: further taps while it is pressed do nothing.
 */
export function useLaunchPress(launch: () => boolean | void | Promise<boolean | void>) {
  const [phase, setPhase] = useState<LaunchPhase>("ready");
  useEffect(() => {
    if (phase === "ready") return;
    const next = phase === "pressed" ? { phase: "setting-up" as const, after: LAUNCH_NOTE_MS } : { phase: "ready" as const, after: LAUNCH_GIVE_UP_MS };
    const timer = window.setTimeout(() => setPhase(next.phase), next.after);
    return () => window.clearTimeout(timer);
  }, [phase]);
  const press = () => {
    if (phase !== "ready") return;
    setPhase("pressed");
    afterNextPaint(() => { void Promise.resolve(launch()).then((started) => { if (started === false) setPhase("ready"); }); });
  };
  const pressed = phase !== "ready";
  return { press, settingUp: phase === "setting-up", buttonProps: { "data-launching": pressed ? "" : undefined, "aria-busy": pressed || undefined } };
}

/** The paper note, drawn over its button (aria-hidden: the status line beside the button speaks it). */
export function LaunchNote({ shown }: { shown: boolean }) {
  return shown ? <span className="launch-note" aria-hidden="true">{SETTING_UP_WORDS}</span> : null;
}

/** The same words for a screen reader, beside the button: an empty status line until the note shows. */
export function LaunchStatus({ shown }: { shown: boolean }) {
  return <span className="sr-only" role="status">{shown ? SETTING_UP_WORDS : ""}</span>;
}
