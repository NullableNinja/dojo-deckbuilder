// The Incident Report: the story of a finished match, read by replaying it decision by decision. HP at the end
// of every round, the biggest hit, the turning point, the card that did the most damage, per-seat totals, and
// damage broken down by round, by zone and (for the human) by card.
// Pure apart from the engine it replays; the result screen and the replay archive both use it.
import { EngineSession, type EngineEvent, type SavedSession } from "../mat/engine-session.ts";
import { carePackageUsed } from "../play/care-package.ts";
import { sessionCardName } from "../mat/session-card-name.ts";

type RoundHp = { round: number; hp: number[] };
type SeatTotals = { dealt: number; hits: number; blocks: number; purchases: number; promotions: number; combos: number };
/** Damage each seat dealt in one round (index = seat id). */
type RoundDamage = { round: number; dealt: number[] };
export const ZONES = ["High", "Mid", "Low"] as const;
/** Damage each seat dealt to one zone, and how many hits landed there. */
type ZoneDamage = { zone: (typeof ZONES)[number]; damage: number[]; hits: number[] };
export type IncidentReport = {
  seats: { id: number; fighterId: string; maxHp: number }[];
  /** HP after each round, with round 0 as the starting line. */
  timeline: RoundHp[];
  biggestHit: { seat: number; card: string; damage: number; round: number } | null;
  /** The round the eventual winner took the HP lead for good, or the biggest swing in a wire-to-wire match. */
  turningPoint: { round: number; kind: "lead-change" | "wire-to-wire" | "comeback" } | null;
  /** The human's card with the most damage dealt. */
  mvp: { card: string; damage: number } | null;
  /** Every round, including rounds with no damage, so the bars line up with the HP chart. */
  damageByRound: RoundDamage[];
  zones: ZoneDamage[];
  /** The human's damage by card, most first. */
  cardDamage: { card: string; damage: number }[];
  totals: SeatTotals[];
  winner: number | null;
  rounds: number;
  /** The player opened a Care Package (an assist house rule) for this match. */
  carePackage: boolean;
  /** The name of every card the report mentions, as the match's own printing dealt it (a Second Printing match reuses
   * First Printing catalog IDs for different cards). */
  cardNames: Record<string, string>;
};

const blankTotals = (): SeatTotals => ({ dealt: 0, hits: 0, blocks: 0, purchases: 0, promotions: 0, combos: 0 });

/** Replays the match and samples HP at the end of every round. Null if the match no longer replays. */
export function incidentReport(saved: SavedSession, human = saved.setup.humanSeats[0] ?? 0): IncidentReport | null {
  const session = EngineSession.restore({ ...saved, decisions: [] });
  if (!session) return null;
  const { game } = session;
  const seats = game.players.map((seat) => ({ id: seat.id, fighterId: seat.character.catalogId ?? "", maxHp: seat.maxHp }));
  const hpNow = () => game.players.map((seat) => Math.max(0, seat.hp));
  const byRound = new Map<number, number[]>([[0, seats.map((seat) => seat.maxHp)]]);
  const sample = () => byRound.set(game.round, hpNow());
  sample();
  for (const decision of saved.decisions) {
    const ok = decision.kind === "choice" ? session.choose(decision.optionId) : session.act(decision.action);
    if (!ok) return null;
    sample();
  }
  const timeline = [...byRound].sort(([a], [b]) => a - b).map(([round, hp]) => ({ round, hp }));
  const summary = summarise(game.events, seats.length, human, timeline, game.winner, game.round);
  const mentioned = [summary.biggestHit?.card, summary.mvp?.card, ...summary.cardDamage.map((entry) => entry.card)].filter((card): card is string => Boolean(card));
  const cardNames = Object.fromEntries(mentioned.map((card) => [card, sessionCardName(game, card)]));
  return { seats, timeline, ...summary, winner: game.winner, rounds: game.round, carePackage: carePackageUsed(session.setup), cardNames };
}

function summarise(events: EngineEvent[], seatCount: number, human: number, timeline: RoundHp[], winner: number | null, rounds: number) {
  const totals = Array.from({ length: seatCount }, blankTotals);
  const perSeat = () => Array.from({ length: seatCount }, () => 0);
  const damageByRound: RoundDamage[] = Array.from({ length: Math.max(1, rounds) }, (_, index) => ({ round: index + 1, dealt: perSeat() }));
  const zones: ZoneDamage[] = ZONES.map((zone) => ({ zone, damage: perSeat(), hits: perSeat() }));
  const damageByCard = new Map<string, number>();
  let biggestHit: IncidentReport["biggestHit"] = null;
  for (const event of events) {
    const seat = Number(event.attacker ?? event.player);
    if (event.type === "attack") {
      const damage = Math.max(0, Number(event.damage) || 0);
      const defender = Number(event.defender);
      if (damage > 0) {
        totals[seat].dealt += damage; totals[seat].hits += 1;
        const round = damageByRound[(Number(event.round) || 1) - 1];
        if (round) round.dealt[seat] += damage;
        const zone = zones.find((entry) => entry.zone === event.zone);
        if (zone) { zone.damage[seat] += damage; zone.hits[seat] += 1; }
        if (!biggestHit || damage > biggestHit.damage) biggestHit = { seat, card: String(event.card), damage, round: Number(event.round) || 1 };
        if (seat === human) damageByCard.set(String(event.card), (damageByCard.get(String(event.card)) ?? 0) + damage);
      } else if (totals[defender]) totals[defender].blocks += 1;
    }
    if (event.type === "purchase" && totals[seat]) totals[seat].purchases += 1;
    if (event.type === "promotion" && totals[seat]) totals[seat].promotions += 1;
    if (event.type === "combo-completed" && totals[seat]) totals[seat].combos += 1;
  }
  const mvpEntry = [...damageByCard].sort((a, b) => b[1] - a[1])[0];
  const cardDamage = [...damageByCard].sort((a, b) => b[1] - a[1]).map(([card, damage]) => ({ card, damage }));
  return { totals, biggestHit, mvp: mvpEntry ? { card: mvpEntry[0], damage: mvpEntry[1] } : null, turningPoint: turningPoint(timeline, human, winner), damageByRound, zones, cardDamage };
}

/** Two-seat matches: when did the winner take the lead for good? */
export function turningPoint(timeline: RoundHp[], human: number, winner: number | null): IncidentReport["turningPoint"] {
  if (winner === null || timeline.length < 2 || timeline[0].hp.length !== 2) return null;
  const other = 1 - winner;
  const lead = (point: RoundHp) => point.hp[winner] - point.hp[other];
  let lastBehindOrLevel = -1;
  timeline.forEach((point, index) => { if (index > 0 && lead(point) <= 0) lastBehindOrLevel = index; });
  if (lastBehindOrLevel === -1) {
    // Ahead after every round: the round with the biggest swing in their favour.
    let best = 1; let swing = -Infinity;
    for (let index = 1; index < timeline.length; index += 1) {
      const change = lead(timeline[index]) - lead(timeline[index - 1]);
      if (change > swing) { swing = change; best = index; }
    }
    return { round: timeline[best].round, kind: "wire-to-wire" };
  }
  const next = timeline[lastBehindOrLevel + 1] ?? timeline[lastBehindOrLevel];
  const deepest = Math.min(...timeline.slice(1).map(lead));
  return { round: next.round, kind: winner === human && deepest <= -8 ? "comeback" : "lead-change" };
}

/**
 * What decided the match, in one or two plain sentences for the result's Incident Report folder: when the winner took
 * the lead for good, and the biggest hit. Names come from the match (seat labels and the report's own card names),
 * never a catalog ID. Null when the report has nothing to tell (no winner, not two seats).
 */
export function decidedItWords(report: Pick<IncidentReport, "winner" | "turningPoint" | "biggestHit" | "cardNames" | "seats">, human: number, opponent: string): string | null {
  if (report.winner === null || report.seats.length !== 2) return null;
  const youWon = report.winner === human;
  const who = youWon ? "You" : opponent;
  const point = report.turningPoint;
  const lead = !point ? null
    : point.kind === "wire-to-wire" ? `${who} led from start to finish; round ${point.round} was the biggest swing.`
    : point.kind === "comeback" ? `${who} came back from behind and led for good from round ${point.round}.`
    : `${who} took the lead for good in round ${point.round}.`;
  const hit = report.biggestHit;
  const cardName = hit ? report.cardNames[hit.card] : undefined;
  const big = hit && cardName ? `Biggest hit: ${cardName} for ${hit.damage}${hit.seat === human ? "" : `, by ${opponent}`}.` : null;
  const words = [lead, big].filter(Boolean).join(" ");
  return words || null;
}

type TurningRow = { round: number; text: string; delta: string; key: boolean };

/**
 * Up to three rounds that tell the match, in order: the round the loser hit hardest (when it is not the turning point),
 * the turning point (marked), and the last round. Words only from the report: damage each side dealt and the HP after.
 * `you` names the human's side ("You"), `them` the opponent.
 */
export function turningPointRows(report: Pick<IncidentReport, "winner" | "turningPoint" | "damageByRound" | "timeline" | "rounds" | "seats">, human: number, them: string): TurningRow[] {
  if (report.seats.length !== 2 || !report.timeline.length) return [];
  const other = 1 - human;
  const hpAfter = (round: number) => report.timeline.find((point) => point.round === round)?.hp ?? report.timeline.at(-1)!.hp;
  const dealt = (round: number) => report.damageByRound.find((entry) => entry.round === round)?.dealt ?? [0, 0];
  const last = report.rounds;
  const key = report.turningPoint?.round ?? null;
  const loser = report.winner === null ? null : 1 - report.winner;
  let hardest: number | null = null;
  if (loser !== null) for (const entry of report.damageByRound) if (entry.dealt[loser] > 0 && (hardest === null || entry.dealt[loser] > dealt(hardest)[loser])) hardest = entry.round;
  const rounds = [...new Set([hardest, key, last].filter((round): round is number => round !== null && round >= 1 && round <= last))].sort((a, b) => a - b);
  return rounds.map((round) => {
    const [mine, theirs] = [dealt(round)[human] ?? 0, dealt(round)[other] ?? 0];
    const hp = hpAfter(round);
    const text = mine && theirs ? `You dealt ${mine}, ${them} dealt ${theirs}.` : mine ? `You dealt ${mine}; ${them} landed nothing.` : theirs ? `${them} dealt ${theirs}; you landed nothing.` : "No damage either way.";
    const ko = round === last && report.winner !== null;
    return { round, text, delta: ko ? "K.O." : `${hp[human]}–${hp[other]}`, key: round === key };
  });
}

type TapeRow = { label: string; you: number; them: number; youPct: number; themPct: number };

/** The tale of the tape, each row scaled to its own larger number: 0 against 28 draws no bar against a full bar. */
export function tapeRows(totals: SeatTotals[], human: number, rows: readonly (readonly [string, keyof SeatTotals])[]): TapeRow[] {
  const other = 1 - human;
  return rows.map(([label, key]) => {
    const you = totals[human]?.[key] ?? 0;
    const them = totals[other]?.[key] ?? 0;
    const top = Math.max(you, them, 1);
    return { label, you, them, youPct: Math.round((you / top) * 100), themPct: Math.round((them / top) * 100) };
  });
}
