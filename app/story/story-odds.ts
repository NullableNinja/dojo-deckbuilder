// Bout odds for the screens (framework §3.6, S7, S9; SM2-136): asked of the one bout worker (app/mat/bout.worker.ts), one
// request at a time, through the odds cache (app/story/odds-cache.ts): a setup is measured once per page load, the
// setups a screen still needs go in one batch, and a measure kept on this device under the same version (ODDS_VERSION)
// serves at once after a reload. Quick-file plays the bout's own seed in the same worker and goes ahead of any odds
// still waiting, so it does not queue behind a level-up's measures. No rules here: the odds are the engine's tally.
import { useEffect, useState } from "react";
import { ODDS_SEEDS, oddsKey } from "../../engine/story/odds.mjs";
import gameDefinition from "../data/game-definition.json";
import type { TableOptions } from "../mat/engine-session";
import type { AutoReceipt, BoutOutcome, BoutToPlay } from "./story-bout-play";
import { createOddsCache, queuePlace, type MeasureOutcome, type Odds, type OddsAsk, type QueueRank } from "./odds-cache";
import { saveKey } from "../platform/save-manifest.ts";
import { saveStorage } from "../platform/save-store.ts";
import { softFailure } from "../platform/soft-failure.ts";

export type { Odds };
type Request = { job: "story-odds"; setups: BoutToPlay[]; table: TableOptions } | { job: "story-play"; setup: BoutToPlay; table: TableOptions };
type Job = { request: Request; rank: QueueRank; resolve: (value: never) => void; reject: (error: Error) => void };

/** Where this device keeps the measures (app/platform/save-manifest.ts: internal, never exported or synced). */
const ODDS_RECORD = saveKey("paper-fu-story-odds-v1");
/**
 * What a stored measure must have been measured under to serve: the rules revision, this build (the commit it was
 * built from, which covers the engine, the bots, the content and the auto-styles) and the fixed seed set. Vite writes
 * the build in (vite.config.ts); under Node (the tests) there is none.
 */
const ODDS_VERSION = [gameDefinition.rulesRevision, ((import.meta.env ?? {}) as { VITE_APP_BUILD?: string }).VITE_APP_BUILD ?? "unbuilt", ODDS_SEEDS.join(".")].join("|");

const queue: Job[] = [];
let worker: Worker | null = null;
let busy: (Job & { id: number }) | null = null;
let nextId = 1;

function pump() {
  if (busy || !queue.length) return;
  worker ??= new Worker(new URL("../mat/bout.worker.ts", import.meta.url), { type: "module" });
  busy = { ...queue.shift()!, id: nextId++ };
  worker.onmessage = (event: MessageEvent<{ id: number; result?: unknown; error?: string }>) => {
    const job = busy;
    if (!job || event.data.id !== job.id) return;
    busy = null;
    if (event.data.error) job.reject(new Error(event.data.error)); else job.resolve(event.data.result as never);
    pump();
  };
  // A crashed worker is replaced so the queue keeps moving; the job it held fails, so its card says the odds failed.
  worker.onerror = () => { const job = busy; busy = null; worker?.terminate(); worker = null; job?.reject(new Error("The odds worker stopped.")); pump(); };
  worker.postMessage({ ...busy.request, id: busy.id });
}

/** Queues a request after every waiting one of its rank or a nearer one, and ahead of the rest. */
function ask<T>(request: Request, rank: QueueRank): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    queue.splice(queuePlace(queue, rank), 0, { request, rank, resolve: resolve as Job["resolve"], reject });
    pump();
  });
}

const keyOf = (setup: BoutToPlay, table: TableOptions) => `${oddsKey(setup)}|${JSON.stringify(table)}`;

// One cache per table (a table is part of every key): Story uses one table, so in practice there is one.
const caches = new Map<string, ReturnType<typeof createOddsCache<BoutToPlay>>>();
function cacheFor(table: TableOptions) {
  const name = JSON.stringify(table);
  let cache = caches.get(name);
  if (!cache) {
    cache = createOddsCache<BoutToPlay>({
      measure: (setups) => ask<MeasureOutcome[]>({ job: "story-odds", setups, table }, "normal"),
      version: ODDS_VERSION,
      store: { read: () => saveStorage.getItem(ODDS_RECORD), write: (text) => saveStorage.setItem(ODDS_RECORD, text) },
      onStoreFailure: (error) => softFailure("saga-odds-store", error),
    });
    caches.set(name, cache);
  }
  return cache;
}

/** Quick-file: the bout played from its own seed in the worker, ahead of waiting odds; its result and receipt. */
export const quickFileBout = (setup: BoutToPlay, table: TableOptions) => ask<BoutOutcome & { receipt: AutoReceipt | null }>({ job: "story-play", setup, table }, "first");

/**
 * The odds of each setup in a list (null while measuring, or when a setup is null), and which could not be measured
 * (`failed`, by place: the worker could not run, or that one setup threw).
 */
export function useOddsList(setups: (BoutToPlay | null)[], table: TableOptions): { odds: (Odds | null)[]; failed: boolean[] } {
  const cache = cacheFor(table);
  const keys = setups.map((setup) => (setup ? keyOf(setup, table) : null));
  const key = keys.map((entry) => entry ?? "-").join("\n");
  const knownNow = () => ({ odds: keys.map((entry) => (entry ? cache.known(entry) : null)), failed: keys.map(() => false) });
  const [state, setState] = useState<{ key: string; odds: (Odds | null)[]; failed: boolean[] }>(() => ({ key, ...knownNow() }));
  // Keyed on `key`, the setups and table by content: callers pass a new array and table object on every render.
  useEffect(() => {
    let live = true;
    setState({ key, ...knownNow() });
    const asks = setups.flatMap((setup, at) => (setup ? [{ at, ask: { key: keys[at]!, setup } as OddsAsk<BoutToPlay> }] : []));
    const settle = (at: number, change: (now: { odds: (Odds | null)[]; failed: boolean[] }) => Partial<{ odds: (Odds | null)[]; failed: boolean[] }>) => {
      if (live) setState((now) => (now.key === key ? { ...now, ...change(now) } : now));
    };
    cache.oddsOf(asks.map(({ ask: one }) => one)).forEach((measured, index) => {
      const { at } = asks[index];
      measured
        .then((odds) => settle(at, (now) => ({ odds: now.odds.map((entry, place) => (place === at ? odds : entry)) })))
        .catch((error) => { softFailure("saga-bout-odds", error); settle(at, (now) => ({ failed: now.failed.map((entry, place) => entry || place === at) })); });
    });
    return () => { live = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return state.key === key ? { odds: state.odds, failed: state.failed } : knownNow();
}
