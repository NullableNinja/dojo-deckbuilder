// Personnel Files: a record per fighter you have played on this device (matches, wins, damage, biggest hit,
// fastest win, favourite cards) and the mastery seals it earns. The reducer is pure; the store is localStorage.
import { useSyncExternalStore } from "react";
import type { EngineEvent, SavedSession } from "./engine-session.ts";

export type FighterRecord = { matches: number; wins: number; damage: number; biggest: number; fastestWin: number | null; cards: Record<string, number>; lastPlayed: string };
export type Personnel = { version: 1; fighters: Record<string, FighterRecord>; filed: string[] };
export type Seal = { id: "bronze" | "silver" | "gold"; name: string; need: string; earned: boolean; progress: number };

export const emptyPersonnel = (): Personnel => ({ version: 1, fighters: {}, filed: [] });
const blank = (): FighterRecord => ({ matches: 0, wins: 0, damage: 0, biggest: 0, fastestWin: null, cards: {}, lastPlayed: "" });

/** Adds one finished match (setup + decisions + its events) to the record of the seat's fighter. Files each match once. */
export function fileMatch(personnel: Personnel, input: { id: string; saved: SavedSession; events: EngineEvent[]; winner: number | null; rounds: number; seat: number; at: string }): Personnel {
  if (personnel.filed.includes(input.id)) return personnel;
  const fighter = input.saved.setup.rosters?.[input.seat]?.[0] ?? input.saved.setup.fighters[input.seat];
  if (!fighter) return personnel;
  const record = { ...blank(), ...personnel.fighters[fighter], cards: { ...personnel.fighters[fighter]?.cards } };
  const won = input.winner === input.seat;
  let damage = 0; let biggest = 0;
  for (const event of input.events) if (event.type === "attack" && event.attacker === input.seat) { const amount = Math.max(0, Number(event.damage) || 0); damage += amount; biggest = Math.max(biggest, amount); }
  for (const decision of input.saved.decisions) {
    if (decision.kind !== "action" || decision.action.playerId !== input.seat || !decision.action.cardId) continue;
    if (decision.action.type !== "play-attack" && decision.action.type !== "play-card") continue;
    const catalogId = decision.action.cardId.split("#")[0];
    if (!catalogId.startsWith("DDB-STA-")) record.cards[catalogId] = (record.cards[catalogId] ?? 0) + 1;
  }
  record.matches += 1;
  if (won) { record.wins += 1; record.fastestWin = record.fastestWin === null ? input.rounds : Math.min(record.fastestWin, input.rounds); }
  record.damage += damage;
  record.biggest = Math.max(record.biggest, biggest);
  record.lastPlayed = input.at;
  return { version: 1, fighters: { ...personnel.fighters, [fighter]: record }, filed: [...personnel.filed, input.id].slice(-400) };
}

/** Bronze: play 3 matches. Silver: win 5. Gold: win 12 and win once inside 6 rounds. */
export function sealsFor(record: FighterRecord | undefined): Seal[] {
  const r = record ?? blank();
  return [
    { id: "bronze", name: "Bronze Seal", need: "Play 3 matches", earned: r.matches >= 3, progress: Math.min(1, r.matches / 3) },
    { id: "silver", name: "Silver Seal", need: "Win 5 matches", earned: r.wins >= 5, progress: Math.min(1, r.wins / 5) },
    { id: "gold", name: "Gold Seal", need: "Win 12 matches, one of them inside 6 rounds", earned: r.wins >= 12 && r.fastestWin !== null && r.fastestWin <= 6, progress: Math.min(1, (Math.min(r.wins, 12) + (r.fastestWin !== null && r.fastestWin <= 6 ? 1 : 0)) / 13) },
  ];
}

/** The title a fighter's highest seal grants. */
export const sealTitle = (name: string, seals: Seal[]) => {
  const top = [...seals].reverse().find((seal) => seal.earned);
  return top ? `${top.id === "gold" ? "Master" : top.id === "silver" ? "Senior" : "Junior"} Specialist, ${name}` : null;
};

export const favouriteCards = (record: FighterRecord | undefined, count = 3) => Object.entries(record?.cards ?? {}).sort((a, b) => b[1] - a[1]).slice(0, count);

// ---------- Store ----------
const KEY = "paper-fu-personnel-v1";
const listeners = new Set<() => void>();
let cached: Personnel | null = null;

export function readPersonnel(): Personnel {
  if (cached) return cached;
  try { const parsed = JSON.parse(window.localStorage.getItem(KEY) ?? "null"); cached = parsed?.version === 1 ? parsed : emptyPersonnel(); } catch { cached = emptyPersonnel(); }
  return cached!;
}

export function recordPersonnel(input: Parameters<typeof fileMatch>[1]) {
  const before = readPersonnel();
  const next = fileMatch(before, input);
  if (next === before) return;
  cached = next;
  try { window.localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage blocked */ }
  queueMicrotask(() => { for (const listener of listeners) listener(); });
}

export function usePersonnel() {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, readPersonnel, emptyPersonnel);
}
