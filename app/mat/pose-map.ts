// The pose map: how fighters act with their sprite poses, read from content/fighter-poses/acting.json so new poses are wired
// with data, never with a branch on a fighter. Pure (no images, no DOM), so it is tested in Node. Presentation only.
// The JSON: sequences turn a mat moment into frames ($main is the
// moment's own pose, optional frames play only when drawn, heavy replaces a frame on a 7+ moment when drawn, $hold is
// the caller's hold); moments are mat reactions the engine has no pose for (boost: a status that helps, by the status
// data's "buff", never by name); idle poses show only when drawn; reel is the
// bout reel's opening, round breaks, heavy strikes, evasions and status beats. Never key anything by fighter.
// Audit and the art behind it: docs/art/sprite-audit-2026-12.md.
import map from "../../content/fighter-poses/acting.json" with { type: "json" };
import type { PoseId } from "./pose-ids.ts";
import { statusPolarity } from "./status-cues.ts";

type FrameSpec = { pose: string; ms: number | "$hold"; optional?: boolean; heavy?: string };
type SequenceSpec = { main: string; frames: FrameSpec[] };
export type PoseFrame = { pose: PoseId; ms: number };

/** A hit of this much damage or more is a heavy one (Heavy Hit, the Critical Strike frame). */
export const HEAVY_DAMAGE = 7;

/** Mat reactions the engine has no pose for: an unblocked strike that does no damage is evaded; a status that helps boosts. */
export const MOMENT_POSES = map.moments as { evade: PoseId; boost: PoseId };

/** Resting poses shown only when drawn: your own Market phase, and waiting while the other fighter shops. */
export const IDLE_POSES = map.idle as { choosing: PoseId; waiting: PoseId };

type ReelMap = { opening: PoseId; evade: PoseId; heavyStrike: PoseId; boost: PoseId; break: { ahead: PoseId; behind: PoseId; level: PoseId }; status: Record<string, PoseId> };
/** The bout reel's poses for its opening, its round breaks, heavy strikes, evasions and status beats. */
export const REEL_POSES = map.reel as ReelMap;

const SEQUENCES = map.sequences as SequenceSpec[];

/** Whether every status landing among `events` helps its wearer (content/experimental/status-effects.json "buff"). */
export function onlyBoosts(landings: readonly { [key: string]: unknown }[]): boolean {
  return landings.length > 0 && landings.every((landing) => statusPolarity(String(landing.effect ?? "")) === "positive");
}
const matches = (pattern: string, pose: string) => pattern.endsWith("*") ? pose.startsWith(pattern.slice(0, -1)) : pattern === pose;

/**
 * A moment as frames: a lead-in, the pose itself, and a follow-through. Optional frames are kept only when the
 * fighter's sheet has them drawn, so a smaller sheet simply holds the main pose. A pose with no sequence is held.
 */
export function sequenceFor(main: PoseId, damage: number, drawn: (pose: PoseId) => boolean, hold: number): PoseFrame[] {
  const spec = SEQUENCES.find((sequence) => matches(sequence.main, main));
  if (!spec) return [{ pose: main, ms: hold }];
  const heavy = damage >= HEAVY_DAMAGE;
  return spec.frames
    .map((frame) => {
      const own = (frame.pose === "$main" ? main : frame.pose) as PoseId;
      const pose = heavy && frame.heavy && drawn(frame.heavy as PoseId) ? frame.heavy as PoseId : own;
      return { pose, ms: frame.ms === "$hold" ? hold : frame.ms, optional: frame.optional };
    })
    .filter((frame) => !frame.optional || drawn(frame.pose))
    .map(({ pose, ms }) => ({ pose, ms }));
}

/** What just happened to one fighter, as the mat sees it. */
export type PoseMoment = {
  vfx?: "attack" | "hit" | "block" | "ko" | "certified" | "promotion";
  zone?: string | null;
  damage?: number;
  reversal?: boolean;
  events?: { type: string; [key: string]: unknown }[];
  gained?: { hp: number; focus: number; equipment: number; statuses: number; kata: number; items?: number };
};

/** A short-lived pose for a moment, or null when the moment has no pose of its own. */
export function poseForMoment(seatId: number, moment: PoseMoment): PoseId | null {
  const zone = moment.zone ?? "";
  if (moment.vfx === "ko") return "ko-flat";
  if (moment.vfx === "promotion") return "belt-up-bow";
  if (moment.vfx === "attack" && (moment.events ?? []).some((event) => event.type === "perk-landed" && event.action === "signatureMove" && event.player === seatId)) return "signature-attack";
  if (moment.vfx === "attack") return moment.reversal ? "reversal" : zone === "High" ? "strike-high" : zone === "Low" ? "strike-low" : "strike-mid";
  // An unblocked strike that does no damage (a Barrier, a prevention) reads as an evasion, not a flinch.
  if (moment.vfx === "hit") return moment.damage === 0 ? MOMENT_POSES.evade : (moment.damage ?? 0) >= HEAVY_DAMAGE ? "heavy-hit" : "hit-reel";
  if (moment.vfx === "block") return zone === "Low" ? "guard-low" : zone === "Mid" ? "guard-mid" : "guard-high";
  const mine = (moment.events ?? []).filter((event) => event.player === seatId);
  if (mine.some((event) => event.type === "combo-completed")) return "combo-flourish";
  if (mine.some((event) => event.type === "tag")) return "tag-swap";
  const gained = moment.gained;
  if (gained && gained.hp > 0) return "recovering";
  if (gained && gained.statuses > 0) {
    const landings = mine.filter((event) => event.type === "arena-effect" && (event.kind === "applied" || event.kind === "stacked"));
    return onlyBoosts(landings) ? MOMENT_POSES.boost : "status-afflicted";
  }
  if (gained && gained.equipment > 0) return "gearing-up";
  if (gained && (gained.items ?? 0) > 0) return "use-item";
  if (mine.some((event) => event.type === "purchase")) return "shopping";
  if ((gained && gained.kata > 0) || mine.some((event) => event.type === "defense-practice")) return "kata-flow";
  if (gained && gained.focus > 0) return "focus-meditate";
  return null;
}

/** The resting pose between moments. `drawn` says whether the fighter's sheet has a pose (the idle poses are optional). */
export function restingPose(seat: { hp: number; maxHp: number; id: number }, game: { winner: number | null; activePlayer: number; phase: string }, drawn: (pose: PoseId) => boolean = () => false): PoseId {
  if (game.winner !== null) return game.winner === seat.id ? "victory" : "defeat";
  if (seat.hp <= Math.max(1, Math.floor(seat.maxHp * 0.25))) return "winded";
  if (game.activePlayer === seat.id && game.phase === "Yell") return "yell-kiai";
  if (game.phase === "Ascend") {
    const idle = game.activePlayer === seat.id ? IDLE_POSES.choosing : IDLE_POSES.waiting;
    if (drawn(idle)) return idle;
  }
  return "ready-stance";
}
