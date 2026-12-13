// What the rest of the site shows about Story Mode (Home, the Desk, Play, Today) without loading Story Mode: the run in
// progress, read from the Saga save's small snapshot (app/story/story-store.ts snapshotOf). Pure `sagaStatusFrom` for tests.
import { saveStorage } from "../platform/save-store.ts";
import { softFailure } from "../platform/soft-failure.ts";

import { saveKey } from "../platform/save-manifest.ts";
const SAGA_RECORD = saveKey("paper-fu-story-saga-v1");

export type SagaStatus = {
  /** The chapter run on the board (a Night Shift included), as of its last saved step; null when none is. */
  active: { chapterId: string; night: boolean; lap: number; hp: number; maxHp: number; level: number; fighterId: string | null } | null;
};

const NONE: SagaStatus = { active: null };
const count = (value: unknown) => (Number.isFinite(Number(value)) ? Number(value) : 0);

/** Status from the Saga save's stored text. */
export function sagaStatusFrom(raw: string | null): SagaStatus {
  try {
    const run = JSON.parse(raw ?? "null")?.run;
    if (!run || typeof run.chapterId !== "string") return NONE;
    const snap = run.snapshot ?? {};
    return { active: {
      chapterId: run.chapterId, night: Boolean(run.night), lap: count(snap.lap) || 1, hp: count(snap.hp), maxHp: count(snap.maxHp), level: count(snap.level) || 1,
      fighterId: typeof snap.fighterId === "string" ? snap.fighterId : null,
    } };
  } catch (error) {
    softFailure("saga-status", error);
    return NONE;
  }
}

/** This device's Story Mode status. */
export const sagaStatus = (): SagaStatus => { try { return sagaStatusFrom(saveStorage.getItem(SAGA_RECORD)); } catch { /* storage blocked: no run to show */ return NONE; } };

/** The run's short line ("Lap 2 · 31/37 HP"), for a card's caption. */
export const sagaRunLine = (active: NonNullable<SagaStatus["active"]>) => `${active.night ? "Night Shift · " : ""}Lap ${active.lap} · ${active.hp}/${active.maxHp} HP`;
