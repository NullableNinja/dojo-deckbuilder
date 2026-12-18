// The level-up ceremony waits until the player has left the result (owner, Dec 12: "Promoted line OK"). On the result a
// level-up is one "Promoted" line on the receipt; the full ceremony (the brass seal, the rewards, new fighters unmasked)
// plays once the shell is quiet again, on whatever page the player went to (app/collection/deferred-ceremony-mount.tsx), and
// never over the result. This file is the bookkeeping, framework-free so node tests read it.
import type { Payroll, Reward } from "../career/career.ts";

import { saveKey } from "../platform/save-manifest.ts";
import { defineRecord } from "../platform/save-record.ts";
type CeremonyUnlock = { catalogId: string; kind: "fighter" | "boss" };
export type PendingCeremony = { level: number; rewards: Reward[]; unlocks: CeremonyUnlock[] };

/** The ceremony a payroll owes: its new level, that level's rewards and any fighters it unmasks. Null without a level-up. */
export function ceremonyOf(payroll: Pick<Payroll, "levelBefore" | "levelAfter" | "levels" | "unlocked"> | null | undefined): PendingCeremony | null {
  if (!payroll || payroll.levelAfter <= payroll.levelBefore) return null;
  const rewards = payroll.levels.filter((entry) => !entry.quarter).flatMap((entry) => entry.rewards);
  const unlocks: CeremonyUnlock[] = [
    ...payroll.unlocked.characters.map((catalogId) => ({ catalogId, kind: "fighter" as const })),
    ...payroll.unlocked.bosses.map((catalogId) => ({ catalogId, kind: "boss" as const })),
  ];
  return { level: payroll.levelAfter, rewards, unlocks };
}

/** Two ceremonies owed at once (two level-ups before the player left the mat) play as one, at the higher level. */
export function mergeCeremonies(owed: PendingCeremony | null, next: PendingCeremony | null): PendingCeremony | null {
  if (!owed) return next;
  if (!next) return owed;
  const seen = new Set(owed.unlocks.map((unlock) => unlock.catalogId));
  return { level: Math.max(owed.level, next.level), rewards: [...owed.rewards, ...next.rewards], unlocks: [...owed.unlocks, ...next.unlocks.filter((unlock) => !seen.has(unlock.catalogId))] };
}

type Storage = { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void };
export const owedRecord = defineRecord<PendingCeremony | null>({ label: "ceremony record",
  key: saveKey("paper-fu-ceremony-owed-v1"),
  version: 1,
  parse: (raw) => {
    const value = raw as PendingCeremony | null;
    return value && typeof value.level === "number" && Array.isArray(value.rewards) && Array.isArray(value.unlocks) ? value : null;
  },
  empty: () => null,
});
/** The highest level whose ceremony was already owed, so a result shown twice (a remount) never queues it twice. */
export const owedLevelRecord = defineRecord<number>({ label: "ceremony level record", key: saveKey("paper-fu-ceremony-level-v1"), version: 1, deserialize: Number, serialize: String, parse: (level) => Number(level) || 0, empty: () => 0 });

const session = (): Storage | null => { try { return globalThis.sessionStorage ?? null; } catch { /* storage blocked or the record unreadable: use the fallback */ return null; } };
let memory: PendingCeremony | null = null;
let memoryLevel = 0;
const listeners = new Set<() => void>();

/** The last stored ceremony read, kept while its text is unchanged: the shell reads it as a useSyncExternalStore
 * snapshot, which must be the same object on every read or React re-renders until it gives up. */
let lastRead: { raw: string | null; value: PendingCeremony | null } = { raw: null, value: null };
function read(storage: Storage | null): PendingCeremony | null {
  const raw = owedRecord.raw(storage);
  if (raw !== lastRead.raw) lastRead = { raw, value: owedRecord.fromText(raw) };
  return lastRead.value;
}

/** The ceremony owed now, if any. */
export const owedCeremony = (storage: Storage | null = session()): PendingCeremony | null => memory ?? read(storage);

/** Owe the ceremony of a payroll shown on a result. A level already owed (or played) is not owed again. */
export function oweCeremony(payroll: Parameters<typeof ceremonyOf>[0], storage: Storage | null = session()) {
  const next = ceremonyOf(payroll);
  if (!next) return;
  let owedLevel = memoryLevel;
  owedLevel = Math.max(owedLevel, owedLevelRecord.read(storage));
  if (next.level <= owedLevel) return;
  memory = mergeCeremonies(owedCeremony(storage), next);
  memoryLevel = next.level;
  if (owedRecord.write(memory, storage)) owedLevelRecord.write(next.level, storage); // false when blocked: kept for this visit
  for (const listener of [...listeners]) listener();
}

/** The ceremony has played: nothing is owed any more. */
export function settleCeremony(storage: Storage | null = session()) {
  memory = null;
  owedRecord.clear(storage); // false when blocked
  for (const listener of [...listeners]) listener();
}

export function subscribeCeremony(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** For tests: forget what this visit remembers. */
export function resetCeremonyMemory() { memory = null; memoryLevel = 0; }
