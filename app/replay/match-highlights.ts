// The match's highlights, for the K.O. poster (app/replay/ko-comic.tsx; docs/design/ko-comic-v2/audit.md). Read from the Instant
// Replay reel (app/replay/replay-reel.ts: the engine's own events with both fighters' HP after each one), so every number is
// what happened. Pure and deterministic; presentation only. No card ID or name is ever branched on.
import type { ReelBeat } from "../mat/bout-reel.ts";

type Attack = Extract<ReelBeat, { kind: "attack" }>;
type Promotion = Extract<ReelBeat, { kind: "promotion" }>;
type Finish = Extract<ReelBeat, { kind: "finish" }>;
type Seat = 0 | 1;

/** What the highlights need of the reel: its beats, the HP both fighters started on and their full HP and names. */
export type HighlightSource = { beats: ReelBeat[]; start: [number, number]; fighters: readonly [{ name: string; maxHp: number }, { name: string; maxHp: number }]; cardName: (catalogId: string) => string };

type MomentKind = "opener" | "biggest" | "turn" | "belt" | "reversal" | "low" | "finisher";
/** One beat worth showing again, with the words that tell it. `index` is its place in the reel. */
export type Moment = { kind: MomentKind; index: number; beat: Attack | Promotion; round: number; label: string; text: string };

export type Highlights = {
  winner: Seat | null;
  loser: Seat | null;
  reason: string;
  rounds: number;
  finish: Finish;
  /** The strike that ended it, or null when the match did not end on a strike. */
  finisher: Attack | null;
  /** The hardest strike of the match (the earliest, on a tie). */
  biggest: Attack | null;
  /** The last time the lead changed hands for good, or null when the winner led from the first damage on. */
  turn: Attack | null;
  /** The winner's lowest HP, the round it happened in, and whether that counts as a comeback (a quarter of full HP or less). */
  low: { hp: number; round: number; comeback: boolean } | null;
  stats: { damage: [number, number]; hits: [number, number]; blocks: [number, number]; reversals: [number, number]; biggest: [number, number]; belts: [string | null, string | null] };
  /** Three to five moments in match order, the finish last: the reel the "Highlight reel" plays. */
  moments: Moment[];
  headline: string;
  /** One sentence under the headline. */
  deck: string;
};

// Fighters are named "Name, Title" ("Coupon Carl, Black Belt in Fine Print"); the poster speaks the name alone.
const first = (name: string) => name.split(",")[0];
// HP is compared as a share of full HP, which differs between seats (most fighters have 25, a Boss 45 to 85).
const share = (hp: number, max: number) => hp / Math.max(1, max);

/** The seat ahead on HP (as a share of full HP), or null when level. */
function leader(hp: [number, number], max: [number, number]): Seat | null {
  const gap = share(hp[0], max[0]) - share(hp[1], max[1]);
  return Math.abs(gap) < 1e-9 ? null : gap > 0 ? 0 : 1;
}

/** `you`: the person's seat, when there is one, so a loss is told from their side. */
export function matchHighlights(reel: HighlightSource, you: Seat | null = null): Highlights | null {
  const finish = reel.beats.at(-1);
  if (!finish || finish.kind !== "finish") return null;
  const max: [number, number] = [reel.fighters[0].maxHp, reel.fighters[1].maxHp];
  const names = [first(reel.fighters[0].name), first(reel.fighters[1].name)] as const;
  const winner = finish.winner;
  const loser = winner === null ? null : ((1 - winner) as Seat);
  const attacks = reel.beats.filter((beat): beat is Attack => beat.kind === "attack");
  const landed = attacks.filter((beat) => beat.damage > 0);
  const promotions = reel.beats.filter((beat): beat is Promotion => beat.kind === "promotion");

  const finisher = loser === null ? null : [...landed].reverse().find((beat) => beat.attacker !== loser && beat.hp[loser] <= 0) ?? null;
  const biggest = landed.reduce<Attack | null>((best, beat) => (!best || beat.damage > best.damage ? beat : best), null);

  // The turn: the strike after which the eventual winner led and never trailed again, if they ever trailed.
  let turn: Attack | null = null;
  if (winner !== null) {
    let trailed = false;
    let before = leader(reel.start, max);
    for (const beat of landed) {
      const now = leader(beat.hp, max);
      // Trailing means behind by a real margin (an eighth of full HP or more), not a first jab.
      if (now === loser && Math.abs(share(beat.hp[0], max[0]) - share(beat.hp[1], max[1])) >= 0.125) trailed = true;
      if (now === winner && before !== winner && trailed) turn = beat;
      before = now;
    }
    if (turn && attacks.some((beat) => beat.damage > 0 && reel.beats.indexOf(beat) > reel.beats.indexOf(turn!) && leader(beat.hp, max) === loser)) turn = null;
  }

  let low: Highlights["low"] = null;
  if (winner !== null) {
    let hp = reel.start[winner];
    let round = 1;
    let behind = false;
    for (const beat of landed) if (beat.hp[winner] < hp) {
      hp = beat.hp[winner];
      round = beat.round;
      behind = share(beat.hp[winner], max[winner]) + 0.125 <= share(beat.hp[loser!], max[loser!]);
    }
    // A comeback: at their lowest (a quarter of full HP or less), the winner was also clearly behind.
    low = { hp, round, comeback: behind && hp <= Math.floor(max[winner] * 0.25) && hp < reel.start[winner] };
  }

  const tally = (pick: (beat: Attack) => number): [number, number] => [0, 1].map((side) => attacks.filter((beat) => beat.attacker === side).reduce((sum, beat) => sum + pick(beat), 0)) as [number, number];
  const stats: Highlights["stats"] = {
    damage: tally((beat) => beat.damage),
    hits: tally((beat) => (beat.damage > 0 ? 1 : 0)),
    // A block is counted for the defender: a blocked strike by the other seat.
    blocks: ([1, 0] as const).map((side) => attacks.filter((beat) => beat.attacker === side && beat.blocked).length) as [number, number],
    reversals: tally((beat) => (beat.reversal ? 1 : 0)),
    biggest: [0, 1].map((side) => Math.max(0, ...attacks.filter((beat) => beat.attacker === side).map((beat) => beat.damage))) as [number, number],
    belts: [0, 1].map((side) => promotions.filter((beat) => beat.player === side).at(-1)?.belt ?? null) as [string | null, string | null],
  };

  const move = (beat: Attack) => reel.cardName(beat.card);
  const candidates: Moment[] = [];
  const add = (kind: MomentKind, beat: Attack | Promotion | null, label: string, text: string) => {
    if (!beat) return;
    candidates.push({ kind, index: reel.beats.indexOf(beat), beat, round: beat.round, label, text });
  };
  const opener = landed[0] ?? null;
  add("opener", opener, "First blood", opener ? `${names[opener.attacker]} draws first blood with ${move(opener)} for ${opener.damage}.` : "");
  if (biggest && biggest !== finisher) add("biggest", biggest, "Biggest hit", `${names[biggest.attacker]}'s ${move(biggest)} hits for ${biggest.damage}, the hardest blow of the match.`);
  if (turn && turn !== finisher && turn !== biggest) add("turn", turn, "The turn", `${names[turn.attacker]} lands ${move(turn)} for ${turn.damage} and leads for good.`);
  // A reversal is a moment when it hurt: three damage or more.
  const reversal = attacks.find((beat) => beat.reversal && beat.damage >= 3) ?? null;
  if (reversal && reversal !== finisher) add("reversal", reversal, "Reversal", `${names[reversal.attacker]} turns ${names[1 - reversal.attacker]}'s attack into ${move(reversal)} for ${reversal.damage}.`);
  const belt = winner === null ? null : promotions.filter((beat) => beat.player === winner).at(-1) ?? null;
  if (belt) add("belt", belt, "Promoted", `${names[belt.player]} earns the ${belt.belt} Belt mid-fight.`);
  // Priority when trimming to five: the finisher, then the biggest hit, the turn, the opener, a reversal, a belt.
  const order: MomentKind[] = ["biggest", "turn", "opener", "reversal", "belt"];
  const picked = candidates.filter((moment, index, list) => list.findIndex((other) => other.index === moment.index) === index)
    .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)).slice(0, finisher ? 4 : 5);
  if (finisher) picked.push({ kind: "finisher", index: reel.beats.indexOf(finisher), beat: finisher, round: finisher.round, label: "The finish", text: `${names[finisher.attacker]} ends it with ${move(finisher)} for ${finisher.damage}. ${names[loser!]} is down.` });
  const moments = picked.sort((a, b) => a.index - b.index);

  const rounds = finish.round;
  const left = winner === null ? 0 : finish.hp[winner];
  const W = winner === null ? "" : names[winner];
  const L = loser === null ? "" : names[loser];
  let headline: string;
  let deck = "";
  if (winner === null) {
    headline = "Double knockout";
    deck = `${names[0]} and ${names[1]} go down together in round ${rounds}.`;
  } else if (you !== null && you === loser) {
    // A loss is told from the person's side: how close they came.
    if (low && low.hp <= Math.floor(max[winner] * 0.25)) {
      headline = `You had ${W} at ${low.hp} HP`;
    } else {
      headline = `${W} beats ${L} in ${rounds} rounds`;
    }
  } else if (low?.comeback) {
    headline = `${W} comes back from ${low.hp} HP`;
  } else if (left <= 3) {
    headline = `${W} survives on ${left} HP`;
  } else if (share(left, max[winner]) >= 0.7) {
    headline = `${W} files ${L} in ${rounds} rounds`;
  } else if (turn) {
    headline = `${W} takes it back from ${L}`;
  } else {
    headline = finisher ? `${W} drops ${L} with ${move(finisher)}` : `${W} beats ${L}`;
  }
  // The deck says what the headline and the callouts do not: who hit harder over the whole match, and when it ended.
  if (winner !== null && loser !== null) {
    const [dW, dL] = [stats.damage[winner], stats.damage[loser]];
    const ending = `${finisher ? `${move(finisher)} ends it` : "It ends"} in round ${rounds}`;
    if (you === loser) deck = dL > dW ? `You out-hit ${W} ${dL} to ${dW}. ${ending}.` : dL === dW ? `${dW} damage each. ${ending}.` : `${W} out-hit you ${dW} to ${dL}. ${ending}.`;
    else if (dW > dL) deck = `${W} out-hits ${L} ${dW} to ${dL}. ${ending}.`;
    else if (dW === dL) deck = `${dW} damage each, and ${W} lands the last one. ${ending}.`;
    else deck = `${L} hits harder, ${dL} to ${dW}, but ${W} is the one standing. ${ending}.`;
  }
  return { winner, loser, reason: finish.reason, rounds, finish, finisher, biggest, turn, low, stats, moments, headline, deck };
}
