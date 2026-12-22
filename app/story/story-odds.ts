// Bout odds for the screens (framework §3.6, S7, S9; SM2-136): played in the bout workers (app/story/odds-pool.ts: a
// bout's seeds side by side, tallied in seed order), through the odds cache (app/story/odds-cache.ts): a setup is measured once per page load, the
// setups a screen still needs go in one batch, and the last measure kept on this device shows at once ("≈") after a
// reload. Quick-file plays the bout's own seed in the pool and goes ahead of any odds still waiting, so it never
// queues behind a level-up's measures. No rules here: the odds are the engine's tally.
import { useEffect, useState } from "react";
import { ODDS_SEEDS, oddsKey } from "../../engine/story/odds.mjs";
import type { TableOptions } from "../mat/engine-session";
import type { AutoReceipt, BoutOutcome, BoutToPlay } from "./story-bout-play";
import { createOddsCache, type Odds, type OddsAsk, type QueueRank, type ShownOdds } from "./odds-cache";
import { createWorkerPool, poolSize, seedShares, tallyShares, type PoolWorker, type SeedResult } from "./odds-pool";
import { saveKey } from "../platform/save-manifest.ts";
import { saveStorage } from "../platform/save-store.ts";
import { softFailure } from "../platform/soft-failure.ts";

export type { Odds, ShownOdds };
/** Where this device keeps the measures (app/platform/save-manifest.ts: internal, never exported or synced). */
const ODDS_RECORD = saveKey("paper-fu-story-odds-v1");

const pool = createWorkerPool({
  size: poolSize(typeof navigator === "undefined" ? undefined : navigator.hardwareConcurrency),
  spawn: () => new Worker(new URL("../mat/bout.worker.ts", import.meta.url), { type: "module" }) as unknown as PoolWorker,
});

/** One bout's odds: its seeds shared across the pool, each share played in a worker, tallied in seed order. */
async function measureOdds(setup: BoutToPlay, table: TableOptions, rank: QueueRank): Promise<Odds> {
  const shares = seedShares(ODDS_SEEDS, pool.size);
  const results = await Promise.all(shares.map((seeds) => pool.run<SeedResult[]>({ job: "story-odds-seeds", setup, seeds, table }, rank)));
  return tallyShares(setup, ODDS_SEEDS, shares, results);
}

const keyOf = (setup: BoutToPlay, table: TableOptions) => `${oddsKey(setup)}|${JSON.stringify(table)}`;

// One cache per table (a table is part of every key): Story uses one table, so in practice there is one.
const caches = new Map<string, ReturnType<typeof createOddsCache<BoutToPlay>>>();
function cacheFor(table: TableOptions) {
  const name = JSON.stringify(table);
  let cache = caches.get(name);
  if (!cache) {
    cache = createOddsCache<BoutToPlay>({
      measure: (setups, { behind }) => Promise.all(setups.map((setup) => measureOdds(setup, table, behind ? "behind" : "normal"))),
      store: { read: () => saveStorage.getItem(ODDS_RECORD), write: (text) => saveStorage.setItem(ODDS_RECORD, text) },
      onStoreFailure: (error) => softFailure("saga-odds-store", error),
    });
    caches.set(name, cache);
  }
  return cache;
}

/** Quick-file: the bout played from its own seed in the worker, ahead of waiting odds; its result and receipt. */
export const quickFileBout = (setup: BoutToPlay, table: TableOptions) => pool.run<BoutOutcome & { receipt: AutoReceipt | null }>({ job: "story-play", setup, table }, "first");

/** The odds of each setup in a list (null while measuring, or when a setup is null); `failed` when the worker could not run. */
export function useOddsList(setups: (BoutToPlay | null)[], table: TableOptions): { odds: (ShownOdds | null)[]; failed: boolean } {
  const cache = cacheFor(table);
  const keys = setups.map((setup) => (setup ? keyOf(setup, table) : null));
  const key = keys.map((entry) => entry ?? "-").join("\n");
  const knownNow = () => keys.map((entry) => (entry ? cache.known(entry) : null));
  const [state, setState] = useState<{ key: string; odds: (ShownOdds | null)[]; failed: boolean }>(() => ({ key, odds: knownNow(), failed: false }));
  // Keyed on `key`, the setups and table by content: callers pass a new array and table object on every render.
  useEffect(() => {
    let live = true;
    setState({ key, odds: knownNow(), failed: false });
    const asks = setups.flatMap((setup, at) => (setup ? [{ at, ask: { key: keys[at]!, setup } as OddsAsk<BoutToPlay> }] : []));
    cache.fresh(asks.map(({ ask: one }) => one)).forEach((measured, index) => {
      const { at } = asks[index];
      measured
        .then((odds) => { if (live) setState((now) => now.key === key ? { ...now, odds: now.odds.map((entry, place) => (place === at ? odds : entry)) } : now); })
        .catch((error) => { softFailure("saga-bout-odds", error); if (live) setState((now) => now.key === key ? { ...now, failed: true } : now); });
    });
    return () => { live = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return state.key === key ? { odds: state.odds, failed: state.failed } : { odds: knownNow(), failed: false };
}
