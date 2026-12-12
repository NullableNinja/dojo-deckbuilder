// LD-02: what fighters say before, during and after a match, chosen deterministically from the Living Dojo voice
// files. Pure and tested: the same match, event, speaker and candidates always pick the same line (a stable hash,
// never Math.random). Rules from the runtime contract:
// - Pre-match: an authored pair conversation (whole, never mixed), then a reactive line, the named rivalry, a line
//   aimed at this opponent, a first-meeting or rematch line, a general line, or silence.
// - In-match: at most one special cue per match (a reactive line, else one combat line at a heavy hit).
// - Post-match: a reactive line, then a victory or defeat line.
// Audience and junior rules are applied before selection (a pair with a junior fighter uses junior-safe records only,
// and silence when there are none). Only facts that are actually known can satisfy a condition. Campaign chapters
// never use any of this: their scripts take precedence. Nor do Story Mode Carbons, which copy a fighter's card, never
// their voice (isScriptedBanter, app/result/match-events.ts).
import { isScriptedBanter } from "../result/match-events.ts";

export type Delivery = "spoken" | "silent_gesture_or_written_note" | "captioned_bag_noise_no_voice" | "named_squirrel_speakers_as_written" | string;
type VoiceLine = { id: string; context: string; text: string; targetId?: string; audience: string; delivery: Delivery; weight: number };
type ReactiveLine = { id: string; triggerId: string; event: string; text: string; audience: string; delivery: Delivery; weight: number };
type Conversation = { id: string; fighters: string[]; context: string; variant: string; priority: number; weight: number; audience: string; conditions: { pairExact?: boolean; modeNot?: string; minPriorPairMatches?: number }; turns: { speakerId: string; targetId?: string; text: string; delivery: Delivery }[] };
export type Voice = { schemaVersion: number; id: string; delivery: Delivery; junior: boolean; rivals: string[]; lines: VoiceLine[]; reactive: ReactiveLine[]; conversations: Conversation[] };
export type Condition = { field: string; op: "eq" | "gte" | "lte" | "gt" | "lt"; value: number | boolean };
export type Trigger = { id: string; event: "pre_match" | "in_match" | "post_win" | "post_loss" | string; priority: number; conditions: Condition[]; maxPerMatch?: number; cooldownMatches?: number; allowInCampaign?: boolean };
/** Facts about one speaker. A missing fact is unknown, and an unknown fact never satisfies a condition. */
export type Facts = Partial<Record<string, number | boolean>>;

export type Said = { speakerId: string; text: string; delivery: Delivery; id: string; kind: "conversation" | "reactive" | "rivalry" | "targeted" | "world" | "meeting" | "general" | "combat" | "victory" | "defeat" | "legacy" };
/** A line a World Change adds (content/world-banter.json, framework §1.3 `banter.add`): said only while the world allows. */
export type WorldLine = { id: string; speakerId: string; text: string; targetId?: string; audience: string; delivery?: Delivery; weight?: number; requires?: unknown };
/** In "lines", the first entry is the left fighter's and the second the right fighter's (null when silent). */
/** A "conversation" is only ever turns authored together (an exact-pair exchange, or a named rivalry in its authored
 * order); "lines" holds at most one independent statement (Draft 7: a second fighter's line is never presented as a reply). */
export type PreMatch = { kind: "conversation"; id: string; turns: Said[]; rivalry?: string | null } | { kind: "lines"; rivalry: string | null; lines: [Said | null, Said | null] } | { kind: "silence" };

// ---------- Determinism ----------

/** FNV-1a over the parts: a stable 32-bit seed for a choice. */
function stableSeed(parts: (string | number)[]): number {
  let hash = 0x811c9dc5;
  for (const char of parts.join("|")) { hash ^= char.codePointAt(0)!; hash = Math.imul(hash, 0x01000193) >>> 0; }
  return hash >>> 0;
}

/** A weighted pick seeded by the match, the event, the speaker and the sorted candidate IDs. */
export function seededPick<T extends { id: string; weight?: number }>(candidates: T[], matchId: string, eventKey: string, speakerId: string): T | null {
  if (!candidates.length) return null;
  const sorted = [...candidates].sort((a, b) => a.id.localeCompare(b.id));
  const total = sorted.reduce((sum, item) => sum + Math.max(0.0001, item.weight ?? 1), 0);
  let roll = (stableSeed([matchId, eventKey, speakerId, ...sorted.map((item) => item.id)]) / 2 ** 32) * total;
  for (const item of sorted) { roll -= Math.max(0.0001, item.weight ?? 1); if (roll < 0) return item; }
  return sorted[sorted.length - 1];
}

/** Every condition holds on known facts. */
export function conditionsMet(conditions: Condition[], facts: Facts): boolean {
  return conditions.every((condition) => {
    const value = facts[condition.field];
    if (value === undefined || value === null) return false;
    if (typeof condition.value === "boolean") return condition.op === "eq" && value === condition.value;
    if (typeof value !== "number") return false;
    switch (condition.op) {
      case "eq": return value === condition.value;
      case "gte": return value >= condition.value;
      case "lte": return value <= condition.value;
      case "gt": return value > condition.value;
      case "lt": return value < condition.value;
      default: return false;
    }
  });
}

// ---------- World Changes ----------

/** The voice-line context World Change lines are filed under: a pre-match tier of its own. */
export const WORLD_CONTEXT = "world";

/**
 * The voices with the World Change lines the world allows added to their speakers' pools (`allows` is the one world
 * reader's test, engine/world-flags.mjs). A speaker with no voice file says nothing new; no line names a flag in code.
 */
export function withWorldLines(voices: Record<string, Voice | undefined>, lines: WorldLine[], allows: (requires: unknown) => boolean): Record<string, Voice | undefined> {
  const open = lines.filter((line) => voices[line.speakerId] && allows(line.requires));
  if (!open.length) return voices;
  const next = { ...voices };
  for (const line of open) {
    const voice = next[line.speakerId]!;
    next[line.speakerId] = { ...voice, lines: [...voice.lines, { id: line.id, context: WORLD_CONTEXT, text: line.text, targetId: line.targetId, audience: line.audience, delivery: line.delivery ?? voice.delivery, weight: line.weight ?? 1 }] };
  }
  return next;
}

// ---------- Context shared by every selection ----------

export type BanterContext = {
  matchId: string; mode: string; voices: Record<string, Voice | undefined>; triggers: Trigger[]; juniorIds: string[];
  /** Record IDs said recently, by speaker or pair key; a candidate on cooldown is skipped while others remain. */
  recent: Record<string, string[]>;
  /** The legacy named rivalry for this pair (content/fighter-voices.json), used as a fallback. */
  legacyRivalry?: { name: string; fighters: [string, string]; lines: [string, string] } | null;
};

export const pairKey = (a: string, b: string) => [a, b].sort().join("|");
const juniorPair = (context: BanterContext, a: string, b: string) => context.juniorIds.includes(a) || context.juniorIds.includes(b);
const audienceOk = (context: BanterContext, a: string, b: string, audience: string) => !juniorPair(context, a, b) || audience === "junior_safe";
const fresh = <T extends { id: string }>(items: T[], recent: string[] = []) => { const unused = items.filter((item) => !recent.includes(item.id)); return unused; };

/** The best reactive line among speakers for an event: highest trigger priority, ties broken by the stable seed. */
function reactiveFor(context: BanterContext, event: string, speakers: { id: string; opponent: string; facts: Facts }[], eventKey: string): Said | null {
  const candidates: { speakerId: string; line: ReactiveLine; priority: number }[] = [];
  for (const speaker of speakers) {
    const voice = context.voices[speaker.id];
    if (!voice) continue;
    for (const trigger of context.triggers.filter((entry) => entry.event === event && conditionsMet(entry.conditions, speaker.facts))) {
      if (isScriptedBanter(context.mode) && !trigger.allowInCampaign) continue;
      const lines = voice.reactive.filter((line) => line.triggerId === trigger.id && line.event === event && audienceOk(context, speaker.id, speaker.opponent, line.audience));
      for (const line of fresh(lines, context.recent[speaker.id])) candidates.push({ speakerId: speaker.id, line, priority: trigger.priority });
    }
  }
  if (!candidates.length) return null;
  const top = Math.max(...candidates.map((entry) => entry.priority));
  const best = candidates.filter((entry) => entry.priority === top);
  const chosen = seededPick(best.map((entry) => ({ id: `${entry.speakerId}:${entry.line.id}`, weight: entry.line.weight, entry })), context.matchId, eventKey, "reactive");
  if (!chosen) return null;
  const { speakerId, line } = chosen.entry;
  return { speakerId, text: line.text, delivery: line.delivery, id: line.id, kind: "reactive" };
}

/** One line from a speaker's own pool for these contexts, aimed at this opponent when `targeted`. */
function lineFrom(context: BanterContext, speakerId: string, opponentId: string, contexts: string[], eventKey: string, kind: Said["kind"], { targeted = false, ignoreCooldown = false } = {}): Said | null {
  const voice = context.voices[speakerId];
  if (!voice) return null;
  const pool = voice.lines.filter((line) => contexts.includes(line.context) && (targeted ? line.targetId === opponentId : !line.targetId) && audienceOk(context, speakerId, opponentId, line.audience));
  const candidates = ignoreCooldown && !fresh(pool, context.recent[speakerId]).length ? pool : fresh(pool, context.recent[speakerId]);
  const line = seededPick(candidates, context.matchId, eventKey, speakerId);
  return line ? { speakerId, text: line.text, delivery: line.delivery, id: line.id, kind } : null;
}

/** A speaker's pre-match line, from the most specific tier that has one. */
function preMatchLine(context: BanterContext, speakerId: string, opponentId: string, priorPairMatches: number | undefined, opponentIsBoss: boolean, key = "pre_match"): Said | null {
  if (opponentIsBoss) return lineFrom(context, speakerId, opponentId, ["boss_intro"], key, "general", { ignoreCooldown: true });
  // Reply fragments ("rivalry_exchange") are never picked alone: only lines written to open a meeting.
  return lineFrom(context, speakerId, opponentId, ["rivalry_intro", "ally_intro"], key, "targeted", { targeted: true })
    ?? (speakerId === opponentId ? lineFrom(context, speakerId, opponentId, ["mirror_match"], key, "meeting") : null)
    // What the story changed: a World Change's line, while it is fresh (said lines cool down like any other).
    ?? lineFrom(context, speakerId, opponentId, [WORLD_CONTEXT], key, "world")
    ?? (priorPairMatches === undefined ? null : lineFrom(context, speakerId, opponentId, [priorPairMatches > 0 ? "rematch" : "first_meeting"], key, "meeting"))
    ?? lineFrom(context, speakerId, opponentId, ["general"], key, "general", { ignoreCooldown: true });
}

/** Before the first bell. `left` and `right` keep their sides: a conversation's turns keep their own speaker IDs. */
export function selectPreMatch(context: BanterContext, input: { left: string; right: string; priorPairMatches?: number; facts: Record<string, Facts>; rightIsBoss?: boolean }): PreMatch {
  const { left, right, priorPairMatches } = input;
  if (isScriptedBanter(context.mode)) return { kind: "silence" };
  // 1. An authored conversation for exactly this pair, picked whole. Variant 2 needs a previous meeting.
  if (!input.rightIsBoss && left !== right) {
    const pool = [...(context.voices[left]?.conversations ?? []), ...(context.voices[right]?.conversations ?? [])]
      .filter((talk, index, all) => all.findIndex((other) => other.id === talk.id) === index)
      .filter((talk) => talk.context === "pre_match" && talk.fighters.length === 2 && pairKey(talk.fighters[0], talk.fighters[1]) === pairKey(left, right))
      .filter((talk) => talk.conditions.modeNot !== context.mode && (talk.conditions.minPriorPairMatches ?? 0) <= (priorPairMatches ?? 0) && (!talk.conditions.minPriorPairMatches || priorPairMatches !== undefined))
      .filter((talk) => audienceOk(context, left, right, talk.audience));
    const talk = seededPick(fresh(pool, context.recent[pairKey(left, right)]), context.matchId, "pre_match:conversation", pairKey(left, right));
    if (talk) return { kind: "conversation", id: talk.id, turns: talk.turns.map((turn) => ({ speakerId: turn.speakerId, text: turn.text, delivery: turn.delivery, id: talk.id, kind: "conversation" as const })) };
  }
  // 2. A reactive line: that speaker alone (the other fighter does not answer with an unrelated line).
  const reactive = reactiveFor(context, "pre_match", [{ id: left, opponent: right, facts: input.facts[left] ?? {} }, ...(input.rightIsBoss ? [] : [{ id: right, opponent: left, facts: input.facts[right] ?? {} }])], "pre_match");
  // In a mirror match both seats are the same fighter: the line goes to the left seat.
  if (reactive) return statement(reactive, reactive.speakerId === left ? "left" : "right");
  // 3. The named rivalry (legacy), played in its authored order whichever seats they sit in; never in a junior pairing.
  const rivalry = context.legacyRivalry;
  if (rivalry && !juniorPair(context, left, right)) return rivalryExchange(rivalry, (id) => context.voices[id]?.delivery ?? "spoken");
  // 4. One standalone remark, from one side picked by the match's seed; the other fighter is silent.
  const leftLine = preMatchLine(context, left, right, priorPairMatches, Boolean(input.rightIsBoss));
  const rightLine = input.rightIsBoss ? null : preMatchLine(context, right, left, priorPairMatches, false, left === right ? "pre_match:mirror" : "pre_match");
  const sides = [leftLine && { id: "left", line: leftLine }, rightLine && { id: "right", line: rightLine }].filter((side): side is { id: "left" | "right"; line: Said } => Boolean(side));
  const chosen = seededPick(sides, context.matchId, "pre_match:speaker", pairKey(left, right));
  return chosen ? statement(chosen.line, chosen.id) : { kind: "silence" };
}

/** One independent statement on its speaker's side. */
export function statement(line: Said, side: "left" | "right"): PreMatch {
  return { kind: "lines", rivalry: null, lines: side === "left" ? [line, null] : [null, line] };
}

/** A named rivalry's exchange as a conversation: the first named fighter opens, the second replies. */
export function rivalryExchange(rivalry: { name: string; fighters: string[]; lines: string[] }, deliveryOf: (id: string) => Delivery): PreMatch {
  return { kind: "conversation", id: `rivalry:${rivalry.name}`, rivalry: rivalry.name, turns: rivalry.fighters.slice(0, 2).map((speakerId, index) => ({ speakerId, text: rivalry.lines[index], delivery: deliveryOf(speakerId), id: `rivalry:${rivalry.name}:${index}`, kind: "rivalry" as const })) };
}

/** During the match: the one special cue, if any. Reactive first; a combat line only at a heavy hit. */
export function selectInMatch(context: BanterContext, input: { speakers: { id: string; opponent: string; facts: Facts }[]; heavyHit?: { attacker: string; defender: string } | null }): Said | null {
  if (isScriptedBanter(context.mode)) return null;
  const reactive = reactiveFor(context, "in_match", input.speakers, "in_match");
  if (reactive) return reactive;
  if (!input.heavyHit) return null;
  const { attacker, defender } = input.heavyHit;
  return lineFrom(context, defender, attacker, ["taking_damage"], "in_match:hit", "combat") ?? lineFrom(context, attacker, defender, ["combat"], "in_match:hit", "combat");
}

/** After the match: the winner's line and the loser's, each reactive when known facts allow, else victory or defeat. */
export function selectPostMatch(context: BanterContext, input: { winner: string; loser: string | null; facts: Record<string, Facts>; loserIsBoss?: boolean }): { winner: Said | null; loser: Said | null } {
  if (isScriptedBanter(context.mode)) return { winner: null, loser: null };
  const { winner, loser } = input;
  const opponentOfWinner = loser ?? winner;
  const winnerLine = reactiveFor(context, "post_win", [{ id: winner, opponent: opponentOfWinner, facts: input.facts[winner] ?? {} }], "post_match")
    ?? lineFrom(context, winner, opponentOfWinner, ["victory"], "post_match", "victory", { ignoreCooldown: true });
  const loserLine = !loser || input.loserIsBoss ? null : reactiveFor(context, "post_loss", [{ id: loser, opponent: winner, facts: input.facts[loser] ?? {} }], "post_match")
    ?? lineFrom(context, loser, winner, ["defeat"], "post_match", "defeat", { ignoreCooldown: true });
  return { winner: winnerLine, loser: loserLine };
}

// ---------- Memory on this device ----------

type FighterHistory = { wins: number; losses: number; lossStreak?: number };
export type BanterMemory = {
  version: 1;
  lastPlayedAt: string;
  /** The human's fighters only: committed results. */
  fighters: Record<string, FighterHistory>;
  /** "speaker>opponent": matches between them and the speaker's current win streak against that opponent. */
  pairs: Record<string, { matches: number; winStreak: number }>;
  recent: Record<string, string[]>;
  /** What each match said, so a reload never re-rolls or replays it. Kept for the last few matches. */
  picks: Record<string, { pre?: PreMatch; cue?: Said | null; post?: { winner: Said | null; loser: Said | null } }>;
  filed: string[];
};
export const emptyBanterMemory = (): BanterMemory => ({ version: 1, lastPlayedAt: "", fighters: {}, pairs: {}, recent: {}, picks: {}, filed: [] });
const RECENT = 4, KEEP = 24;

export function parseBanterMemory(raw: string | null): BanterMemory {
  try {
    const parsed = JSON.parse(raw ?? "null");
    if (!parsed || parsed.version !== 1) return emptyBanterMemory();
    const base = emptyBanterMemory();
    return { ...base, ...parsed, fighters: parsed.fighters ?? {}, pairs: parsed.pairs ?? {}, recent: parsed.recent ?? {}, picks: parsed.picks ?? {}, filed: Array.isArray(parsed.filed) ? parsed.filed : [] };
  } catch { return emptyBanterMemory(); }
}

/** Remembers what was said (for cooldowns) and the pick for this match (so it is never re-rolled). */
export function rememberPick(memory: BanterMemory, matchId: string, slot: "pre" | "cue" | "post", value: unknown, said: { key: string; id: string }[]): BanterMemory {
  const recent = { ...memory.recent };
  for (const { key, id } of said) recent[key] = [id, ...(recent[key] ?? []).filter((entry) => entry !== id)].slice(0, RECENT);
  const picks = { ...memory.picks, [matchId]: { ...memory.picks[matchId], [slot]: value } };
  const ids = Object.keys(picks);
  for (const id of ids.slice(0, Math.max(0, ids.length - KEEP))) delete picks[id];
  return { ...memory, recent, picks };
}

/** Files a finished match once: pair history, the human fighter's record and streak, and when you last played. */
export function fileResult(memory: BanterMemory, input: { matchId: string; human: string; opponent: string; humanWon: boolean; at: string; baselineWins?: number }): BanterMemory {
  if (memory.filed.includes(input.matchId)) return memory;
  const { human, opponent, humanWon } = input;
  const mine = memory.fighters[human] ?? { wins: input.baselineWins ?? 0, losses: 0 };
  const fighters = { ...memory.fighters, [human]: { wins: mine.wins + (humanWon ? 1 : 0), losses: mine.losses + (humanWon ? 0 : 1), lossStreak: humanWon ? 0 : (mine.lossStreak ?? 0) + 1 } };
  const bump = (speaker: string, other: string, won: boolean) => { const entry = memory.pairs[`${speaker}>${other}`] ?? { matches: 0, winStreak: 0 }; return { matches: entry.matches + 1, winStreak: won ? entry.winStreak + 1 : 0 }; };
  const pairs = { ...memory.pairs, [`${human}>${opponent}`]: bump(human, opponent, humanWon), ...(human === opponent ? {} : { [`${opponent}>${human}`]: bump(opponent, human, !humanWon) }) };
  return { ...memory, fighters, pairs, lastPlayedAt: input.at, filed: [input.matchId, ...memory.filed].slice(0, KEEP * 2) };
}

/** Matches between two fighters in either seat order (the banter definition of "have they met"). */
export const priorPairMatches = (memory: BanterMemory, a: string, b: string) => memory.pairs[`${a}>${b}`]?.matches ?? 0;
