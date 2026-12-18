// The Daily Bout: one seeded fight per local calendar day (app/today/local-day.ts), the same for everyone on that date,
// built around the day's card and its challenge (app/today/daily-challenge.ts, docs/design/daily-bout-v2.md). Same two
// fighters, same shuffle, same Market, the full catalog and the default table. Only the decisions differ. This file
// keeps the day numbers, results and streaks. Pure and framework-free: the page, the mat and the tests share it.


export const DAY_MS = 86_400_000;
/** Daily Bout #1 is Nov 29, 2026 (UTC). */
export const DAILY_EPOCH_DAY = Math.floor(Date.UTC(2026, 10, 29) / DAY_MS);
export const DAILY_DIFFICULTY = "certified";
/** The Daily Bout is the same fight for everyone: one table, in the printing the edition policy names (app/play/edition-policy.ts). */
export const DAILY_TABLE = { tempo: true, locations: true, balancedMarket: true, houseRules: [] as string[], cardPool: null };

export const utcDay = (now = Date.now()) => Math.floor(now / DAY_MS);
export const dailyNumber = (day: number) => day - DAILY_EPOCH_DAY + 1;
export const dayLabel = (day: number) => new Date(day * DAY_MS).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });

/** A positive 31-bit engine seed for a day. Mixed so neighbouring days do not get neighbouring shuffles. */
export function daySeed(day: number) {
  let value = (day ^ 0x5f3759df) >>> 0;
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b) >>> 0;
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b) >>> 0;
  value = (value ^ (value >>> 16)) >>> 0;
  return (value % 2_147_483_646) + 1;
}

// ---------- Results ----------

export type DailyResult = {
  day: number;
  won: boolean;
  rounds: number;
  hpLeft: number;
  opponentHpLeft: number;
  /** One mark per round: "hit" you dealt more damage, "hurt" you took more, "even", and the last round "ko" or "down". */
  strip: DailyMark[];
  biggestHit: number;
  fighterId: string;
  opponentId: string;
  /** Auto played at least one of the player's turns (docs/auto-battle-plan.md §3.8): the board marks it Assisted. */
  assisted?: true;
};
export type DailyMark = "hit" | "hurt" | "even" | "ko" | "down";
export type DailyRecord = { version: 1; results: Record<string, DailyResult> };

type AttackEvent = { type: string; round?: number; attacker?: unknown; defender?: unknown; damage?: unknown };

/** The round-by-round strip of a finished match, read from the engine's event log. */
export function roundStrip(events: AttackEvent[], human: number, rounds: number, won: boolean): DailyMark[] {
  const dealt = new Array(rounds).fill(0);
  const taken = new Array(rounds).fill(0);
  for (const event of events) {
    if (event.type !== "attack") continue;
    const round = Math.max(1, Math.min(rounds, Number(event.round) || 1)) - 1;
    const damage = Math.max(0, Number(event.damage) || 0);
    if (event.attacker === human) dealt[round] += damage; else if (event.defender === human) taken[round] += damage;
  }
  return dealt.map((amount, index) => index === rounds - 1 ? (won ? "ko" : "down") : amount > taken[index] ? "hit" : amount < taken[index] ? "hurt" : "even");
}

export function biggestHit(events: AttackEvent[], human: number) {
  return events.reduce((best, event) => event.type === "attack" && event.attacker === human ? Math.max(best, Number(event.damage) || 0) : best, 0);
}

type FinishedTable = { winner: number | null; round: number; events: AttackEvent[]; players: { id: number; hp: number; character: { catalogId: string } }[] };
type DailySetup = { event?: { kind: string; day?: number }; fighters: string[] };

/**
 * The Daily Bout result of a finished game, or null for any other match. `assisted`: Auto played at least one of the
 * player's turns, so the score is marked Assisted on the board and its share card.
 */
export function dailyResultOf(game: FinishedTable, setup: DailySetup, human = 0, { assisted = false }: { assisted?: boolean } = {}): DailyResult | null {
  if (setup.event?.kind !== "daily" || game.winner === null || typeof setup.event.day !== "number") return null;
  const won = game.winner === human;
  const opponent = game.players.find((seat) => seat.id !== human)!;
  return {
    day: setup.event.day, won, rounds: game.round, hpLeft: Math.max(0, game.players[human].hp), opponentHpLeft: Math.max(0, opponent.hp),
    strip: roundStrip(game.events, human, game.round, won), biggestHit: biggestHit(game.events, human),
    fighterId: setup.fighters[human], opponentId: setup.fighters[opponent.id] ?? opponent.character.catalogId,
    ...(assisted ? { assisted: true as const } : {}),
  };
}

export const emptyRecord = (): DailyRecord => ({ version: 1, results: {} });

/** The first finished match of a day is the official one; later replays of the same day are practice. */
export function withResult(record: DailyRecord, result: DailyResult): { record: DailyRecord; official: boolean } {
  if (record.results[result.day]) return { record, official: false };
  return { record: { ...record, results: { ...record.results, [result.day]: result } }, official: true };
}

/** Days in a row with a filed result (played) and with a win, counted back from today (or yesterday, if today is still open). */
export function streaks(record: DailyRecord, today: number) {
  const count = (test: (result: DailyResult | undefined) => boolean) => {
    let day = record.results[today] ? today : today - 1;
    let total = 0;
    while (test(record.results[day])) { total += 1; day -= 1; }
    return total;
  };
  const played = count((result) => Boolean(result));
  const wins = count((result) => Boolean(result?.won));
  const all = Object.values(record.results);
  return { played, wins, total: all.length, totalWins: all.filter((result) => result.won).length };
}

type Streak = ReturnType<typeof streaks>;

/**
 * The streak at stake, in words (design study W1-18): never "0-day". `stake` sits under the fight button while today is
 * open ("Day 1 of a streak" for a new player); `chip` names a running streak beside the countdown.
 */
export function streakWords(streak: Streak, filedToday: boolean) {
  const stake = filedToday ? null : streak.played ? `Day ${streak.played + 1} of your streak · the official result counts` : "Day 1 of a streak · the official result counts";
  const chip = streak.played ? `Day ${streak.played} streak, keep it alive` : null;
  return { stake, chip };
}

/** The streak's heading: its length, or an invitation when there is none yet. */
export const streakHeading = (streak: Streak) => (streak.played ? `${streak.played}-day streak` : "Start your streak today");

const MARK_EMOJI: Record<DailyMark, string> = { hit: "🟥", hurt: "🟦", even: "⬜", ko: "⭐", down: "📎" };

/** The shareable receipt: no names of real people, just the bout and the strip. */
export function shareText(result: DailyResult, names: { fighter: string; opponent: string }, url: string) {
  const outcome = result.won ? `WON in ${result.rounds} rounds · ${result.hpLeft} HP to spare` : `FILED UNDER DEFEATED in round ${result.rounds} · opponent at ${result.opponentHpLeft} HP`;
  const headline = result.assisted ? `${outcome} · Assisted` : outcome;
  return [
    `Dojo Deckbuilder Daily #${dailyNumber(result.day)} · ${names.fighter} vs ${names.opponent}`,
    headline,
    result.strip.map((mark) => MARK_EMOJI[mark]).join(""),
    `Biggest hit: ${result.biggestHit}`,
    url,
  ].join("\n");
}

export function parseRecord(raw: unknown): DailyRecord {
  if (!raw || typeof raw !== "object" || (raw as DailyRecord).version !== 1) return emptyRecord();
  const results = (raw as DailyRecord).results;
  return { version: 1, results: results && typeof results === "object" ? results : {} };
}
