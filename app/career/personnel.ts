// Personnel Files: a record per fighter you have played on this device (matches, wins, damage, biggest hit,
// fastest win, favourite cards) and the mastery seals it earns. The reducer is pure; the store is localStorage.
import { useSyncExternalStore } from "react";
import type { EngineEvent, SavedSession } from "../mat/engine-session.ts";
import { forgedCardIds } from "../forge/forge-table-ids.ts";
import type { PersonnelFiling } from "./personnel-filing.ts";
import { asObject, defineRecord } from "../platform/save-record.ts";
import { editionOf } from "../play/editions.ts";
import { usageKey } from "../../engine/economy/card-stamps.mjs";

import { saveKey } from "../platform/save-manifest.ts";
import { careerStore, type CareerStore } from "./career.ts";
/** `cards`: plays per card, keyed as card stamps are (engine/economy/card-stamps.mjs usageKey: "SP:<id>" for a Second Printing
 * match, which reuses First Printing catalog IDs for different cards). `payGrade`: the highest Pay Grade this fighter has
 * cleared on the Corporate Ladder (engine/ladder/pay-grades.mjs), 0 for none (added in version 2). */
export type FighterRecord = { matches: number; wins: number; damage: number; biggest: number; fastestWin: number | null; cards: Record<string, number>; lastPlayed: string; payGrade: number };
export type Personnel = { version: 2; fighters: Record<string, FighterRecord>; filed: string[] };
/** `toGo`: what is left, as the player would do it ("play 2 more matches"); empty once earned. */
export type Seal = { id: "bronze" | "silver" | "gold"; name: string; need: string; earned: boolean; progress: number; toGo: string };

const matchesWord = (count: number) => `${count} more ${count === 1 ? "match" : "matches"}`;
/** The Gold Seal's remainder: the wins still to go and, if none came inside 6 rounds yet, one that does. */
function goldToGo(wins: number, fastWin: boolean) {
  if (wins > 0 && !fastWin) return `win ${matchesWord(wins)}, one of them inside 6 rounds`;
  if (wins > 0) return `win ${matchesWord(wins)}`;
  return fastWin ? "" : "win a match inside 6 rounds";
}

export const emptyPersonnel = (): Personnel => ({ version: 2, fighters: {}, filed: [] });
/** A stored grade read safely: a whole number, 0 when missing or unreadable. The grade rules themselves live in
 * engine/ladder/pay-grades.mjs, kept out of this file because the shell loads it on first paint. */
const gradeOf = (value: unknown) => Math.max(0, Math.floor(Number(value)) || 0);
const blank = (): FighterRecord => ({ matches: 0, wins: 0, damage: 0, biggest: 0, fastestWin: null, cards: {}, lastPlayed: "", payGrade: 0 });

/**
 * A stored Personnel record in the current shape. Version 1 (before Pay Grades) gains `payGrade: 0` on every fighter and
 * keeps everything else as it was; version 2 is read as is; anything else starts clean. The storage key never changes.
 */
export function migratePersonnel(raw: unknown): Personnel {
  const stored = raw as { version?: unknown; fighters?: Record<string, Partial<FighterRecord>>; filed?: string[] } | null;
  if (stored?.version !== 1 && stored?.version !== 2) return emptyPersonnel();
  const fighters = Object.fromEntries(Object.entries(stored.fighters ?? {}).map(([id, record]) => [id, { ...blank(), ...record, payGrade: gradeOf(record.payGrade) }]));
  return { version: 2, fighters, filed: [...(stored.filed ?? [])] };
}

/** Files a cleared Pay Grade: the fighter's record keeps the highest grade cleared. Unchanged when it is no higher. */
export function filePayGrade(personnel: Personnel, fighterId: string, grade: number): Personnel {
  const cleared = gradeOf(grade);
  const record = personnel.fighters[fighterId];
  if (!fighterId || cleared <= (record?.payGrade ?? 0)) return personnel;
  return { ...personnel, fighters: { ...personnel.fighters, [fighterId]: { ...blank(), ...record, payGrade: cleared } } };
}

type MatchInput = { id: string; saved: SavedSession; events: EngineEvent[]; winner: number | null; rounds: number; seat: number; at: string; continues?: true };
/** A fighter's record either side of one filed match (`before` absent for their first): what a reel's payoff reads. */
export type SealStep = { fighter: string; before: FighterRecord | undefined; after: FighterRecord };

const fighterOf = (input: Pick<MatchInput, "saved" | "seat">): string | undefined => input.saved.setup.rosters?.[input.seat]?.[0] ?? input.saved.setup.fighters[input.seat];

/** Adds one finished match (setup + decisions + its events) to the record of the seat's fighter. Files each match once. */
export function fileMatch(personnel: Personnel, input: MatchInput): Personnel {
  if (personnel.filed.includes(input.id)) return personnel;
  const fighter = fighterOf(input);
  if (!fighter) return personnel;
  const record = { ...blank(), ...personnel.fighters[fighter], cards: { ...personnel.fighters[fighter]?.cards } };
  const won = input.winner === input.seat;
  let damage = 0; let biggest = 0;
  const forged = forgedCardIds(input.saved.setup.table);
  const edition = editionOf(input.saved.setup);
  for (const event of input.events) if (event.type === "attack" && event.attacker === input.seat) { const amount = Math.max(0, Number(event.damage) || 0); damage += amount; biggest = Math.max(biggest, amount); }
  for (const decision of input.saved.decisions) {
    if (decision.kind !== "action" || decision.action.playerId !== input.seat || !decision.action.cardId) continue;
    if (decision.action.type !== "play-attack" && decision.action.type !== "play-card") continue;
    const catalogId = decision.action.cardId.split("#")[0];
    // Starter cards and the table's forged cards (the Forge Five, a Forge test match) are not favourites to file.
    if (!catalogId.startsWith("DDB-STA-") && !forged.has(catalogId)) { const key = usageKey(catalogId, edition); record.cards[key] = (record.cards[key] ?? 0) + 1; }
  }
  // A match going on from a knockout already filed (a Spare Uniform retry) is the same match: no second match played,
  // and its rounds started mid-fight, so it is no fast win; its win still counts.
  if (!input.continues) record.matches += 1;
  if (won) record.wins += 1;
  if (won && !input.continues) record.fastestWin = record.fastestWin === null ? input.rounds : Math.min(record.fastestWin, input.rounds);
  record.damage += damage;
  record.biggest = Math.max(record.biggest, biggest);
  record.lastPlayed = input.at;
  return { version: 2, fighters: { ...personnel.fighters, [fighter]: record }, filed: [...personnel.filed, input.id].slice(-400) };
}

/** Bronze: play 3 matches. Silver: win 5. Gold: win 12 and win once inside 6 rounds. */
export function sealsFor(record: FighterRecord | undefined): Seal[] {
  const r = record ?? blank();
  const fastWin = r.fastestWin !== null && r.fastestWin <= 6;
  return [
    { id: "bronze", name: "Bronze Seal", need: "Play 3 matches", earned: r.matches >= 3, progress: Math.min(1, r.matches / 3), toGo: r.matches >= 3 ? "" : `play ${matchesWord(3 - r.matches)}` },
    { id: "silver", name: "Silver Seal", need: "Win 5 matches", earned: r.wins >= 5, progress: Math.min(1, r.wins / 5), toGo: r.wins >= 5 ? "" : `win ${matchesWord(5 - r.wins)}` },
    { id: "gold", name: "Gold Seal", need: "Win 12 matches, one of them inside 6 rounds", earned: r.wins >= 12 && fastWin, progress: Math.min(1, (Math.min(r.wins, 12) + (fastWin ? 1 : 0)) / 13), toGo: goldToGo(Math.max(0, 12 - r.wins), fastWin) },
  ];
}

/** The played files nearest their next unearned seal, nearest first (the Seals tab's list, and the Files tab's link to it). */
export function closestToSeal(personnel: Personnel, fighterIds: readonly string[], limit = 8): { id: string; next: Seal }[] {
  return fighterIds.flatMap((id) => {
    const record = personnel.fighters[id];
    const next = record?.matches ? sealsFor(record).find((seal) => !seal.earned) : undefined;
    return next ? [{ id, next }] : [];
  }).sort((a, b) => b.next.progress - a.next.progress).slice(0, limit);
}

/** The title a fighter's highest seal grants. */
export const sealTitle = (name: string, seals: Seal[]) => {
  const top = [...seals].reverse().find((seal) => seal.earned);
  return top ? `${top.id === "gold" ? "Master" : top.id === "silver" ? "Senior" : "Junior"} Specialist, ${name}` : null;
};

export const favouriteCards = (record: FighterRecord | undefined, count = 3) => Object.entries(record?.cards ?? {}).sort((a, b) => b[1] - a[1]).slice(0, count);

// ---------- Store ----------
const KEY = saveKey("paper-fu-personnel-v1");
const listeners = new Set<() => void>();
let cached: Personnel | null = null;

const personnelRecord = defineRecord<Personnel>({ label: "Personnel File record", key: KEY, version: 2, parse: migratePersonnel, empty: emptyPersonnel, readable: (text) => [1, 2].includes(asObject(JSON.parse(text))?.version as number) });

export function readPersonnel(): Personnel {
  cached ??= personnelRecord.read();
  return cached;
}

function writePersonnel(before: Personnel, next: Personnel) {
  if (next === before) return;
  cached = next;
  personnelRecord.write(next);
  queueMicrotask(() => { for (const listener of listeners) listener(); });
}

/** The step one match makes in its fighter's record; null when it files nothing (already filed, or no fighter). */
export function sealStepOf(before: Personnel, after: Personnel, input: Pick<MatchInput, "saved" | "seat">): SealStep | null {
  const fighter = after === before ? undefined : fighterOf(input);
  return fighter && after.fighters[fighter] ? { fighter, before: before.fighters[fighter], after: after.fighters[fighter] } : null;
}

/** Files one match, and returns the step it made in the fighter's record (null when it filed nothing). */
export function recordPersonnel(input: MatchInput): SealStep | null {
  const before = readPersonnel();
  const after = fileMatch(before, input);
  writePersonnel(before, after);
  return sealStepOf(before, after, input);
}

/** The step filing this match would make now, with nothing written: a payoff shown before the match files (the Ladder). */
export function previewSealStep(input: MatchInput): SealStep | null {
  const before = readPersonnel();
  return sealStepOf(before, fileMatch(before, input), input);
}

/** Files a match built by personnelFiling (a Story bout Auto played: Watch, Brief, Quick-file); nothing for null. */
export function recordFiling(filing: PersonnelFiling | null, at = new Date().toISOString()): SealStep | null {
  return filing ? recordPersonnel({ ...filing, at }) : null;
}

/** The idea pay rule for a first clear (content/packs.json earnRules.ideas "pay-grades": Merit per grade unit). */
export const PAY_GRADES_RULE = "pay-grades";
/** One receipt per fighter and grade, so each grade's first clear is paid once, even if it is filed again. */
export const payGradeReceiptId = (fighterId: string, grade: number) => `pay-grade:${fighterId}:${grade}`;

/**
 * Pays a fighter's first clear of `grade` through the reward door for idea pay (careerStore.fileIdeaPay): the rule's
 * grants once per grade unit, so a higher grade pays more. Nothing while the rule is off.
 */
export function payFirstClear(fighterId: string, grade: number, door: Pick<CareerStore, "fileIdeaPay"> = careerStore) {
  return door.fileIdeaPay(PAY_GRADES_RULE, payGradeReceiptId(fighterId, grade), { units: grade });
}

/**
 * Files the Pay Grade a finished Ladder run cleared (engine/ladder/pay-grades.mjs clearedGrade); nothing when it cleared
 * none. A grade higher than the fighter had cleared is a first clear, and is paid.
 */
export function recordPayGrade(fighterId: string, grade: number, door: Pick<CareerStore, "fileIdeaPay"> = careerStore) {
  const before = readPersonnel();
  const after = filePayGrade(before, fighterId, grade);
  writePersonnel(before, after);
  if (after !== before) payFirstClear(fighterId, after.fighters[fighterId].payGrade, door);
}

export function usePersonnel() {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, readPersonnel, emptyPersonnel);
}
