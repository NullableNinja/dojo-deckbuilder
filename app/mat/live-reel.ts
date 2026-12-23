// The live bout reel (docs/auto-battle-reel-plan.md §3.2, §3.9): a bout handed to Auto, told as it is played. The pop-up
// never simulates anything: after each paced step of the real engine session, these pure functions read what that step
// did (its new events and both fighters' HP) and turn it into the same beats the Corporate Ladder's reel plays, a
// caption for a step without a strike, the chip's words and the few key moments a screen reader hears. Who is on the
// stage comes from the seats and the latest exchange, never from a card or fighter ID.
import { reelBeats, type ReelArena, type ReelBeat, type ReelEvent, type ReelSideIndex } from "./bout-reel.ts";
import { healthTierWord } from "../ui/hp-words.ts";
import type { ArenaSeatState } from "./arena-moment.ts";
import { formatAmount } from "../ui/amount.ts";

/** What these functions read of the game: the seats, the round, the result and the event log. */
type StageSeat = { hp: number; maxHp: number; eliminated?: boolean; arena?: ArenaSeatState; character: { name: string; catalogId: string; image?: string | null } };
type LiveTable = { players: readonly StageSeat[]; round: number; winner: number | null; reason?: string; events: readonly { type: string; [key: string]: unknown }[] };

/** The seats on the stage, left then right: the player's seat always on the left. */
export type StagePair = [number, number];
/** A fighter on the stage as the pop-up draws them (the card is the seat's current fighter). */
export type StageFighter = { card: StageSeat["character"]; name: string; maxHp: number; arena?: ArenaSeatState };

// ---------- Who is on the stage ----------

const others = (table: LiveTable, seat: number) => table.players.map((_, index) => index).filter((index) => index !== seat);

/**
 * The two seats on the stage. Two sides (one on one, Tag Team): the player and the other side. A crowd (Free-for-All,
 * Boss Blitz): the player facing whoever they last traded blows with, else the first opponent still standing.
 */
export function stagePair(table: LiveTable, seat: number): StagePair {
  const rest = others(table, seat);
  if (rest.length <= 1) return [seat, rest[0] ?? seat];
  for (let index = table.events.length - 1; index >= 0; index -= 1) {
    const event = table.events[index];
    if (event.type !== "attack") continue;
    if (event.attacker === seat && rest.includes(Number(event.defender))) return [seat, Number(event.defender)];
    if (event.defender === seat && rest.includes(Number(event.attacker))) return [seat, Number(event.attacker)];
  }
  return [seat, rest.find((index) => !table.players[index].eliminated) ?? rest[0]];
}

/** The fighter a seat shows on the stage: its current fighter's short name and full HP. */
export function stageFighter(table: LiveTable, seat: number): StageFighter {
  const player = table.players[seat];
  return { card: player.character, name: player.character.name.split(",")[0], maxHp: player.maxHp, arena: player.arena };
}

export const stageHp = (table: LiveTable, pair: StagePair): [number, number] => [Math.max(0, table.players[pair[0]].hp), Math.max(0, table.players[pair[1]].hp)];

/** The fighters in a crowd who are not on the stage, for the line of HP under it. */
export function bystanders(table: LiveTable, pair: StagePair) {
  return table.players.map((player, seat) => ({ seat, name: player.character.name.split(",")[0], hp: Math.max(0, player.hp), maxHp: player.maxHp, out: Boolean(player.eliminated) }))
    .filter((entry) => !pair.includes(entry.seat));
}

// ---------- One step as beats ----------

/** An engine event with its seats moved to stage sides (0 left, 1 right); events between other seats are left out. */
function onStage(event: LiveTable["events"][number], pair: StagePair): ReelEvent {
  const side = (seat: unknown) => pair.indexOf(Number(seat));
  if (event.type === "attack") {
    const attacker = side(event.attacker);
    const defender = side(event.defender);
    return attacker < 0 || defender < 0 || attacker === defender ? { type: "off-stage" } : { ...(event as ReelEvent), attacker, defender };
  }
  if (event.type === "promotion" || event.type === "arena-effect" || event.type === "status") {
    const player = side(event.player);
    return player < 0 ? { type: "off-stage" } : { ...(event as ReelEvent), player };
  }
  return event as ReelEvent;
}

/**
 * The beats of one paced step: its strikes, status moments and promotions, each with both staged fighters' HP
 * (`before` is the HP before the step, `after` the HP once it was over), and `at` as the event's place in the whole log.
 */
export function liveBeats({ events, from, pair, before, after, startArena, endArena }: { events: LiveTable["events"]; from: number; pair: StagePair; before: [number, number]; after: [number, number]; startArena?: ReelArena; endArena?: ReelArena }): ReelBeat[] {
  const step = events.slice(from).map((event) => onStage(event, pair));
  const beats = reelBeats({ events: step, snapshots: [], start: before, winner: null, reason: "", ongoing: true, startArena, fold: false }).filter((beat) => "at" in beat);
  // Several strikes in one step (a Combo's hits): each takes its own damage off the HP before it; the last shows the
  // HP the step really ended on (heals and other changes included).
  const running: [number, number] = [...before];
  return beats.map((beat, index) => {
    if (beat.kind === "attack") running[(1 - beat.attacker) as ReelSideIndex] = Math.max(0, running[(1 - beat.attacker) as ReelSideIndex] - beat.damage);
    if (beat.kind === "status" && ["tick", "cut", "jolt"].includes(beat.moment.kind)) {
      running[beat.player] = Math.max(0, running[beat.player] - (beat.moment.amount ?? 0));
    }
    const last = index === beats.length - 1;
    const hp: [number, number] = last ? [...after] : [...running];
    const arena = last && endArena ? endArena : beat.arena;
    const at = beat.at + from;
    if (beat.kind === "status") return { ...beat, hp, at, arena, moment: { ...beat.moment, index: at } };
    return { ...beat, hp, at, arena };
  });
}

/** The finish beat once the match is over, from the stage's point of view. */
export function finishBeat(table: LiveTable, pair: StagePair): ReelBeat {
  const winner = table.winner === null ? null : pair.indexOf(table.winner);
  return { kind: "finish", round: table.round, winner: winner === 0 || winner === 1 ? winner : null, reason: table.reason ?? "knockout", hp: stageHp(table, pair) };
}

// ---------- The chip and the key moments ----------

/** The chip's line: "Auto · Round 3". */
export const chipLine = (round: number) => `Auto · Round ${round}`;

/** The chip's accessible name: the round, both fighters' HP with its word, and what pressing it does. */
export function chipName(round: number, fighters: readonly [StageFighter, StageFighter], hp: readonly [number, number]) {
  const side = (index: 0 | 1) => `${fighters[index].name} ${hp[index]} of ${fighters[index].maxHp} HP, ${healthTierWord(hp[index], fighters[index].maxHp)}`;
  return `Auto bout, round ${round}: ${side(0)}; ${side(1)}. Open`;
}

/** What has been said so far, so each key moment is said once: the round last told and who has been called Critical. */
export type MomentsTold = { round: number; critical: [boolean, boolean] };
export const NOTHING_TOLD: MomentsTold = { round: 0, critical: [false, false] };

/**
 * The key moments of one step, for the pop-up's polite live region (§3.9): a new round with both HP, a Belt promotion,
 * a fighter falling to Critical (once each). Never every strike: the caption is not a live region.
 */
export function keyMoments(told: MomentsTold, { round, beats, fighters, hp }: { round: number; beats: readonly ReelBeat[]; fighters: readonly [StageFighter, StageFighter]; hp: readonly [number, number] }): { said: string[]; told: MomentsTold } {
  const said: string[] = [];
  if (round > told.round) said.push(`Round ${round}. ${fighters[0].name} ${hp[0]} HP, ${fighters[1].name} ${hp[1]} HP.`);
  for (const beat of beats) if (beat.kind === "promotion") said.push(`${fighters[beat.player].name} is promoted to ${beat.belt} Belt.`);
  const critical: [boolean, boolean] = [...told.critical];
  ([0, 1] as const).forEach((side) => {
    if (critical[side] || healthTierWord(hp[side], fighters[side].maxHp) !== "Critical" || hp[side] <= 0) return;
    critical[side] = true;
    said.push(`${fighters[side].name} is Critical.`);
  });
  return { said, told: { round: Math.max(told.round, round), critical } };
}

/** The result in one sentence, for the live region when the bout ends. */
export const resultMoment = ({ won, round, merit }: { won: boolean; round: number; merit: number | null }) =>
  `${won ? "Won" : "Lost"} in round ${round}.${merit !== null ? ` ${formatAmount(merit)} Merit filed.` : " Filed."}`;
