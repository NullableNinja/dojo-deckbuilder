// The Forge's performance ledger: what each forged card did in the player's real matches (the Forge Five in the
// Market), kept on this device. Framework-free, so Node tests it: every change is a pure function from one ledger to
// the next, and storage is passed in.
//
// A card's record is keyed by its binder uid, with one line per rules edition (a hash of its kind, zone, power and
// effects; the name and art are left out). Changing the mechanics starts a new line and keeps the old one as history,
// so "since the last edit" and "all editions" can both be shown. Each match is recorded once, by its match id.
//
// Where the numbers come from: the engine's own card counters (`game.cardStats`, engine/game-base.mjs `track()`) for
// plays, hits, blocks, damage and prevented damage; purchase events for who bought it, and so whose plays they were
// (when both sides bought it, the seats' own decisions, reversals and defenses). Pride stamps are data
// (content/forge-stamps.json): thresholds over these counts, never a card's name or ID.
import stampsJson from "../../content/forge-stamps.json" with { type: "json" };
import { specOf, type ForgeDesign } from "./card-forge.ts";
import { uidOfCatalogId } from "./forge-binder.ts";
import { marketForged } from "./forge-five.ts";

import { SAVE_PREFIX } from "../platform/save-manifest.ts";
import { defineRecord } from "../platform/save-record.ts";
export const LEDGER_KEY = "paper-fu-forge-field-v1";
const STORAGE_PREFIX = SAVE_PREFIX;
/** How many recent match ids the ledger remembers, so a result shown twice is recorded once. */
const REMEMBERED_MATCHES = 400;

export type Split = { you: number; them: number };
type BestMatch = { damage: number; prevented: number; won: boolean; matchId: string; at: string };
/** One rules edition's record of a forged card. */
export type ForgeField = {
  matches: number; wins: number; auto: number;
  buys: Split; plays: Split;
  /** Matches in which you played it, and how many of those you won. */
  playedMatches: number; playedWins: number;
  hits: number; blocks: number; damage: number; prevented: number;
  best: BestMatch | null;
  stamps: string[]; firstSeenAt: string; lastAt: string;
};
type ForgeCardRecord = { name: string; lines: Record<string, ForgeField> };
export type ForgeLedger = { v: 1; cards: Record<string, ForgeCardRecord>; recorded: string[] };
/** What one forged card did in one match. */
export type ForgeMatchLine = {
  uid: string; hash: string; name: string; won: boolean; auto: boolean;
  buys: Split; plays: Split; hits: number; blocks: number; damage: number; prevented: number;
};

type ForgeStamp = { id: string; label: string; ink: "ember" | "brass"; when: Record<string, number>; blurb: string };
export const FORGE_STAMPS = (stampsJson as unknown as { stamps: ForgeStamp[] }).stamps;

export const emptyLedger = (): ForgeLedger => ({ v: 1, cards: {}, recorded: [] });
const emptyField = (at: string): ForgeField => ({
  matches: 0, wins: 0, auto: 0, buys: { you: 0, them: 0 }, plays: { you: 0, them: 0 }, playedMatches: 0, playedWins: 0,
  hits: 0, blocks: 0, damage: 0, prevented: 0, best: null, stamps: [], firstSeenAt: at, lastAt: at,
});

// ---------- Rules editions ----------

type RulesSpec = { kind: string; zone?: string; power?: number; effects: { id: string; amount: number }[] };

/** FNV-1a, 32 bits, as 7 base-36 characters: short, stable and the same in Node and the browser. */
function fnv1a(text: string) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36).padStart(7, "0");
}

/** A card's rules edition: what it does (kind, zone, power, effects), not what it is called or looks like. */
export const rulesHash = (spec: RulesSpec) => fnv1a(JSON.stringify([spec.kind, spec.zone ?? null, spec.power ?? null, spec.effects.map((effect) => [effect.id, effect.amount])]));
export const designRulesHash = (design: ForgeDesign) => rulesHash(specOf(design));

// ---------- One match ----------

type CardCounters = { played?: number; hits?: number; blocks?: number; damageDealt?: number; damagePrevented?: number };
type SessionFacts = {
  setup: { table?: { customCards?: unknown[]; customCardPlacement?: "deck" | "market" } | null };
  decisions: readonly { kind: string; action?: { type: string; playerId: number; cardId?: string } }[];
  game: { events: readonly { type: string; [key: string]: unknown }[]; cardStats?: Map<string, CardCounters> };
};
/** `seats`: the seats that are yours (seat 0 on a Ladder auto-battle); `won`: whether your side won; `auto`: an auto-battle. */
type MatchSide = { seats: number[]; won: boolean; auto: boolean };

const PLAYS = new Set(["play-attack", "play-card", "practice"]);
/**
 * How many of the card's plays were yours. A forged card reaches a deck only by being bought, so when one side bought
 * every copy, every play was that side's. When both sides bought it, the plays are counted one by one: Attacks, Katas
 * and Defense Practice from your decisions, Reversals from your reversal attacks, Defenses from the attacks you met.
 */
function yourPlays(session: SessionFacts, catalogId: string, seats: number[], played: number, buys: Split) {
  if (buys.you && !buys.them) return played;
  if (buys.them && !buys.you) return 0;
  const yours = (seat: unknown) => seats.includes(Number(seat));
  const fromDecisions = session.decisions.filter((decision) => decision.kind === "action" && decision.action && PLAYS.has(decision.action.type) && yours(decision.action.playerId) && decision.action.cardId?.split("#")[0] === catalogId).length;
  const asReversal = session.game.events.filter((event) => event.type === "attack" && event.reversal === true && event.card === catalogId && yours(event.attacker)).length;
  const asDefense = session.game.events.filter((event) => event.type === "attack" && event.defense === catalogId && yours(event.defender)).length;
  return Math.min(played, fromDecisions + asReversal + asDefense);
}

/** What each of the Forge Five did in a finished match, by uid. Empty unless the table had them in its Market. */
export function forgeLinesFromSession(session: SessionFacts, side: MatchSide): Record<string, ForgeMatchLine> {
  if (!marketForged(session.setup.table as never)) return {};
  const lines: Record<string, ForgeMatchLine> = {};
  for (const spec of (session.setup.table?.customCards ?? []) as (RulesSpec & { catalogId: string; name: string })[]) {
    const uid = uidOfCatalogId(String(spec?.catalogId ?? ""));
    if (!uid) continue;
    const counters = session.game.cardStats?.get(spec.catalogId) ?? {};
    const purchases = session.game.events.filter((event) => event.type === "purchase" && event.card === spec.catalogId);
    const boughtByYou = purchases.filter((event) => side.seats.includes(Number(event.player))).length;
    const buys = { you: boughtByYou, them: purchases.length - boughtByYou };
    const played = Number(counters.played ?? 0);
    const playedByYou = yourPlays(session, spec.catalogId, side.seats, played, buys);
    lines[uid] = {
      uid, hash: rulesHash(spec), name: spec.name, won: side.won, auto: side.auto,
      buys,
      plays: { you: playedByYou, them: played - playedByYou },
      hits: Number(counters.hits ?? 0), blocks: Number(counters.blocks ?? 0),
      damage: Number(counters.damageDealt ?? 0), prevented: Number(counters.damagePrevented ?? 0),
    };
  }
  return lines;
}

// ---------- Recording ----------

const readCount = (field: ForgeField, key: string) => key.split(".").reduce<unknown>((value, part) => (value as Record<string, unknown> | undefined)?.[part], field);
/** Whether a record has reached every threshold of a stamp. */
export const stampEarned = (field: ForgeField, stamp: ForgeStamp) => Object.entries(stamp.when).every(([key, threshold]) => Number(readCount(field, key) ?? 0) >= threshold);

function addMatch(field: ForgeField, line: ForgeMatchLine, matchId: string, at: string): ForgeField {
  const youPlayed = line.plays.you > 0;
  const better = line.damage + line.prevented > (field.best ? field.best.damage + field.best.prevented : 0);
  const next: ForgeField = {
    ...field,
    matches: field.matches + 1, wins: field.wins + (line.won ? 1 : 0), auto: field.auto + (line.auto ? 1 : 0),
    buys: { you: field.buys.you + line.buys.you, them: field.buys.them + line.buys.them },
    plays: { you: field.plays.you + line.plays.you, them: field.plays.them + line.plays.them },
    playedMatches: field.playedMatches + (youPlayed ? 1 : 0), playedWins: field.playedWins + (youPlayed && line.won ? 1 : 0),
    hits: field.hits + line.hits, blocks: field.blocks + line.blocks, damage: field.damage + line.damage, prevented: field.prevented + line.prevented,
    best: better ? { damage: line.damage, prevented: line.prevented, won: line.won, matchId, at } : field.best,
    lastAt: at,
  };
  const fresh = FORGE_STAMPS.filter((stamp) => !next.stamps.includes(stamp.id) && stampEarned(next, stamp)).map((stamp) => stamp.id);
  return { ...next, stamps: [...next.stamps, ...fresh] };
}

export type AwardedStamp = { uid: string; name: string; stamp: ForgeStamp };

/**
 * Add one match's lines to the ledger, once per match id. Returns the ledger (unchanged when the match is already
 * recorded or had no forged cards) and the stamps this match earned.
 */
export function recordForgeLines(ledger: ForgeLedger, lines: Record<string, ForgeMatchLine>, matchId: string, at: string): { ledger: ForgeLedger; awarded: AwardedStamp[] } {
  const entries = Object.values(lines);
  if (!entries.length || ledger.recorded.includes(matchId)) return { ledger, awarded: [] };
  const cards = { ...ledger.cards };
  const awarded: AwardedStamp[] = [];
  for (const line of entries) {
    const record = cards[line.uid] ?? { name: line.name, lines: {} };
    const before = record.lines[line.hash] ?? emptyField(at);
    const after = addMatch(before, line, matchId, at);
    for (const id of after.stamps.filter((stamp) => !before.stamps.includes(stamp))) awarded.push({ uid: line.uid, name: line.name, stamp: FORGE_STAMPS.find((stamp) => stamp.id === id)! });
    cards[line.uid] = { name: line.name, lines: { ...record.lines, [line.hash]: after } };
  }
  return { ledger: { v: 1, cards, recorded: [...ledger.recorded, matchId].slice(-REMEMBERED_MATCHES) }, awarded };
}

/** Forget a card's record (its design was removed for good). */
export function forgetCard(ledger: ForgeLedger, uid: string): ForgeLedger {
  if (!ledger.cards[uid]) return ledger;
  const { [uid]: _gone, ...cards } = ledger.cards;
  return { ...ledger, cards };
}

// ---------- Reading ----------

/** The record of a card's current rules edition ("since the last edit"), or null before its first match. */
export const currentField = (ledger: ForgeLedger, uid: string, design: ForgeDesign): ForgeField | null => ledger.cards[uid]?.lines[designRulesHash(design)] ?? null;

/** Every rules edition of a card added up ("all editions"), or null before its first match. */
export function allEditions(ledger: ForgeLedger, uid: string): ForgeField | null {
  const fields = Object.values(ledger.cards[uid]?.lines ?? {});
  if (!fields.length) return null;
  return fields.reduce((total, field) => ({
    matches: total.matches + field.matches, wins: total.wins + field.wins, auto: total.auto + field.auto,
    buys: { you: total.buys.you + field.buys.you, them: total.buys.them + field.buys.them },
    plays: { you: total.plays.you + field.plays.you, them: total.plays.them + field.plays.them },
    playedMatches: total.playedMatches + field.playedMatches, playedWins: total.playedWins + field.playedWins,
    hits: total.hits + field.hits, blocks: total.blocks + field.blocks, damage: total.damage + field.damage, prevented: total.prevented + field.prevented,
    best: [total.best, field.best].filter((best): best is BestMatch => Boolean(best)).sort((left, right) => right.damage + right.prevented - (left.damage + left.prevented))[0] ?? null,
    stamps: [...new Set([...total.stamps, ...field.stamps])],
    firstSeenAt: total.firstSeenAt < field.firstSeenAt ? total.firstSeenAt : field.firstSeenAt,
    lastAt: total.lastAt > field.lastAt ? total.lastAt : field.lastAt,
  }));
}

/** How many rules editions a card has played under. */
export const editionCount = (ledger: ForgeLedger, uid: string) => Object.keys(ledger.cards[uid]?.lines ?? {}).length;

/** The stamps a card has earned in any edition, in the order the data lists them. */
export function earnedStamps(field: ForgeField | null): ForgeStamp[] {
  return field ? FORGE_STAMPS.filter((stamp) => field.stamps.includes(stamp.id)) : [];
}

const plural = (count: number, word: string, many = `${word}s`) => `${count} ${count === 1 ? word : many}`;
/** The binder card's strip: "12 matches · bought 7 (you 4) · played 9 · won 6 of 9 when played". */
export function fieldStrip(field: ForgeField | null): string {
  if (!field) return "Not in a match yet";
  const bought = field.buys.you + field.buys.them;
  return [plural(field.matches, "match", "matches"), `bought ${bought} (you ${field.buys.you})`, `played ${field.plays.you + field.plays.them}`, field.playedMatches ? `won ${field.playedWins} of ${field.playedMatches} when played` : null].filter(Boolean).join(" · ");
}

/** "twice", "3 times". */
const times = (count: number) => count === 1 ? "once" : count === 2 ? "twice" : `${count} times`;

/** What a card did, as a clause: "dealt 4 damage", "blocked 2 Attacks", "was played twice", or "". */
function didClause(line: ForgeMatchLine) {
  if (line.damage > 0) return `dealt ${line.damage} damage`;
  if (line.blocks > 0) return `blocked ${plural(line.blocks, "Attack")}`;
  if (line.prevented > 0) return `stopped ${line.prevented} damage`;
  const plays = line.plays.you + line.plays.them;
  return plays ? `was played ${times(plays)}` : "";
}
function boughtClause(line: ForgeMatchLine) {
  const { you, them } = line.buys;
  if (you && them) return `you both bought ${line.name}`;
  if (them) return `they bought your ${line.name}${them > 1 ? ` ${times(them)}` : ""}`;
  if (you) return `you bought ${line.name}${you > 1 ? ` ${times(you)}` : ""}`;
  return "";
}

/** The payroll receipt's line: "Forge Five on the mat: they bought your Stapler Parry and it blocked 6 Attacks; Jab sat in the Market." */
export function forgeReceiptSentence(lines: ForgeMatchLine[]): string {
  if (!lines.length) return "";
  const clauses = lines.map((line) => {
    const bought = boughtClause(line);
    const did = didClause(line);
    if (!bought) return `${line.name} sat in the Market`;
    return did ? `${bought} and it ${did}` : bought;
  });
  return `Forge Five on the mat: ${clauses.join("; ")}`;
}

// ---------- Storage ----------

type StorageLike = Pick<Storage, "getItem" | "setItem">;

/** A stored ledger, cleaned; an empty one when there is none or it is broken. Never throws. */
export const ledgerRecord = defineRecord<ForgeLedger>({ label: "Card Forge ledger",
  key: STORAGE_PREFIX + LEDGER_KEY,
  version: 1,
  parse: (value) => {
    const raw = value as { v?: unknown; cards?: unknown; recorded?: unknown } | null;
    if (raw?.v !== 1 || typeof raw.cards !== "object" || !raw.cards) return null;
    return { v: 1, cards: raw.cards as ForgeLedger["cards"], recorded: Array.isArray(raw.recorded) ? raw.recorded.filter((id: unknown): id is string => typeof id === "string").slice(-REMEMBERED_MATCHES) : [] };
  },
  empty: emptyLedger,
});

export const readLedgerFrom = (storage: StorageLike | null): ForgeLedger => ledgerRecord.read(storage);

/** Write the ledger; `ok: false` when the browser would not keep it. */
export const writeLedgerTo = (storage: StorageLike | null, ledger: ForgeLedger): { ok: boolean } => ({ ok: ledgerRecord.write(ledger, storage) });
