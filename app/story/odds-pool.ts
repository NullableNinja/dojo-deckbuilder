// The bout workers behind the Story odds (app/story/story-odds.ts): a small pool, so one bout's seeds are played side by
// side, then tallied in seed order by the engine's own boutOdds, so the odds are the same as one worker's to the byte.
// The pool is min(2, cores − 1) workers on a device that reports 4 GB of memory or more, else one; each starts on first
// need, the second stops after 5 s with nothing to do and the first after 30 s (each holds its own engine, ~95 MB).
// Requests wait by rank: Quick-file first, the odds a screen waits on, then odds measured ahead (which a landing
// cancels). A request still running after WATCHDOG_MS fails and its worker goes. Framework-free: the worker factory and
// the timers are passed in, so tests drive it.
import { boutOdds } from "../../engine/story/odds.mjs";
import { queuePlace, type Odds, type QueueRank } from "./odds-cache.ts";

/** The most workers the pool runs (phones are tight on memory: each holds its own engine). */
export const MOST_WORKERS = 2;
/** How long the pool's first worker stays up with nothing to do. */
export const IDLE_MS = 30_000;
/** How long a second worker stays up with nothing to do: it goes first, so its memory is given back soonest. */
export const EXTRA_IDLE_MS = 5_000;
/** How long one request may run before its worker is stopped and the request fails (a measure that never ends). */
export const WATCHDOG_MS = 20_000;
/** What a request fails with when its worker ran out of time. */
export const TIMED_OUT = "Odds unavailable right now.";

/** The device memory (GB, navigator.deviceMemory) a device must report before the pool starts a second worker. */
export const SECOND_WORKER_MEMORY_GB = 4;

/**
 * The pool's size for this device: two workers only on a device that reports at least SECOND_WORKER_MEMORY_GB of
 * memory and has a core to spare for the page; one otherwise. Measured in Chromium, a worker that has measured a bout
 * holds about 95 MB (its own engine, bots and card data). A browser that does not report memory (Safari on every
 * iPhone, Firefox) gets one: cores say nothing about memory (an iPhone with 6 cores may have 3 GB).
 */
export function poolSize(cores: number | undefined, memoryGb?: number) {
  if (memoryGb === undefined || memoryGb < SECOND_WORKER_MEMORY_GB) return 1;
  return Math.max(1, Math.min(MOST_WORKERS, (cores ?? 2) - 1));
}

/** `seeds` cut into `parts` runs in order (some may be empty when there are fewer seeds than parts). */
export function seedShares(seeds: readonly number[], parts: number): number[][] {
  const size = Math.ceil(seeds.length / Math.max(1, parts));
  return Array.from({ length: Math.max(1, parts) }, (_, at) => seeds.slice(at * size, (at + 1) * size)).filter((share) => share.length);
}

export type SeedResult = { won: boolean; hpAfter: number };
/** The odds of `setup` from its seeds' results, tallied in seed order exactly as one worker's boutOdds would. */
export function tallyShares<Setup extends { seats?: { hp?: number }[] }>(setup: Setup, seeds: readonly number[], shares: number[][], results: SeedResult[][]): Odds {
  const bySeed = new Map<number, SeedResult>();
  shares.forEach((share, at) => share.forEach((seed, index) => bySeed.set(seed, results[at][index])));
  return boutOdds(setup, (seeded: { seed: number }) => bySeed.get(seeded.seed)!, seeds);
}

export type PoolWorker = { postMessage: (message: unknown) => void; terminate: () => void; onmessage: ((event: { data: { id: number; result?: unknown; error?: string } }) => void) | null; onerror: (() => void) | null };
/** `tag`: what the request is for (an odds key), so a waiting request can be brought forward or cancelled. */
type Job = { message: Record<string, unknown>; rank: QueueRank; tag?: string; resolve: (value: never) => void; reject: (error: Error) => void };
type Slot = { worker: PoolWorker; job: (Job & { id: number }) | null; watchdog: unknown };

type Timers = { setTimer: (run: () => void, ms: number) => unknown; clearTimer: (timer: never) => void };

/**
 * The pool's idle stops, re-armed after every change: with nothing queued or running, the extra workers stop first
 * (after `extraIdleMs`), then the first one (after `idleMs`).
 */
function idleStops({ queue, slots, idleMs, extraIdleMs, setTimer, clearTimer }: { queue: readonly unknown[]; slots: Slot[]; idleMs: number; extraIdleMs: number } & Timers) {
  let timers: unknown[] = [];
  const stop = (keep: number) => { for (const slot of slots.splice(keep)) slot.worker.terminate(); };
  return () => {
    for (const timer of timers) clearTimer(timer as never);
    timers = [];
    if (queue.length || !slots.length || slots.some((slot) => slot.job)) return;
    if (slots.length > 1) timers.push(setTimer(() => stop(1), extraIdleMs));
    timers.push(setTimer(() => { stop(0); timers = []; }, idleMs));
  };
}

/** Edits to the requests still waiting: bring some forward, or cancel a rank of them. */
function queueEdits(queue: Job[], enqueue: (job: Job) => void, watchIdle: () => void) {
  return {
    /** Brings the waiting requests tagged `tag` forward to `rank` (a screen now waits on what was measured ahead). */
    promote(tag: string, rank: QueueRank) {
      const moving = queue.filter((job) => job.tag === tag);
      for (const job of moving) { queue.splice(queue.indexOf(job), 1); enqueue({ ...job, rank }); }
    },
    /** Cancels every waiting request of `rank`, failing it with `why`; requests already running finish. */
    cancel(rank: QueueRank, why: string) {
      const cancelled = queue.filter((job) => job.rank === rank);
      for (const job of cancelled) { queue.splice(queue.indexOf(job), 1); job.reject(new Error(why)); }
      watchIdle();
    },
  };
}

export function createWorkerPool({ size, spawn, idleMs = IDLE_MS, extraIdleMs = EXTRA_IDLE_MS, watchdogMs = WATCHDOG_MS, setTimer = setTimeout, clearTimer = clearTimeout }: {
  size: number; spawn: () => PoolWorker; idleMs?: number; extraIdleMs?: number; watchdogMs?: number;
  setTimer?: (run: () => void, ms: number) => unknown; clearTimer?: (timer: never) => void;
}) {
  const queue: Job[] = [];
  const slots: Slot[] = [];
  let nextId = 1;
  const watchIdle = idleStops({ queue, slots, idleMs, extraIdleMs, setTimer, clearTimer });

  // A worker that fails or runs out of time is stopped and replaced, so the queue keeps moving; only its own job fails.
  const drop = (slot: Slot, why: string) => {
    const job = slot.job;
    clearTimer(slot.watchdog as never);
    slots.splice(slots.indexOf(slot), 1);
    slot.worker.terminate();
    job?.reject(new Error(why));
    pump();
  };

  const open = (): Slot => {
    const slot: Slot = { worker: spawn(), job: null, watchdog: null };
    slot.worker.onmessage = (event) => {
      const job = slot.job;
      if (!job || event.data.id !== job.id) return;
      clearTimer(slot.watchdog as never);
      slot.job = null;
      if (event.data.error) job.reject(new Error(event.data.error)); else job.resolve(event.data.result as never);
      pump();
    };
    slot.worker.onerror = () => drop(slot, "The odds worker stopped.");
    slots.push(slot);
    return slot;
  };

  function pump() {
    while (queue.length) {
      const slot = slots.find((candidate) => !candidate.job) ?? (slots.length < size ? open() : null);
      if (!slot) break;
      slot.job = { ...queue.shift()!, id: nextId++ };
      slot.watchdog = setTimer(() => drop(slot, TIMED_OUT), watchdogMs);
      slot.worker.postMessage({ ...slot.job.message, id: slot.job.id });
    }
    watchIdle();
  }

  const enqueue = (job: Job) => queue.splice(queuePlace(queue, job.rank), 0, job);

  /** Runs one request on the first free worker, after every waiting request of its rank or a nearer one. */
  function run<T>(message: Record<string, unknown>, rank: QueueRank, tag?: string): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      enqueue({ message, rank, tag, resolve: resolve as Job["resolve"], reject });
      pump();
    });
  }

  return { run, ...queueEdits(queue, enqueue, watchIdle), size, running: () => slots.length };
}
