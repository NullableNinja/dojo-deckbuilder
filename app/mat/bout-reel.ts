// The bout reel: an auto-battled bout as a short sequence of beats to animate (strikes, statuses, Belt promotions,
// the finish), with both fighters' HP after every beat. Built from the engine's own event log and HP snapshots taken
// while the bout ran, so it shows exactly what happened. Pure and deterministic; presentation only. Each strike and
// promotion keeps `at`, its index in the events it was built from, so callers can attach commentary to a beat.

import type { PoseId } from "./pose-ids.ts";
import { HEAVY_DAMAGE, onlyBoosts, REEL_POSES } from "./pose-map.ts";
import { arenaMomentAt, type ArenaMoment, type ArenaSeatState } from "./arena-moment.ts";
import { foldReelBeats } from "./reel-fold.ts";

export type ReelEvent = { type: string; round?: number; attacker?: number; defender?: number; damage?: number; card?: string; defense?: string | null; zone?: string | null; reversal?: unknown; player?: number; belt?: string; kind?: string; status?: string; left?: number; amount?: number };
export type ReelArena = readonly [ArenaSeatState | undefined, ArenaSeatState | undefined];
const EMPTY_REEL_ARENA_SEAT: ArenaSeatState = { effects: [], armed: null, reimburse: false, lastZone: null };
/**
 * What a status strip shows about a bout at a moment (Story Mode's Ringside, SM2-132): each fighter's Belt and its
 * training stripes, Momentum where the printing has it, the location in play and the opponent's hand. Optional.
 */
export type ReelStatus = { belts: [string, string]; stripes: [number, number]; momentum: [number, number] | null; momentumCap: number | null; location: string | null; hands: [number, number] };
/** Both fighters' HP once the log had reached `events` entries (and, for a status strip, the bout's status then). */
export type HpSnapshot = { events: number; hp: [number, number]; status?: ReelStatus };
export type ReelBeat = ReelBeatCore & { status?: ReelStatus; arena?: ReelArena;
  /** The bookkeeping that rides on this beat (statuses, promotions), in order: app/mat/reel-fold.ts. */
  folded?: ReelBeat[] };
type ReelBeatCore =
  | { kind: "attack"; round: number; attacker: 0 | 1; damage: number; zone: string | null; card: string; reversal: boolean; blocked: boolean; hp: [number, number]; at: number }
  | { kind: "promotion"; round: number; player: 0 | 1; belt: string; hp: [number, number]; at: number }
  | { kind: "status"; round: number; player: 0 | 1; moment: ArenaMoment; hp: [number, number]; at: number }
  | { kind: "finish"; round: number; winner: 0 | 1 | null; reason: string; hp: [number, number] }
  /**
   * A pause in a bout that is still going (a coaching call, a "Finish it" offer): the reel stops here until the next
   * stretch is added. `caption`: the host's own line for the pause, in place of the coaching one; `skipLabel`: its own
   * words for the Skip button that runs to it.
   */
  | { kind: "break"; round: number; hp: [number, number]; caption?: string; skipLabel?: string };

/** Milliseconds a beat stays up at normal speed, shared by the modal reel and the live pop-up (app/mat/live-bout.ts). */
export const BEAT_MS: Record<ReelBeat["kind"], number> = { attack: 1050, promotion: 900, status: 950, finish: 0, break: 450 };

/** Beyond this many strikes, the ones that did no damage are left out so the reel stays short. */
const MOST_STRIKES = 24;

const seat = (value: unknown): 0 | 1 => (Number(value) === 1 ? 1 : 0);
const onStage = (value: unknown): value is ReelSideIndex => value === 0 || value === 1;

function damageIn(event: ReelEvent) {
  return Math.max(0, (event.type === "attack" ? event.damage : event.type === "direct-hp-loss" ? event.amount : 0) ?? 0);
}

/** A status announced before a strike or another tick in the same snapshot cannot show that later HP loss. */
function statusHpAt(index: number, events: ReelEvent[], snapshots: HpSnapshot[], start: [number, number]): [number, number] {
  const next = snapshots.findIndex((snapshot) => snapshot.events > index);
  if (next < 0) return snapshots.at(-1)?.hp ?? start;
  const end = snapshots[next];
  if (!events.slice(index + 1, end.events).some((event) => damageIn(event) > 0)) return end.hp;
  const before = snapshots[next - 1];
  const hp: [number, number] = [...(before?.hp ?? start)];
  for (const event of events.slice(before?.events ?? 0, index + 1)) {
    const target = event.type === "attack" ? event.defender : event.player;
    if (onStage(target)) hp[target] = Math.max(0, hp[target] - damageIn(event));
  }
  return hp;
}

type ArenaEntry = ArenaSeatState["effects"][number];

/** File the stacks explicitly reported by the engine, including partial removals that have no FX cue. */
function fileEffect(effects: Map<string, ArenaEntry>, event: ReelEvent, moment: ArenaMoment | null) {
  if (event.type === "status" && event.kind === "removed" && event.status && event.left !== undefined) {
    const name = event.status;
    const entry = effects.get(name);
    if (entry && event.left > 0) effects.set(name, { ...entry, stacks: event.left });
    if (event.left === 0) effects.delete(name);
  }
  if (!moment?.effect) return;
  const name = moment.effectName ?? moment.effect;
  if ((moment.kind === "applied" || moment.kind === "stacked") && moment.stacks) {
    effects.set(name, { id: moment.effect, name: moment.effectName, stacks: moment.stacks, turns: null });
  }
  if (moment.kind === "tear" || moment.kind === "ended") effects.delete(name);
}

/** The beats of a finished bout, or of a stretch of one (`ongoing`: it ends on a break, not a finish). `start` is both
 *  fighters' HP before the first event. `fold` (the default) rides each status and promotion on its strike
 *  (app/mat/reel-fold.ts), never across `fold.barriers` (event indices a reel pauses at); a review that shows every moment
 *  as its own beat (Instant Replay) turns it off. */
export function reelBeats({ events, snapshots, start, winner, reason, ongoing = false, startArena, includeBlocked = false, fold = true }: { events: ReelEvent[]; snapshots: HpSnapshot[]; start: [number, number]; winner: number | null; reason: string; ongoing?: boolean; startArena?: ReelArena; includeBlocked?: boolean; fold?: boolean | { barriers: number[] } }): ReelBeat[] {
  const snapshotAfter = (index: number) => snapshots.find((snapshot) => snapshot.events > index) ?? snapshots.at(-1);
  const hpAfter = (index: number): [number, number] => snapshotAfter(index)?.hp ?? start;
  const effects = ([0, 1] as const).map((side) => new Map(startArena?.[side]?.effects.map((entry) => [entry.name ?? entry.id, entry])));
  const currentSeat = (side: ReelSideIndex): ArenaSeatState => ({ ...EMPTY_REEL_ARENA_SEAT, ...startArena?.[side], effects: [...effects[side].values()] });
  let hasArena = Boolean(startArena?.some(Boolean));
  const withStatus = (beat: ReelBeatCore, status?: ReelStatus): ReelBeat => ({
    ...beat, ...(status && { status }), ...(hasArena && { arena: [currentSeat(0), currentSeat(1)] }),
  });
  const strikes = events.filter((event) => event.type === "attack");
  const keep = includeBlocked || strikes.length <= MOST_STRIKES ? new Set(strikes) : new Set(strikes.filter((event) => Number(event.damage) > 0));
  const beats: ReelBeat[] = [];
  events.forEach((event, index) => {
    const round = Number(event.round) || 1;
    const moment = arenaMomentAt(event, index);
    if (onStage(event.player)) fileEffect(effects[event.player], event, moment);
    if (event.type === "attack" && keep.has(event)) {
      const damage = Math.max(0, Number(event.damage) || 0);
      beats.push(withStatus({ kind: "attack", round, attacker: seat(event.attacker), damage, zone: event.zone ?? null, card: String(event.card ?? ""), reversal: Boolean(event.reversal), blocked: damage === 0 && Boolean(event.defense), hp: hpAfter(index), at: index }, snapshotAfter(index)?.status));
    } else if (event.type === "promotion" && event.belt) {
      beats.push(withStatus({ kind: "promotion", round, player: seat(event.player), belt: event.belt, hp: hpAfter(index), at: index }, snapshotAfter(index)?.status));
    } else if (moment && onStage(moment.player)) {
      hasArena = true;
      beats.push(withStatus({ kind: "status", round, player: moment.player, moment, hp: statusHpAt(index, events, snapshots, start), at: index }, snapshotAfter(index)?.status));
    }
  });
  const last = snapshots.at(-1)?.hp ?? beats.at(-1)?.hp ?? start;
  const round = beats.at(-1)?.round ?? Number(events.at(-1)?.round ?? 1);
  const lastStatus = snapshots.at(-1)?.status;
  const closing: ReelBeatCore = ongoing ? { kind: "break", round, hp: last } : { kind: "finish", round, winner: winner === null ? null : seat(winner), reason, hp: last };
  beats.push(withStatus(closing, lastStatus));
  return fold ? foldReelBeats(beats, start, fold === true ? [] : fold.barriers) : beats;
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

function statusCaption(who: string, { kind, effectName, amount, stacks, reason }: ArenaMoment) {
  const name = effectName ?? "the status effect";
  switch (kind) {
    case "applied": return `${who} gains ${name}.`;
    case "stacked": return stacks ? `${who} now has ${stacks} stacks of ${name}.` : `${who}'s ${name} builds.`;
    case "tick": case "cut": case "jolt": return amount ? `${who} loses ${amount} HP to ${name}.` : `${name} affects ${who}.`;
    case "rush-draw": return `${who} draws an extra card from Rush Order.`;
    case "tear": return `${who}'s ${name} tears on impact.`;
    case "absorbed": return `${who}'s Barrier absorbs ${amount ?? 0} damage.`;
    case "prevented": return `${who} avoids ${amount ?? 0} damage.`;
    case "reimburse": return `${who} recovers ${amount ?? 0} HP.`;
    case "resisted": return `${who} resists ${name}.`;
    case "zone-locked": return `${who}'s attack zone is pinned.`;
    case "denied": return `${who}'s card is denied.`;
    case "crease": return `${who}'s creases deepen on impact.`;
    case "ended":
      if (reason === "denied") return `Denied reduces ${who}'s Focus gain by 1.`;
      if (reason === "spent on declaration") return `${who}'s ${name} weakens the strike and comes off.`;
      if (reason === "flattened") return `${who}'s ${name} adds damage to the hit and comes off.`;
      return `${who}'s ${name} ends.`;
    default: return `${name} affects ${who}.`;
  }
}

/** At or under a quarter of full HP a fighter stands winded. */
const winded = (hp: number, maxHp: number) => hp <= Math.max(1, Math.floor(maxHp * 0.25));

/**
 * Each fighter's pose for the beat on show, before and after its impact. Which pose answers a beat is data
 * (content/fighter-poses/acting.json, "reel"): the opening face-off is an Entrance, an unblocked strike that does no damage is
 * a Dodge, a 7+ strike is a Critical Strike, a round break has the leader Taunt and the trailer Retreat, and a status
 * beat gets its reaction (a status that helps its wearer is a Power-Up). A fighter without a pose falls back as app/mat/fighter-sprites.ts describes.
 */
export function posesFor(beat: ReelBeat | null, impact: boolean, hp: [number, number], fighters: readonly [ReelNamed, ReelNamed]): [PoseId, PoseId] {
  const resting = (side: ReelSideIndex): PoseId => winded(hp[side], fighters[side].maxHp) ? "winded" : "ready-stance";
  const poses: [PoseId, PoseId] = [resting(0), resting(1)];
  if (!beat) return [REEL_POSES.opening, REEL_POSES.opening];
  if (beat.kind === "attack") {
    const defender = (1 - beat.attacker) as ReelSideIndex;
    const strike = !beat.reversal && beat.damage >= HEAVY_DAMAGE ? REEL_POSES.heavyStrike : strikePose(beat.zone, beat.reversal);
    poses[beat.attacker] = impact ? strike : "attack-windup";
    if (impact) poses[defender] = beat.blocked ? guardPose(beat.zone) : beat.damage >= HEAVY_DAMAGE ? "heavy-hit" : beat.damage > 0 ? "hit-reel" : REEL_POSES.evade;
  } else if (beat.kind === "promotion") {
    poses[beat.player] = "belt-up-bow";
  } else if (beat.kind === "status") {
    const { kind } = beat.moment;
    const boost = (kind === "applied" || kind === "stacked") && onlyBoosts([beat.moment]);
    poses[beat.player] = boost ? REEL_POSES.boost : REEL_POSES.status[kind] ?? poses[beat.player];
  } else if (beat.kind === "break") {
    const [left, right] = beat.hp;
    if (left !== right) {
      const ahead: ReelSideIndex = left > right ? 0 : 1;
      poses[ahead] = REEL_POSES.break.ahead;
      poses[(1 - ahead) as ReelSideIndex] = REEL_POSES.break.behind;
    } else poses[0] = poses[1] = REEL_POSES.break.level;
  } else if (beat.kind === "finish" && beat.winner !== null) {
    const loser = (1 - beat.winner) as ReelSideIndex;
    poses[beat.winner] = "victory";
    poses[loser] = beat.reason === "knockout" || beat.reason === "simultaneous-knockout" ? "ko-flat" : "defeat";
  }
  return poses;
}

/** How many blocked strikes in a row, on the same defender, end at beat `index` (0 when that beat is not a block). The
 *  reel keeps every beat and its timing; only the caption counts the run (W1-10: "blocks it" again and again). */
export function blockedRun(beats: readonly ReelBeat[], index: number): number {
  const at = beats[index];
  if (!at || at.kind !== "attack" || !at.blocked) return 0;
  let run = 1;
  for (let back = index - 1; back >= 0; back -= 1) {
    const before = beats[back];
    if (before.kind !== "attack" || !before.blocked || before.attacker !== at.attacker) break;
    run += 1;
  }
  return run;
}

/** The sentence under the stage for a beat (null: the opening face-off). `blocks`: the blocked run it ends (blockedRun). */
export function captionFor(beat: ReelBeat | null, fighters: readonly [ReelNamed, ReelNamed], cardName: (id: string) => string, blocks = 1) {
  if (!beat) return `${fighters[0].name} and ${fighters[1].name} square up.`;
  if (beat.kind === "attack") {
    const who = fighters[beat.attacker].name;
    const target = fighters[1 - beat.attacker].name;
    const move = cardName(beat.card);
    if (beat.blocked) return blocks > 1 ? `${who} tries ${move}. ${target} blocks it again (×${blocks}).` : `${who} tries ${move}. ${target} blocks it.`;
    if (beat.damage === 0) return `${who} tries ${move}. No damage.`;
    return `${who} ${beat.reversal ? "turns it around with" : "lands"} ${move} for ${beat.damage}.`;
  }
  if (beat.kind === "promotion") return `${fighters[beat.player].name} is promoted to ${beat.belt} Belt.`;
  if (beat.kind === "status") return statusCaption(fighters[beat.player].name, beat.moment);
  if (beat.kind === "break") return beat.caption ?? `Time out before round ${beat.round}. ${fighters[0].name} looks to the corner.`;
  if (beat.winner === null) return "The bout is over.";
  const winner = fighters[beat.winner].name;
  const loser = fighters[1 - beat.winner].name;
  if (beat.reason === "black-belt") return `${winner} certifies Black Belt and wins on paper.`;
  if (beat.reason === "round-limit") return `The final bell rings. ${winner} wins on the scorecards.`;
  return `${loser} hits the carpet. ${winner} wins.`;
}

/**
 * What a screen reader is told about the beat on screen, when it is told anything (null: keep the line it has). One line a
 * bout, not one a hit (A11Y-D26): who is fighting at the start, the score at the end of each round, the break, and the
 * winner once. The visible caption still changes every beat; only Step, where the player asks for each beat, reads it.
 */
export function spokenLine(beats: readonly ReelBeat[], index: number, fighters: readonly [ReelNamed, ReelNamed], cardName: (id: string) => string, resumedAt?: number): string | null {
  const beat = index >= 0 ? beats[index] : null;
  if (!beat) return resumedAt ? `Handed back, round ${resumedAt}: your agent plays on.` : `${fighters[0].name} versus ${fighters[1].name}.`;
  if (beat.kind === "finish" || beat.kind === "break") return captionFor(beat, fighters, cardName);
  if (beats[index + 1] && beats[index + 1].round === beat.round) return null;
  return `End of round ${beat.round}: ${fighters[0].name} ${beat.hp[0]}, ${fighters[1].name} ${beat.hp[1]} HP.`;
}

