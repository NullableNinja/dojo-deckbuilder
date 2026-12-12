// The bout reel: an auto-battled bout as a short sequence of beats to animate (each strike, each Belt promotion,
// the finish), with both fighters' HP after every beat. Built from the engine's own event log and HP snapshots taken
// while the bout ran, so it shows exactly what happened. Pure and deterministic; presentation only. Each strike and
// promotion keeps `at`, its index in the events it was built from, so callers can attach commentary to a beat.

import type { PoseId } from "./fighter-sprites.ts";

export type ReelEvent = { type: string; round?: number; attacker?: number; defender?: number; damage?: number; card?: string; defense?: string | null; zone?: string | null; reversal?: unknown; player?: number; belt?: string };
/**
 * What a status strip shows about a bout at a moment (Story Mode's Ringside, SM2-132): each fighter's Belt and its
 * training stripes, Momentum where the printing has it, the location in play and the opponent's hand. Optional.
 */
export type ReelStatus = { belts: [string, string]; stripes: [number, number]; momentum: [number, number] | null; momentumCap: number | null; location: string | null; hands: [number, number] };
/** Both fighters' HP once the log had reached `events` entries (and, for a status strip, the bout's status then). */
export type HpSnapshot = { events: number; hp: [number, number]; status?: ReelStatus };
export type ReelBeat = ReelBeatCore & { status?: ReelStatus };
type ReelBeatCore =
  | { kind: "attack"; round: number; attacker: 0 | 1; damage: number; zone: string | null; card: string; reversal: boolean; blocked: boolean; hp: [number, number]; at: number }
  | { kind: "promotion"; round: number; player: 0 | 1; belt: string; hp: [number, number]; at: number }
  | { kind: "finish"; round: number; winner: 0 | 1 | null; reason: string; hp: [number, number] }
  /** A pause in a bout that is still going (a coaching call): the reel stops here until the next stretch is added. */
  | { kind: "break"; round: number; hp: [number, number] };

/** Milliseconds a beat stays up at normal speed, shared by the modal reel and the live pop-up (app/mat/live-bout.ts). */
export const BEAT_MS: Record<ReelBeat["kind"], number> = { attack: 1050, promotion: 900, finish: 0, break: 450 };

/** Beyond this many strikes, the ones that did no damage are left out so the reel stays short. */
const MOST_STRIKES = 24;

const seat = (value: unknown): 0 | 1 => (Number(value) === 1 ? 1 : 0);

/** The beats of a finished bout, or of a stretch of one (`ongoing`: it ends on a break, not a finish). `start` is both
 *  fighters' HP before the first event. */
export function reelBeats({ events, snapshots, start, winner, reason, ongoing = false }: { events: ReelEvent[]; snapshots: HpSnapshot[]; start: [number, number]; winner: number | null; reason: string; ongoing?: boolean }): ReelBeat[] {
  const snapshotAfter = (index: number) => snapshots.find((snapshot) => snapshot.events > index) ?? snapshots.at(-1);
  const hpAfter = (index: number): [number, number] => snapshotAfter(index)?.hp ?? start;
  const withStatus = <T extends ReelBeatCore>(beat: T, index: number): ReelBeat => { const status = snapshotAfter(index)?.status; return status ? { ...beat, status } : beat; };
  const strikes = events.filter((event) => event.type === "attack");
  const keep = strikes.length > MOST_STRIKES ? new Set(strikes.filter((event) => Number(event.damage) > 0)) : new Set(strikes);
  const beats: ReelBeat[] = [];
  events.forEach((event, index) => {
    const round = Number(event.round) || 1;
    if (event.type === "attack" && keep.has(event)) {
      const damage = Math.max(0, Number(event.damage) || 0);
      beats.push(withStatus({ kind: "attack", round, attacker: seat(event.attacker), damage, zone: event.zone ?? null, card: String(event.card ?? ""), reversal: Boolean(event.reversal), blocked: damage === 0 && Boolean(event.defense), hp: hpAfter(index), at: index }, index));
    } else if (event.type === "promotion" && event.belt) {
      beats.push(withStatus({ kind: "promotion", round, player: seat(event.player), belt: event.belt, hp: hpAfter(index), at: index }, index));
    }
  });
  const last = snapshots.at(-1)?.hp ?? beats.at(-1)?.hp ?? start;
  const round = beats.at(-1)?.round ?? Number(events.at(-1)?.round ?? 1);
  const lastStatus = snapshots.at(-1)?.status;
  const closing: ReelBeatCore = ongoing ? { kind: "break", round, hp: last } : { kind: "finish", round, winner: winner === null ? null : seat(winner), reason, hp: last };
  beats.push(lastStatus ? { ...closing, status: lastStatus } : closing);
  return beats;
}

// ---------- Telling a beat: each fighter's pose and the caption (the modal reel and the live pop-up share them) ----------

/** The left (0) or right (1) side of the stage. */
export type ReelSideIndex = 0 | 1;
/** What the words and poses need of a fighter on the stage. */
type ReelNamed = { name: string; maxHp: number };

function strikePose(zone: string | null, reversal: boolean): PoseId {
  if (reversal) return "reversal";
  return zone === "High" ? "strike-high" : zone === "Low" ? "strike-low" : "strike-mid";
}
function guardPose(zone: string | null): PoseId { return zone === "Low" ? "guard-low" : zone === "Mid" ? "guard-mid" : "guard-high"; }

/** At or under a quarter of full HP a fighter stands winded. */
const winded = (hp: number, maxHp: number) => hp <= Math.max(1, Math.floor(maxHp * 0.25));

/** Each fighter's pose for the beat on show, before and after its impact. */
export function posesFor(beat: ReelBeat | null, impact: boolean, hp: [number, number], fighters: readonly [ReelNamed, ReelNamed]): [PoseId, PoseId] {
  const resting = (side: ReelSideIndex): PoseId => winded(hp[side], fighters[side].maxHp) ? "winded" : "ready-stance";
  const poses: [PoseId, PoseId] = [resting(0), resting(1)];
  if (!beat) return poses;
  if (beat.kind === "attack") {
    const defender = (1 - beat.attacker) as ReelSideIndex;
    poses[beat.attacker] = impact ? strikePose(beat.zone, beat.reversal) : "attack-windup";
    if (impact) poses[defender] = beat.blocked ? guardPose(beat.zone) : beat.damage >= 7 ? "heavy-hit" : beat.damage > 0 ? "hit-reel" : resting(defender);
  } else if (beat.kind === "promotion") {
    poses[beat.player] = "belt-up-bow";
  } else if (beat.kind === "finish" && beat.winner !== null) {
    const loser = (1 - beat.winner) as ReelSideIndex;
    poses[beat.winner] = "victory";
    poses[loser] = beat.reason === "knockout" || beat.reason === "simultaneous-knockout" ? "ko-flat" : "defeat";
  }
  return poses;
}

/** The sentence under the stage for a beat (null: the opening face-off). */
export function captionFor(beat: ReelBeat | null, fighters: readonly [ReelNamed, ReelNamed], cardName: (id: string) => string) {
  if (!beat) return `${fighters[0].name} and ${fighters[1].name} square up.`;
  if (beat.kind === "attack") {
    const who = fighters[beat.attacker].name;
    const target = fighters[1 - beat.attacker].name;
    const move = cardName(beat.card);
    if (beat.blocked) return `${who} tries ${move}. ${target} blocks it.`;
    if (beat.damage === 0) return `${who} tries ${move}. No damage.`;
    return `${who} ${beat.reversal ? "turns it around with" : "lands"} ${move} for ${beat.damage}.`;
  }
  if (beat.kind === "promotion") return `${fighters[beat.player].name} is promoted to ${beat.belt} Belt.`;
  if (beat.kind === "break") return `Time out after round ${beat.round}. ${fighters[0].name} looks to the corner.`;
  if (beat.winner === null) return "The bout is over.";
  const winner = fighters[beat.winner].name;
  const loser = fighters[1 - beat.winner].name;
  if (beat.reason === "black-belt") return `${winner} certifies Black Belt and wins on paper.`;
  if (beat.reason === "round-limit") return `The final bell rings. ${winner} wins on the scorecards.`;
  return `${loser} hits the carpet. ${winner} wins.`;
}
