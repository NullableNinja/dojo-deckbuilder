// "Finish it" (docs/briefs/x-factor-case-study.md, proposal 7): when an auto reel on the Corporate Ladder reaches the
// first turn of yours with a knockout on the table (ladder-finish-chance.ts), it pauses on a brass prompt: "Knockout on
// the table. Finish it?" Finish it takes that turn over on the mat (the reel's own Take over, at that beat); Let it play
// plays the reel on. No countdown, two equal buttons, and a Standing Orders switch turns the prompts off. A knockout
// you land after Finish it is stamped "Closed it yourself" on the result. Flow and feel only: the bout files exactly as
// the same take-over would today (lead, as the owner's delegate, Dec 22). A local count measures how often it is used.
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { defineRecord } from "../platform/save-record.ts";
import { saveKey } from "../platform/save-manifest.ts";
import type { ReelBeat } from "../mat/bout-reel.ts";
import type { Reel } from "./ladder-bout.ts";
import { armFinish } from "./finish-it-armed.ts";
import { currentStop, type FieldRun } from "./ladder-run.ts";
import "./ladder-finish-it.css";

// ---------- The switch (a setting) and the measure (this device's own count) ----------

/**
 * The Standing Orders switches: written only when the player changes one, so a device that never does keeps no record.
 * `prompts`: offer the knockout at all. `letPlayUnanswered`: during Auto-continue, an offer nobody answers lets the
 * bout play after a countdown (lead, Dec 22: a phone left on Auto must not wait forever).
 */
type Switches = { prompts: boolean; letPlayUnanswered: boolean };
const switchRecord = defineRecord<Switches>({
  label: "Finish it setting", key: saveKey("paper-fu-ladder-finish-it-v1"), version: 1, empty: () => ({ prompts: true, letPlayUnanswered: true }),
  parse: (stored: any) => (stored && typeof stored === "object" ? { prompts: stored.prompts !== false, letPlayUnanswered: stored.letPlayUnanswered !== false } : null),
});
const writeSwitch = (change: Partial<Switches>) => { switchRecord.write({ ...switchRecord.read(), ...change }); listeners.forEach((listener) => listener()); };
/**
 * The local measure: chains run, chains with a Finish it, offers and takes. This device's bookkeeping, never sent or
 * saved out. `offeredFloor`: the run and floor the last floor-stop offer was made on (the once-a-floor rule).
 */
type Measure = { chains: number; chainsFinished: number; offered: number; taken: number; chain: string | null; chainCounted: boolean; offeredFloor: string | null };
const NO_MEASURE: Measure = { chains: 0, chainsFinished: 0, offered: 0, taken: 0, chain: null, chainCounted: false, offeredFloor: null };
const count = (value: unknown) => (Number.isFinite(value) && Number(value) >= 0 ? Math.floor(Number(value)) : 0);
const measureRecord = defineRecord<Measure>({
  label: "Finish it count", key: saveKey("paper-fu-ladder-finish-it-count-v1"), version: 1, empty: () => ({ ...NO_MEASURE }),
  parse: (stored: any) => (stored && typeof stored === "object" ? {
    chains: count(stored.chains), chainsFinished: count(stored.chainsFinished), offered: count(stored.offered), taken: count(stored.taken),
    chain: typeof stored.chain === "string" ? stored.chain : null, chainCounted: stored.chainCounted === true,
    offeredFloor: typeof stored.offeredFloor === "string" ? stored.offeredFloor : null,
  } : null),
});
const listeners = new Set<() => void>();
const measure = (change: (now: Measure) => Measure) => { measureRecord.write(change(measureRecord.read())); };

/** How long an unanswered offer waits during Auto-continue before it lets the bout play. */
export const LET_PLAY_SECONDS = 10;
/** Whether an unanswered offer during Auto-continue lets the bout play by itself (the Standing Orders switch; on until turned off). */
export const letPlayUnansweredOn = () => switchRecord.read().letPlayUnanswered;
/** Whether "Finish it" prompts are on (the Standing Orders switch; on until turned off). */
export const finishPromptsOn = () => switchRecord.read().prompts;
// ---------- How often: once a floor, and always at its big stops ----------

/** Stops where a knockout is always worth offering (the floor's elite and its boss); any other is offered once a floor. */
const ALWAYS_OFFERED = new Set(["elite", "boss"]);
const floorKey = (run: FieldRun) => `${run.id}:${currentStop(run)?.floor ?? -1}`;
const alwaysOffered = (run: FieldRun) => ALWAYS_OFFERED.has(currentStop(run)?.kind ?? "");

/**
 * Whether the bout at the run's stop should be searched for a Finish it: the prompts are on, the player is watching,
 * and this is a big stop or the floor has not had its offer yet (lead, Dec 22: rare enough to stay a moment).
 */
export const finishChanceDue = (run: FieldRun, watching: boolean) =>
  watching && finishPromptsOn() && (alwaysOffered(run) || measureRecord.read().offeredFloor !== floorKey(run));

/**
 * The lines each knockout search may try on this device. A touch device (a phone, mostly) tries 60, a quarter of the
 * engine's default: on 40 Floor 1 bouts it still finds every offer the full search does, and a search that finds
 * nothing (the slow case) runs before the reel, so it must stay short there. Undefined: the engine's default.
 */
export const finishSearchLimit = () => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches ? 60 : undefined;

/** A bout at the run's stop was dealt a Finish it: a floor stop's offer uses up the floor's one. */
export function noteFloorOffer(run: FieldRun, reel: Reel) {
  if (reel.finish && !alwaysOffered(run)) measure((now) => ({ ...now, offeredFloor: floorKey(run) }));
}

/** The local measure, for the docs and a later look: how many chains ran and how many had at least one Finish it. */
export const finishItMeasure = () => { const { chains, chainsFinished, offered, taken } = measureRecord.read(); return { chains, chainsFinished, offered, taken }; };
/** An auto-continue chain started (`id`: the run and stop it started at). */
export const noteChainStarted = (id: string) => measure((now) => ({ ...now, chains: now.chains + 1, chain: id, chainCounted: false }));
const noteOffered = () => measure((now) => ({ ...now, offered: now.offered + 1 }));
/** Finish it was pressed; `inChain`: during an auto-continue chain, counted once per chain. */
function noteTaken(inChain: boolean) {
  measure((now) => {
    const counts = inChain && now.chain !== null && !now.chainCounted;
    return { ...now, taken: now.taken + 1, ...(counts ? { chainsFinished: now.chainsFinished + 1, chainCounted: true } : {}) };
  });
}

/** The Standing Orders switch: one line, saved as soon as it changes. */
export function FinishPromptsOption() {
  const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
  const on = useSyncExternalStore(subscribe, finishPromptsOn, finishPromptsOn);
  const letPlay = useSyncExternalStore(subscribe, letPlayUnansweredOn, letPlayUnansweredOn);
  return <>
    <label className="orders-option">
      <input type="checkbox" checked={on} onChange={(event) => writeSwitch({ prompts: event.target.checked })} />
      <span><b>Offer the knockout</b><small>Pause the reel when your hand can finish the rival: Finish it yourself, or let it play.</small></span>
    </label>
    <label className="orders-option">
      <input type="checkbox" checked={letPlay} disabled={!on} onChange={(event) => writeSwitch({ letPlayUnanswered: event.target.checked })} />
      <span><b>Let it play if I don't answer</b><small>During Auto-continue, an offer counts down {LET_PLAY_SECONDS} seconds, then lets the bout play. Any tap on it stops the count.</small></span>
    </label>
  </>;
}

// ---------- The reel's pause ----------

/** The pause beat: where the reel stops to offer the knockout. */
function pauseBeat(reel: Reel, at: number): ReelBeat {
  const chance = reel.finish!;
  return { kind: "break", round: chance.round, hp: at > 0 ? reel.beats[at - 1].hp : reel.start, caption: "Knockout on the table.", skipLabel: "Skip to the knockout" };
}

/** The first beat after the turn's Yell opened: the reel pauses before it. -1 when the reel has none (nothing to pause). */
const pauseIndex = (reel: Reel) => reel.finish ? reel.beats.findIndex((beat) => "at" in beat && beat.at > reel.finish!.eventIndex) : -1;

/**
 * The reel a host shows, with the Finish it pause when it has one and the prompts are on: the beats up to the pause
 * (then, once Let it play, the rest), the prompt as the pause's `between`, and `onBeat` kept quiet on the pause (it is
 * not the reel's last beat). `finish(eventIndex)`: take that turn over (the host's Take over); `inChain`: for the measure.
 * `resumeAt`: the reel's own beat it reopens at after a reload (-1: the bell). A reel kept past the pause had been let
 * play, so it reopens played on, not on the old offer; `initialBeat` is that beat in the beats shown (the pause counts).
 */
export function useFinishPrompt(reel: Reel | null, { finish, onBeat, inChain, resumeAt = -1 }: { finish: (eventIndex: number) => void; onBeat?: (index: number) => void; inChain: boolean; resumeAt?: number }) {
  const [letPlayChosen, setLetPlay] = useState(false);
  const at = reel && finishPromptsOn() ? pauseIndex(reel) : -1;
  const resumedPast = at >= 0 && resumeAt >= at;
  const letPlay = letPlayChosen || resumedPast;
  useEffect(() => { setLetPlay(false); if (at >= 0 && !resumedPast) noteOffered(); }, [reel]); // eslint-disable-line react-hooks/exhaustive-deps -- one offer per reel
  if (!reel || at < 0) return { beats: reel?.beats ?? [], between: undefined as ReactNode, onBeat, initialBeat: resumeAt };
  const before = reel.beats.slice(0, at);
  const beats = [...before, pauseBeat(reel, at), ...(letPlay ? reel.beats.slice(at) : [])];
  const quietOnPause = onBeat ? (index: number) => { if (letPlay || index !== at) onBeat(letPlay && index > at ? index - 1 : index); } : undefined;
  const between = letPlay ? undefined : <FinishPrompt
    onFinish={() => { noteTaken(inChain); armFinish(reel.finish!.matchId); finish(reel.finish!.eventIndex); }}
    onLetItPlay={() => setLetPlay(true)} countdown={inChain && letPlayUnansweredOn() ? LET_PLAY_SECONDS : null} />;
  return { beats, between, onBeat: quietOnPause, initialBeat: resumedPast ? resumeAt + 1 : resumeAt };
}

/** Focus the player did not put on a control beside the reel: nowhere, inside the reel, or a spot the page parked it
 *  on (`tabindex="-1"`: the chain's controls bar, a heading). A control the player chose keeps it (A11Y-D29). */
const focusIsParked = (active: Element | null, reel: Element | null) => !active || active === document.body || Boolean(reel?.contains(active)) || active.getAttribute("tabindex") === "-1";

/**
 * The brass prompt: two equal choices. It takes focus only from inside the reel, from nowhere, or from where the page
 * parked it. `countdown`: during Auto-continue, the seconds before an unanswered offer lets the bout play (null: it
 * waits, as it always does by hand). Any tap, key or focus on the prompt stops the count for good; the prompt's own
 * focus does not. The count is plain text, hidden from screen readers, which hear it once in the offer's status instead.
 */
function FinishPrompt({ onFinish, onLetItPlay, countdown }: { onFinish: () => void; onLetItPlay: () => void; countdown: number | null }) {
  const first = useRef<HTMLButtonElement>(null);
  const focusingMyself = useRef(false);
  const [left, setLeft] = useState(countdown);
  // The reel's caption is not announced at speed and focus is only taken from inside the reel, so the offer has its
  // own polite status. It is filled after mounting: a live region announces what changes in it, not what it starts with.
  const [announced, setAnnounced] = useState("");
  useEffect(() => {
    setAnnounced(countdown === null ? "Knockout on the table. Finish it?" : `Knockout on the table. Finish it? Letting it play in ${countdown} seconds unless you choose.`);
    if (focusIsParked(document.activeElement, first.current?.closest(".bout-reel") ?? null)) {
      focusingMyself.current = true;
      first.current?.focus({ preventScroll: true });
      focusingMyself.current = false;
    }
    // In a short pane the choices may sit below its fold: bring them whole into view.
    first.current?.closest(".finish-it")?.querySelector(".finish-it__choices")?.scrollIntoView({ block: "nearest" });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, when the offer opens
  useEffect(() => {
    if (left === null) return;
    if (left <= 0) { onLetItPlay(); return; }
    const timer = setTimeout(() => setLeft((now) => (now === null ? null : now - 1)), 1000);
    return () => clearTimeout(timer);
  }, [left]); // eslint-disable-line react-hooks/exhaustive-deps -- the count drives itself
  const stopCount = () => { if (!focusingMyself.current) setLeft(null); };
  return <div className="finish-it" role="group" aria-labelledby="finish-it-title" onPointerDown={stopCount} onKeyDown={stopCount} onFocus={stopCount}>
    <p className="sr-only" role="status" aria-live="polite">{announced}</p>
    <p className="finish-it__title" id="finish-it-title"><span className="finish-it__stamp" aria-hidden="true">K.O.</span> Knockout on the table. Finish it?</p>
    <p className="finish-it__note">Take this one turn on the mat and land it yourself, or let Auto play on. Nothing is lost either way.</p>
    <div className="finish-it__choices">
      <button type="button" ref={first} className="button finish-it__choice" onClick={onFinish}>Finish it</button>
      <button type="button" className="button finish-it__choice" onClick={onLetItPlay}>Let it play</button>
    </div>
    {left !== null && left > 0 && <p className="finish-it__countdown" aria-hidden="true">Letting it play in {left}…</p>}
  </div>;
}
