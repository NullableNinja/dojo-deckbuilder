// A moment on the mat as a few sprite frames (app/mat/fighter-sprite.tsx plays them). Pure, so it is tested in Node.
import type { PoseId, PoseMoment } from "./fighter-sprites";

type PoseFrame = { pose: PoseId; ms: number };

/**
 * A moment as a few frames: a lead-in, the pose itself, and a follow-through. Lead-ins and follow-throughs are
 * only kept when the fighter's sheet has them drawn (the 32-pose sheets do), so a smaller sheet simply holds the
 * main pose. The whole sequence lasts about as long as the single pose did.
 */
export function poseSequence(main: PoseId, moment: PoseMoment, drawn: (pose: PoseId) => boolean, hold = 1200): PoseFrame[] {
  const big = (moment.damage ?? 0) >= 7;
  const plan: { pose: PoseId; ms: number; optional?: boolean }[] =
    main.startsWith("strike-") ? [{ pose: "attack-windup", ms: 420, optional: true }, { pose: big && drawn("critical-strike") ? "critical-strike" : main, ms: 480 }, { pose: "attack-recovery", ms: 300, optional: true }]
    : main === "reversal" ? [{ pose: "reversal", ms: 820 }, { pose: "attack-recovery", ms: 360, optional: true }]
    : main.startsWith("guard-") ? [{ pose: main, ms: 640 }, { pose: "block-impact", ms: 560, optional: true }]
    : main === "heavy-hit" ? [{ pose: "heavy-hit", ms: 820 }, { pose: "get-up", ms: 420, optional: true }]
    : main === "ko-flat" ? [{ pose: "knockdown", ms: 380, optional: true }, { pose: "ko-flat", ms: hold }]
    : main === "belt-up-bow" ? [{ pose: "power-up", ms: 650, optional: true }, { pose: "belt-up-bow", ms: 1300 }]
    : main === "combo-flourish" ? [{ pose: "advance-lunge", ms: 300, optional: true }, { pose: "combo-flourish", ms: 1200 }]
    : [{ pose: main, ms: hold }];
  return plan.filter((frame) => !frame.optional || drawn(frame.pose)).map(({ pose, ms }) => ({ pose, ms }));
}

/** Engine events the mat tells as its own moment (a strike, a K.O., a promotion): the table reads them a render after a
 * fighter does, so a fighter must wait for that moment instead of posing for the same events on its own. */
const MAT_MOMENT_EVENTS: ReadonlySet<string> = new Set(["attack", "knockout", "promotion"]);
export const awaitsMatMoment = (events: { type: string }[]) => events.some((event) => MAT_MOMENT_EVENTS.has(event.type));

/** The least time a pose stays on the standee, so no pose flashes up and away whatever asked for it. */
export const MIN_POSE_MS = 260;
/** A resting pose (Yell, Thinking, Winded, Ready Stance) must hold this long before the standee turns to it, so a
 * phase the computer passes straight through never shows. */
export const REST_SETTLE_MS = 350;
/** A pose held at least this long is a fresh look: the standee turns edge-on to change it. A shorter one is a frame of
 * a moment in progress (wind-up into strike, guard into impact), which snaps on with a pop instead. */
export const TURN_AFTER_MS = 600;
type PoseChange = "turn" | "pop" | "cut";
/** How the standee changes pose: a paper turn, a quick pop, or a plain cut with reduced motion. */
export function poseChange(heldMs: number, still: boolean): PoseChange {
  if (still) return "cut";
  return heldMs >= TURN_AFTER_MS ? "turn" : "pop";
}

/** What a mat moment shows: each fighter's reaction (attack, hit, block, ko, promotion) and whether a cue banner reads. */
type BeatMoment = { kinds: (PoseMoment["vfx"] | undefined)[]; damage?: number; cue?: boolean };
/** The quiet gap after a moment before the computer makes its next move, so one beat never cuts into the next. */
export const BEAT_GAP_MS = 250;
/** The shortest a moment holds: long enough to read its cue banner. */
const READ_MS = 1100;
/** With reduced motion a moment is one still frame and a fade, held just long enough to read. */
const STILL_MS = 700;

/**
 * How long a mat moment needs on screen: the longest fighter sequence it plays (the frames poseSequence would show on
 * a full sheet), and never less than the time to read its banner. The mat waits this long before the next move.
 */
export function beatLength(moment: BeatMoment, still = false): number {
  const kinds = moment.kinds.filter(Boolean);
  if (!kinds.length && !moment.cue) return 0;
  if (still) return kinds.includes("promotion") ? STILL_MS + 500 : STILL_MS;
  const all = () => true;
  const main: Record<NonNullable<PoseMoment["vfx"]>, PoseId> = { attack: "strike-mid", hit: (moment.damage ?? 0) >= 7 ? "heavy-hit" : "hit-reel", block: "guard-mid", ko: "ko-flat", promotion: "belt-up-bow", certified: "belt-up-bow" };
  const hold: Partial<Record<PoseId, number>> = { "belt-up-bow": 1900 };
  const longest = Math.max(0, ...kinds.map((kind) => poseSequence(main[kind!], { vfx: kind, damage: moment.damage }, all, hold[main[kind!]] ?? 1200).reduce((sum, frame) => sum + frame.ms, 0)));
  return Math.max(READ_MS, longest);
}
