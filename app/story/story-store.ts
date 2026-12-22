// The Saga save in the browser (framework §8.3): one record, through the storage adapter, holding the Saga (engine/story/saga.mjs) and the
// chapter run in progress as seed + action log, with the carry it started from and a small snapshot for the Continue
// line. Every write is based on the stored revision and bumps it, so a stale tab cannot overwrite a newer save. A bout
// sent to the mat is remembered by its key until its result is filed, so a reload mid-bout loses nothing.
// Framework-free (Storage is passed in), so Node tests run it. No rules here: replay, results and grants are the engine's.
import {
  ARCHIVE_KEY, SAGA_KEY, SAGA_VERSION, V1_BACKUP_KEY, V1_KEY, alignArcs, applyRenames, carryChapterWins, carryFor, chooseKeepsake, emptyArchive, emptySaga, mergeArchive, migrateV1, parseSaga, pendingHandoff,
  reassignRun, recordChapterResult, takeHandoff,
} from "../../engine/story/saga.mjs";
import { createChapterRun, replay, runReceipt } from "../../engine/story/chapter-run.mjs";
import { livingDojoNodesOf } from "../../engine/story/package.mjs";
import { assertLive, closeComingSoonRuns } from "../../engine/story/availability.mjs";
import type { RunAction, RunEnv, RunState } from "./story-view.ts";
import { saveStorage } from "../platform/save-store.ts";
import { activeEventSets } from "../../engine/story/event-sets.mjs";
import { fileNight, nightShiftFor } from "../../engine/story/night-shift.mjs";
import { softFailure } from "../platform/soft-failure.ts";
import { isJsonObject, registerReadable, writeGuarded } from "../platform/unreadable-saves.ts";
import type { BoutMerit } from "../result/finished-bouts.ts";
import type { SceneCheckpoint } from "./scene-playback.ts";
import { savedStoryRun } from "./story-run-save.ts";

import { saveKey } from "../platform/save-manifest.ts";
/** A local date as "YYYY-MM-DD". */
const localDay = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

/* eslint-disable @typescript-eslint/no-explicit-any */
type BoutHow = "hand" | "watched";
/** A bout handed to the mat: its key (the run's identity and the action it waits on) and how it is being played. */
type BoutOut = { key: string; how: BoutHow };
/** What the Continue line shows without replaying the run. */
/** What Home shows of a run without replaying it (app/story/story-status.ts); `fighterId` is absent in saves before the v1 boards retired. */
type RunSnapshot = { lap: number; hp: number; maxHp: number; level: number; peg: string; fighterId?: string };
export type SagaRun = {
  arcId: string; chapterId: string; seed: number; actions: RunAction[];
  /** What the Saga carried in when the run began (createChapterRun `carry`), so a replay deals the same chapter. */
  carry: Record<string, unknown>;
  snapshot: RunSnapshot | null;
  bout: BoutOut | null;
  /** In-scene cursor, separate from the engine's deterministic board action log. */
  scene?: SceneCheckpoint;
  /** A Night Shift run: its day. It files into the Night Shift archive, never into the arcs (no stars, no World Changes). */
  night?: string;
};
export type Saga = ReturnType<typeof emptySaga> & { run: SagaRun | null; parkedRun: SagaRun | null; parkedNights: Record<string, SagaRun> };
type Grant = { key: string; rewards: { kind: string; id?: string; amount?: number; for?: string }[] };

/** The calls the Saga save needs: the storage adapter (app/platform/save-store.ts) in the browser, a test hands in its own. */
type SagaStore = Pick<Storage, "getItem" | "setItem">;

const isRun = (run: unknown): run is SagaRun => savedStoryRun(run) !== null;

function readRun(run: unknown): SagaRun | null {
  if (!isRun(run)) return null;
  const bout = run.bout?.key === boutKey(run) && (run.bout.how === "hand" || run.bout.how === "watched") ? run.bout : null;
  return { ...run, carry: run.carry ?? {}, snapshot: run.snapshot ?? null, bout };
}

/**
 * Whether a stored Saga text reads whole on this build: it parses, its version is this build's, and its run and parked
 * runs (when it has them) read too. A Saga that doesn't is kept aside before the next write (app/platform/unreadable-saves.ts).
 */
function sagaReadable(text: string): boolean {
  try {
    const saved = JSON.parse(text);
    if (!saved || typeof saved !== "object" || saved.version !== SAGA_VERSION) return false;
    const runs = [saved.run, saved.parkedRun].filter((run) => run !== null && run !== undefined);
    // A parked night reads only as the night it was parked on (readSaga drops any other).
    const nights = Object.entries(saved.parkedNights ?? {}).every(([day, night]) => readRun(night)?.night === day);
    return nights && runs.every((run) => readRun(run) !== null);
  } catch (error) { softFailure("story-saga-unreadable", error); return false; }
}
registerReadable(SAGA_KEY, "Story Mode save", sagaReadable);

/** The stored Saga (an empty one when there is none or it cannot be read); a run that cannot be read is dropped. */
export function readSaga(store: SagaStore | null = saveStorage): Saga {
  let raw: string | null = null;
  try { raw = store?.getItem(SAGA_KEY) ?? null; } catch { /* storage blocked: a fresh Saga */ }
  const saga = parseSaga(raw) as Saga;
  saga.run = readRun(saga.run);
  saga.parkedRun = readRun(saga.parkedRun);
  saga.parkedNights = Object.fromEntries(Object.entries(saga.parkedNights).flatMap(([day, saved]) => {
    const night = readRun(saved);
    return night?.night === day ? [[day, night]] : [];
  }));
  return saga;
}

/**
 * Applies `change` to the newest stored Saga and writes it with the next revision. Returns the Saga now stored, or null
 * when storage refused the write (the screen keeps playing; the next write tries again).
 */
export function commitSaga(change: (saga: Saga) => Saga, store: SagaStore | null = saveStorage): Saga | null {
  const stored = readSaga(store);
  const next = { ...change(stored), revision: stored.revision + 1 };
  // Storage blocked or full: null, and the next write tries again.
  return writeGuarded(store, SAGA_KEY, JSON.stringify(next), "Story Mode save", sagaReadable) ? next : null;
}

const snapshotOf = (state: RunState): RunSnapshot => ({ lap: state.lapsDone + 1, hp: state.hp, maxHp: state.maxHp, level: state.level, peg: state.peg, fighterId: state.protagonistId });

/** Capture any revised chapter mix alongside the seasonal pools to keep the run's deals reproducible. */
function eventCarry(env: RunEnv, chapterId: string, day: string) {
  const eventMix = env.pkg.chapters.get(chapterId)?.events?.newRunMix;
  return { eventSets: activeEventSets(env.pkg, { date: day }), ...(eventMix ? { eventMix } : {}) };
}

/**
 * Starts a chapter run: a fresh seed, the carry the Saga gives this chapter, no actions yet. `introScene` is the
 * perspective switch a hand-off opens the chapter with (it plays before the first roll).
 */
export function startRun(env: RunEnv, saga: Saga, arcId: string, chapterId: string, seed: number, introScene: string | null = null, now: Date = new Date()): Saga {
  // The one way into a board: a coming-soon case never starts, whatever button or link asked (availability.mjs).
  assertLive(env.pkg, arcId, chapterId);
  const parked = arcRunParked(saga);
  // A night in play is parked, never dropped: working that night again carries on where it stood.
  const night = saga.run?.night ? saga.run : nightParked(saga);
  // The arc run parked behind a Night Shift is this chapter's: it comes back as it was.
  if (parked?.arcId === arcId && parked.chapterId === chapterId && !introScene) return { ...saga, run: parked, parkedRun: night };
  // The event sets on today (a season's window, or switched on in the package), fixed for the run so a replay matches.
  const carried = carryFor(env.pkg, saga, arcId, undefined, chapterId);
  const carry = {
    ...carried, outcomeScenes: true, ...(introScene ? { introScene } : {}),
    ...(carried.chaptersWon.includes(chapterId) ? { eventReplay: true } : {}),
    ...eventCarry(env, chapterId, localDay(now)),
  };
  const state = createChapterRun(env, { arcId, chapterId, seed, carry });
  return { ...saga, run: { arcId, chapterId, seed, actions: [], carry, snapshot: snapshotOf(state), bout: null }, parkedRun: night };
}

/** The run set aside beside the one in play: the arc run's, or the last night's. */
const arcRunParked = (saga: Saga) => (saga.parkedRun && !saga.parkedRun.night ? saga.parkedRun : null);
const nightParked = (saga: Saga) => (saga.parkedRun?.night ? saga.parkedRun : null);

/** The local unfinished shifts, including the one currently on the board. */
export function unfinishedNights(saga: Saga): Record<string, SagaRun> {
  const nights = { ...saga.parkedNights };
  for (const run of [saga.parkedRun, saga.run]) if (run?.night) nights[run.night] = run;
  return nights;
}

/**
 * Starts a Night Shift (SM2-157, SM2-201): the day's chapter and seed, the same for everyone, carrying nothing from this
 * save (only the event sets on that day). The arc run in progress is parked beside it, never overwritten; a night
 * already under way for the same day is kept, or brought back if it was parked while the arc run was played.
 */
export function startNight(env: RunEnv, saga: Saga, day: string): Saga {
  if (saga.run?.night === day) return saga;
  const parked = saga.run && !saga.run.night ? saga.run : arcRunParked(saga);
  const parkedNights = unfinishedNights(saga);
  const previous = parkedNights[day];
  delete parkedNights[day];
  if (previous) return { ...saga, run: previous, parkedRun: parked, parkedNights };
  const night = nightShiftFor(env.pkg, day);
  if (!night) return saga;
  assertLive(env.pkg, night.arcId, night.chapterId);
  const carry = { outcomeScenes: true, ...eventCarry(env, night.chapterId, day) };
  const state = createChapterRun(env, { arcId: night.arcId, chapterId: night.chapterId, seed: night.seed, carry });
  return { ...saga, parkedRun: parked, parkedNights, run: { arcId: night.arcId, chapterId: night.chapterId, seed: night.seed, actions: [], carry, snapshot: snapshotOf(state), bout: null, night: day } };
}

/** The run's state now, replayed from its seed and actions (null when the package no longer fits the log). */
export function runState(env: RunEnv, run: SagaRun): RunState | null {
  try {
    return replay(env, createChapterRun(env, { arcId: run.arcId, chapterId: run.chapterId, seed: run.seed, carry: run.carry }), run.actions);
  } catch (error) { softFailure("saga-run-replay", error);
    return null;
  }
}

/**
 * Whether `actions` continue the stored run's log: the stored log is a prefix of them. A tab whose log is behind or has
 * gone another way (another tab moved the run on) does not.
 */
const continuesLog = (run: SagaRun, actions: RunAction[]) => actions.length >= run.actions.length
  && run.actions.every((action, index) => JSON.stringify(action) === JSON.stringify(actions[index]));

/** Whether `state` is a state of the stored run (the same chapter dealt from the same seed), not another tab's chapter. */
const isRunOf = (run: SagaRun, state: RunState) => run.chapterId === state.chapterId && (run.seed >>> 0 || 1) === state.seed;

/**
 * Records the action log after a step; the bout that was out is filed by it, so it is cleared. A log that does not
 * continue the stored run (a stale tab, or one still playing a chapter another tab replaced: SM2-254) is refused, and
 * the Saga comes back unchanged.
 */
export function withActions(saga: Saga, actions: RunAction[], state: RunState): Saga {
  if (!saga.run || !isRunOf(saga.run, state) || !continuesLog(saga.run, actions)) return saga;
  // Ledger playback is independent of the filed scene history which controls skips on a retry.
  const replayScenes = [...new Set([...(saga.seen.replayScenes ?? []), ...state.seenScenes])];
  return {
    ...saga, seen: { ...saga.seen, replayScenes },
    run: { ...saga.run, actions: [...actions], snapshot: snapshotOf(state), bout: null, scene: undefined },
  };
}

/** Whether the stored Saga holds exactly this log for its run (a write went through). */
export const holdsLog = (saga: Saga | null, actions: RunAction[]) => Boolean(saga?.run) && saga!.run!.actions.length === actions.length && continuesLog(saga!.run!, actions);

/** A bout's key: the run (chapter and seed) and the action it waits on, so a result is filed into exactly one bout. */
/** The scope Story names its bout reels in, in the shared reel position (app/mat/reel-position.ts). */
export const STORY_REELS = "story";
export const boutKey = (run: Pick<SagaRun, "chapterId" | "seed" | "actions">) => `${run.chapterId}:${run.seed}:${run.actions.length}`;

export const atRunStep = (saga: Saga, key: string) => Boolean(saga.run && boutKey(saga.run) === key);

export const withSceneCheckpoint = (saga: Saga, key: string, scene: SceneCheckpoint): Saga =>
  saga.run && atRunStep(saga, key) ? { ...saga, run: { ...saga.run, scene } } : saga;

/** Remembers the bout handed to the mat. */
export const withBoutOut = (saga: Saga, how: BoutHow, expectedKey?: string): Saga =>
  saga.run && (!expectedKey || atRunStep(saga, expectedKey)) ? { ...saga, run: { ...saga.run, bout: { key: boutKey(saga.run), how } } } : saga;

/** The action that files a bout's result into the run (engine `boutResult`). */
const boutResultAction = (result: { won: boolean; hpAfter: number; opponentHpAfter?: number; pay?: BoutMerit }, how: BoutHow): RunAction =>
  ({ type: "boutResult", won: result.won, hpAfter: result.hpAfter, how, ...wholeOpponentHp(result.opponentHpAfter), ...(result.pay ? { pay: result.pay } : {}) });

/** The opponent's HP at the end as the engine files it (a whole number, 0 or more), or nothing when it is not known. */
export const wholeOpponentHp = (hp: number | undefined): { opponentHpAfter?: number } =>
  typeof hp === "number" && Number.isFinite(hp) ? { opponentHpAfter: Math.max(0, Math.round(hp)) } : {};

/**
 * Files the bout that was out when its result is known (`finished` looks it up by key): the result joins the action
 * log, once. Returns the Saga unchanged when nothing is out, the result is not in yet, or the run moved on.
 */
export function fileBoutResult(
  env: RunEnv, saga: Saga, finished: (key: string) => { won: boolean; hpAfter: number; opponentHpAfter?: number; pay?: BoutMerit; how?: BoutHow } | null,
): Saga {
  const run = saga.run;
  if (!run?.bout || run.bout.key !== boutKey(run)) return saga;
  const result = finished(run.bout.key);
  if (!result) return saga;
  const before = runState(env, run);
  const maxHp = before?.maxHp ?? result.hpAfter;
  const actions = [...run.actions, boutResultAction({ ...result, hpAfter: Math.max(0, Math.min(maxHp, Math.round(result.hpAfter))) }, result.how ?? run.bout.how)];
  const after = runState(env, { ...run, actions });
  return after ? withActions(saga, actions, after) : saga;
}

/**
 * Closes a finished run into the Saga: the chapter's result, its receipt, what it offers to carry into the arc's next
 * chapter, and the grants it pays (each key once, ever). `arcCompleted` is true when this result completed the arc.
 */
export type WorldBulletin = { id: string; chapterId: string; headline: string; body: string; effects: { kind: string; [key: string]: unknown }[] };
export function finishRun(env: RunEnv, saga: Saga, state: RunState): { saga: Saga; grants: Grant[]; arcCompleted: boolean; worldChanges: WorldBulletin[] } {
  if (!saga.run || !isRunOf(saga.run, state) || state.status === "active") return { saga, grants: [], arcCompleted: false, worldChanges: [] };
  // A night files into the Night Shift archive only; the parked arc run comes back.
  if (saga.run.night) {
    const filed = fileNight(saga, { day: saga.run.night, chapterId: saga.run.chapterId, won: state.status === "won", rolls: state.rolls, level: state.level }) as Saga;
    return { saga: { ...filed, run: arcRunParked(saga), parkedRun: null, revision: saga.revision + 1 }, grants: [], arcCompleted: false, worldChanges: [] };
  }
  const { arcId, chapterId } = saga.run;
  const receipt = runReceipt(env, state);
  const carry = { flags: state.flags, eventsDrawn: state.eventsSeen, arcDrawn: state.arcDrawn, deskItems: state.deskItems, cardsAdded: state.deck.added, scenes: state.seenScenes };
  const result = recordChapterResult(env.pkg, saga, { arcId, chapterId, won: state.status === "won", receipt, carry });
  const arcCompleted = Boolean((result.saga as Saga).arcs[arcId]?.complete) && !saga.arcs[arcId]?.complete;
  return { saga: { ...(result.saga as Saga), run: null }, grants: result.grants as Grant[], arcCompleted, worldChanges: (result.worldChanges ?? []) as WorldBulletin[] };
}

/**
 * Starts the hand-off a complete arc offers (S14): the next lead's chapter, opened with the perspective switch, and the
 * hand-off's stamp filed on the Saga. The Saga unchanged when the arc hands off to nothing yet.
 */
export function startHandoff(env: RunEnv, saga: Saga, arcId: string, seed: number): Saga {
  const taken = takeHandoff(env.pkg, saga, arcId);
  if (!taken) return saga;
  return startRun(env, taken.saga as Saga, taken.handoff.arcId, taken.handoff.chapterId, seed, taken.introScene);
}

/**
 * Starts a chapter from the Saga spine: through the hand-off when a complete arc's hand-off leads here and has not been
 * taken (the arc complete screen was left or reloaded), so the perspective switch and its stamp are never skipped.
 */
export function startChapter(env: RunEnv, saga: Saga, arcId: string, chapterId: string, seed: number): Saga {
  const from = pendingHandoff(env.pkg, saga, arcId, chapterId);
  return from ? startHandoff(env, saga, from, seed) : startRun(env, saga, arcId, chapterId, seed);
}

/**
 * The picker's Play / Continue: the arc run already in play carries on as it is; anything else starts the chapter (which
 * brings back an arc run parked behind a Night Shift, and parks the night in its place).
 */
export function playChapter(env: RunEnv, saga: Saga, arcId: string, chapterId: string, seed: number): Saga {
  return chapterInPlay(saga, arcId, chapterId) ? saga : startChapter(env, saga, arcId, chapterId, seed);
}

/** Whether the run in play is this chapter's arc run (a night on the same chapter is not). */
export const chapterInPlay = (saga: Saga, arcId: string, chapterId: string) =>
  Boolean(saga.run && !saga.run.night && saga.run.arcId === arcId && saga.run.chapterId === chapterId);

/** The Keepsake and card picked on a won chapter's receipt, saved for the arc's next chapter. */
export const pickKeepsake = (saga: Saga, arcId: string, pick: { keepsake: string | null; card: string | null }): Saga => chooseKeepsake(saga, arcId, pick) as Saga;

/**
 * Brings a stored Saga in line with the package it is played with (SM2-244, SM2-252): renamed chapters move to their
 * new ids, each saved arc is read against its current chapters (alignArcs), every run saved in a case now coming soon
 * closes (availability.mjs closeComingSoonRuns), and a run the package no longer replays closes with a "Case
 * reassigned" receipt (grants already made stay).
 */
export function reconcileSaga(env: RunEnv, saga: Saga): Saga {
  const renamed = closeComingSoonRuns(env.pkg, alignArcs(env.pkg, applyRenames(env.pkg, saga))) as Saga;
  if (!renamed.run || runState(env, renamed.run)) return renamed;
  return reassignRun(renamed) as Saga;
}

const LIVING_DOJO_KEY = saveKey("paper-fu-living-dojo-v1");

function readJson(store: SagaStore | null, key: string): any {
  try { const raw = store?.getItem(key); return raw ? JSON.parse(raw) : null; } catch (error) { softFailure("saga-read-json", error); return null; }
}

/**
 * The retired Classic boards' (v1) save, carried in (SM2-197, SM2-249), on every load and idempotently: every chapter
 * won in the Living Dojo (the Classic boards' and the Campaigns' wins) is won here too; v1's permanent finds are
 * union-merged into the story archive (the Arc Ledger's Classic shelf); and the first time, a Saga that has never been
 * written takes v1's read scenes and a closed run's Desk Items. The v1 save itself is never changed or removed.
 */
export function absorbV1(env: RunEnv, saga: Saga, store: SagaStore | null = saveStorage): Saga {
  const v1 = readJson(store, V1_KEY);
  const living = readJson(store, LIVING_DOJO_KEY);
  const wonNodes = Object.values((living?.campaigns ?? {}) as Record<string, { nodes?: string[] }>).flatMap((campaign) => campaign.nodes ?? []);
  if (!v1) return carryChapterWins(env.pkg, saga, wonNodes) as Saga;
  // The first time, the v1 record is copied aside untouched before anything reads it into the Saga.
  try { if (!store?.getItem(V1_BACKUP_KEY)) store?.setItem(V1_BACKUP_KEY, store?.getItem(V1_KEY) ?? ""); } catch { /* storage blocked: copied next load */ }
  const archive = mergeArchive(readJson(store, ARCHIVE_KEY) ?? emptyArchive(), v1);
  writeGuarded(store, ARCHIVE_KEY, JSON.stringify(archive), "Story archive", isJsonObject); // storage blocked: merged again next load
  if (saga.migratedFromV1 || saga.revision > 0) return carryChapterWins(env.pkg, saga, wonNodes) as Saga;
  const { saga: migrated } = migrateV1(env.pkg, v1, { wonNodes });
  return { ...(migrated as Saga), run: null };
}

/** What the picker shows: the chapters won (any arc) and the chapter of the run in progress. */
export function sagaProgress(saga: Saga): { won: string[]; current: string | null } {
  const won = Object.values(saga.arcs as Record<string, { chapters: Record<string, { won: boolean }> }>)
    .flatMap((arc) => Object.entries(arc.chapters).filter(([, chapter]) => chapter.won).map(([id]) => id));
  const arcRun = saga.run?.night ? arcRunParked(saga) : saga.run;
  return { won, current: arcRun?.chapterId ?? null };
}

/** The Forge material a set of grants pays, summed (the receipt's "+ N Gold Stars"). */
export const forgeMaterialIn = (grants: Grant[]) =>
  grants.flatMap((grant) => grant.rewards).filter((reward) => reward.kind === "forgeMaterial").reduce((sum, reward) => sum + (reward.amount ?? 0), 0);

/**
 * Files a won chapter in the Living Dojo (SM2-146), however the boss was beaten (by hand, watched or quick-filed): the
 * arc's chapters' Living Dojo nodes (a case files all of its fighter's), in order, each needing the one before. `fileWin` is the campaign filing
 * (app/career/campaign-rewards.ts in the browser), which pays the first-completion foil; returns the fighter a foil went to.
 */
export function fileChapterWin(env: RunEnv, run: Pick<SagaRun, "arcId" | "chapterId">, fileWin: (fighterId: string, nodeId: string, chapters: { id: string; requiresNode: string | null }[]) => { foil: boolean }): string | null {
  const arc = env.pkg.arcs.get(run.arcId);
  const won: string[] = livingDojoNodesOf(env.pkg.chapters.get(run.chapterId));
  if (!arc || !won.length) return null;
  const nodes: string[] = arc.chapters.flatMap((id: string) => livingDojoNodesOf(env.pkg.chapters.get(id)));
  const chapters = nodes.map((id, index) => ({ id, requiresNode: index ? nodes[index - 1] : null }));
  // A case files every node of the fighter's campaign, in order (each needs the one before); any one may pay the foil.
  const foil = won.map((node) => fileWin(arc.protagonistId, node, chapters).foil).some(Boolean);
  return foil ? arc.protagonistId : null;
}
