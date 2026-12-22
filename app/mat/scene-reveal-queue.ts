// The mat's scene reveal queue (app/story/scene-reveal.tsx draws the reveal): the opening Location and every scene
// change take the stage once, as soon as nothing else holds the screen. Never while Auto holds the seat: the reveal is
// modal and pauses Auto, so it held an Auto bout at its round until "Got it" (owner bug, Dec 18: "Auto battle doesn't
// seem to be working for story mode"). Auto's scenes stay readable in the fight log ("Scene Change: …") and the mat's
// Current Location chip. Presentation only: no game state is touched.
import { useEffect, useRef, type Dispatch, type SetStateAction } from "react";

/** A scene waiting to take the stage (`showing` false) or on it. */
export type QueuedReveal<Card> = { key: number; card: Card; opening: boolean; leaving: string | null; round: number; showing: boolean };

type QueueInput<Card> = {
  /** The Location in play now, or null. */
  location: Card | null;
  round: number;
  /** Bumps with every move, so a new Location is looked at once. */
  tick: number;
  over: boolean;
  /** Auto holds the player's seat. */
  autoOn: boolean;
  /** Something of the mat's own holds the screen (the face-off, a care package, a shell overlay): the reveal waits. */
  held: boolean;
  /** Something else is open over the page right now (a dialog, a sheet): asked when the reveal would open. */
  screenBusy: () => boolean;
  /** How the scene changed from the last one seen (opening, and the name it leaves). */
  sceneChange: (previous: string | null) => { opening: boolean; leaving: string | null };
};

/** Queues each new Location's reveal and opens it when the screen is free; `state` is the mat's reveal state. */
export function useSceneRevealQueue<Card extends { catalogId: string }>(
  [reveal, setReveal]: [QueuedReveal<Card> | null, Dispatch<SetStateAction<QueuedReveal<Card> | null>>],
  { location, round, tick, over, autoOn, held, screenBusy, sceneChange }: QueueInput<Card>,
) {
  const seen = useRef<string | null>(null);

  useEffect(() => {
    if (!location || over || seen.current === location.catalogId) return;
    const previous = seen.current;
    seen.current = location.catalogId;
    if (autoOn) return;
    setReveal({ key: Date.now(), card: location, ...sceneChange(previous), round, showing: false });
  }, [tick, over]); // eslint-disable-line react-hooks/exhaustive-deps -- a new Location is looked at once per move

  // Auto took the seat while a reveal was queued (AUTO pressed right after the face-off) or on screen ("Let Auto play"
  // in the reveal itself): drop it. The scene stays in the fight log and the Current Location chip.
  useEffect(() => { if (autoOn && reveal) setReveal(null); }, [autoOn, reveal]); // eslint-disable-line react-hooks/exhaustive-deps

  // The reveal holds the shell once it opens. Keep it mounted while that hold is active.
  useEffect(() => {
    if (!reveal || reveal.showing || over || held || screenBusy()) return;
    setReveal({ ...reveal, showing: true });
  }, [reveal, over, held]); // eslint-disable-line react-hooks/exhaustive-deps
}
