// What the rest of the site shows about Story Mode (Home, the Desk, Play, Today) without loading Story Mode: the run in
// progress, read from the Saga save's small snapshot (app/story/story-store.ts snapshotOf). Pure `sagaStatusFrom` for tests.
import { saveStorage } from "../platform/save-store.ts";
import { softFailure } from "../platform/soft-failure.ts";
import { asObject } from "../platform/save-record.ts";
import { savedStoryRun } from "./story-run-save.ts";
import { runArcLive } from "./story-live.ts";

import { saveKey } from "../platform/save-manifest.ts";
const SAGA_RECORD = saveKey("paper-fu-story-saga-v1");

export type SagaStatus = {
  /** The chapter run on the board (a Night Shift included), as of its last saved step; null when none is. */
  active: { chapterId: string; night: boolean; lap: number; hp: number; maxHp: number; level: number; fighterId: string | null } | null;
};

const NONE: SagaStatus = { active: null };
const count = (value: unknown) => (Number.isFinite(Number(value)) ? Number(value) : 0);

/** Status from the Saga save's stored text; `live` says whether a run's arc is playable (story-live.ts by default). */
export function sagaStatusFrom(raw: string | null, live: (arcId: unknown) => boolean = runArcLive): SagaStatus {
  try {
    const run = JSON.parse(raw ?? "null")?.run;
    // A run in a case now coming soon is closed when Story Mode opens: nothing offers to continue it.
    if (!run || typeof run.chapterId !== "string" || !live(run.arcId)) return NONE;
    // A run saved before snapshots existed still reads as on the board: lap 1, level 1, no lead on file.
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

const shiftDate = (value: unknown) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;

/** Read only the save headers for the desk and recovery links, without loading the campaign. */
function savedStoryState() {
  let saved: Record<string, unknown> | null = null;
  try { saved = asObject(JSON.parse(saveStorage.getItem(SAGA_RECORD) ?? "null")); }
  catch (error) { softFailure("saga-status", error); }
  // Runs in a case now coming soon are left out: Story Mode closes them when it opens.
  const live = (run: ReturnType<typeof savedStoryRun>) => (run && runArcLive((run as { arcId?: unknown }).arcId) ? run : null);
  const active = live(savedStoryRun(saved?.run));
  const parked = live(savedStoryRun(saved?.parkedRun));
  const activeNight = shiftDate(active?.night);
  const archive = asObject(saved?.nights)?.archive;
  const filed = new Set(Array.isArray(archive) ? archive.map((entry) => shiftDate(asObject(entry)?.day)) : []);
  const resumable = new Set<string>();
  for (const date of [activeNight, shiftDate(parked?.night)]) {
    if (date && !filed.has(date)) resumable.add(date);
  }
  // As readSaga (story-store.ts) does, a parked night filed under another day's key is dropped; a filed night is done.
  for (const [day, run] of Object.entries(asObject(saved?.parkedNights) ?? {})) {
    const date = shiftDate(live(savedStoryRun(run))?.night);
    if (date && date === day && !filed.has(date)) resumable.add(date);
  }
  return { active, parked, activeNight, filed, resumable };
}

export function readSavedNightStatus(day: string) {
  const { filed, resumable } = savedStoryState();
  return { filedToday: filed.has(day), resumable: resumable.size };
}

export function readStoryRecovery() {
  const { active, parked, activeNight, resumable } = savedStoryState();
  return {
    board: active ? (activeNight ? "night" : "chapter") : null,
    // An arc run is parked only behind a Night Shift on the board (story-store.ts startNight).
    parkedChapter: Boolean(activeNight && parked && !parked.night),
    // The night on the board is not a saved one, so it does not count as a shift to find.
    parkedShift: resumable.size > (activeNight && resumable.has(activeNight) ? 1 : 0),
  };
}

/** The run's short line ("Lap 2 · 31/37 HP"), for a card's caption. */
export const sagaRunLine = (active: NonNullable<SagaStatus["active"]>) => `${active.night ? "Night Shift · " : ""}Lap ${active.lap} · ${active.hp}/${active.maxHp} HP`;
