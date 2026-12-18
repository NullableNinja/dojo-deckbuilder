// The K.O. poster's content as plain data (docs/design/ko-comic-v2/audit.md, "Fight Card"): what the poster on
// screen (app/replay/ko-poster.tsx) and its shared picture (app/replay/ko-poster-image.ts) both print, so the two never disagree.
// Built from the match's highlights (app/replay/match-highlights.ts); pure and framework-free. Every number carries its word.
import type { HighlightSource, Highlights } from "./match-highlights.ts";
import type { ReelBeat } from "../mat/bout-reel.ts";
import type { KoStory } from "./ko-story.ts";

type Seat = 0 | 1;
export type PosterFighter = { name: string; short: string; maxHp: number };
type PosterStat = { word: string; big: string; note: string };
export type PosterModel = {
  /** Which side of the picture the winner stands on: the mat's sides, the person on the left. */
  winnerSide: "left" | "right";
  winner: Seat;
  loser: Seat;
  /** The person's seat, or null when nobody at this table is "you". */
  you: Seat | null;
  band: { mode: string; place: string; round: string };
  verdict: { text: string; won: boolean };
  headline: string;
  deck: string;
  move: { name: string; damage: number } | null;
  quote: { text: string; by: string } | null;
  hp: [{ name: string; hp: number; maxHp: number; you: boolean }, { name: string; hp: number; maxHp: number; you: boolean }];
  stats: PosterStat[];
  footer: [string, string];
  /** One sentence that tells the whole poster, for screen readers and the share text. */
  summary: string;
};

type PosterInput = {
  hl: Highlights;
  fighters: readonly [PosterFighter, PosterFighter];
  you: Seat | null;
  /** The match's kind as the player knows it: "Quick Duel", "Story Mode", "Corporate Ladder". */
  mode: string;
  place: string | null;
  /** The person's seat was played by Auto. */
  auto?: boolean;
  cardName: (catalogId: string) => string;
  quote: string | null;
  /** Only the K.O. itself is known (no replay to read): stats that need the whole match are left out. */
  partial?: boolean;
};

/** Up to three stat callouts, the strongest story first. */
function posterStats({ hl, fighters, cardName, place, partial }: PosterInput): PosterStat[] {
  const out: PosterStat[] = [];
  const winner = hl.winner ?? 0;
  if (!partial && hl.low?.comeback) out.push({ word: "Lowest point", big: `${hl.low.hp} HP`, note: `${fighters[winner].short}, round ${hl.low.round}` });
  if (!partial && hl.biggest) out.push({ word: "Biggest hit", big: `−${hl.biggest.damage}`, note: `${cardName(hl.biggest.card)}, round ${hl.biggest.round}` });
  if (!partial && hl.turn) out.push({ word: "The turn", big: `Round ${hl.turn.round}`, note: `${fighters[hl.turn.attacker].short} goes ahead for good` });
  if (out.length < 3) out.push({ word: "Left standing", big: `${hl.finish.hp[winner]} HP`, note: `${fighters[winner].short}, of ${fighters[winner].maxHp}` });
  if (out.length < 3) out.push({ word: "Rounds", big: `${hl.rounds}`, note: place ?? "The dojo" });
  return out.slice(0, 3);
}

export function posterModel(input: PosterInput): PosterModel {
  const { hl, fighters, you, mode, place, auto, cardName, quote } = input;
  const winner = (hl.winner ?? 0) as Seat;
  const loser = (1 - winner) as Seat;
  const won = you !== null && hl.winner === you;
  const verdict = hl.winner === null ? "Double knockout" : you === null ? `${fighters[winner].short} wins` : won ? (auto ? "Won on Auto" : "You won") : (auto ? "Lost on Auto" : "You lost");
  const move = hl.finisher ? { name: cardName(hl.finisher.card), damage: hl.finisher.damage } : null;
  const where = place ?? "The dojo";
  // Told from the knockout alone, the whole-match totals are unknown: the deck says only what the knockout was.
  const deck = input.partial && move ? `${fighters[winner].short} knocks out ${fighters[loser].short} with ${move.name} for ${move.damage} in round ${hl.rounds}.` : hl.deck;
  const summary = `${verdict}. ${hl.headline}. ${fighters[winner].short} knocked out ${fighters[loser].short} in round ${hl.rounds}${move ? ` with ${move.name} for ${move.damage}` : ""}${place ? ` at ${place}` : ""}. ${deck}`;
  return {
    winnerSide: winner === 0 ? "left" : "right", winner, loser, you,
    band: { mode, place: where, round: `Round ${hl.rounds}` },
    verdict: { text: verdict, won },
    headline: hl.headline,
    deck,
    move,
    quote: quote ? { text: quote, by: fighters[winner].short } : null,
    hp: [0, 1].map((seat) => ({ name: fighters[seat].short, hp: Math.max(0, hl.finish.hp[seat]), maxHp: fighters[seat].maxHp, you: you === seat })) as PosterModel["hp"],
    stats: posterStats(input),
    footer: ["Dojo Deckbuilder", `${fighters[0].short} vs ${fighters[1].short}`],
    summary,
  };
}

/**
 * The two seats the poster shows: the fighter who landed the knockout and the one they knocked out (Free-for-All can
 * end on any seats; Tag Team's seats hold the fighters active at the end). The player stays on the left when they are
 * one of the two; otherwise the lower seat does. `whole` is a one-on-one match, whose replay tells the whole story.
 */
type PosterSeats = { seats: [number, number]; you: Seat | null; whole: boolean };
export function posterSeats(playerCount: number, story: Pick<KoStory, "attacker" | "defender">, human: number | null): PosterSeats {
  const whole = playerCount === 2;
  const { attacker: a, defender: d } = story;
  const seats: [number, number] = whole ? [0, 1] : human === d ? [d, a] : human === a ? [a, d] : a < d ? [a, d] : [d, a];
  const you = human === seats[0] ? 0 : human === seats[1] ? 1 : null;
  return { seats, you, whole };
}

/**
 * The knockout alone as a reel, for a match whose replay is not read (no saved match, or more than two fighters): the
 * finishing strike and the finish, at the HP the two fighters ended on. Seats are the poster's own (0 left, 1 right).
 */
export function koOnlySource(story: KoStory, seats: [number, number], hp: [number, number], fighters: readonly [PosterFighter, PosterFighter], cardName: (id: string) => string): HighlightSource {
  const attacker = (seats.indexOf(story.attacker) === 1 ? 1 : 0) as Seat;
  const end: [number, number] = [Math.max(0, hp[0]), Math.max(0, hp[1])];
  const strike: ReelBeat = { kind: "attack", round: story.round, attacker, damage: story.damage, zone: story.zone, card: story.card, reversal: false, blocked: false, hp: end, at: 0 };
  const finish: ReelBeat = { kind: "finish", round: story.round, winner: attacker, reason: "knockout", hp: end };
  return { beats: [strike, finish], start: [fighters[0].maxHp, fighters[1].maxHp], fighters, cardName };
}
