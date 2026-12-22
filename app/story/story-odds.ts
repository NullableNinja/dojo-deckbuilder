// Bout odds for the screens (framework §3.6, S7, S9; SM2-136): played in the bout workers (app/story/odds-pool.ts: a
// bout's seeds side by side, tallied in seed order), through the odds cache (app/story/odds-cache.ts): a setup is
// measured once per page load, the setups a screen still needs are asked together, and a measure kept on this device
// under the same version (ODDS_VERSION) serves at once after a reload. Quick-file plays the bout's own seed in the pool
// and goes ahead of any odds still waiting. While a throw waits to be kept, the bouts it can reach are measured ahead
// (measureAhead), behind everything else, and what has not started is cancelled once the move lands (dropAhead). No
// rules here: the odds are the engine's tally.
import { useEffect, useState } from "react";
import { ODDS_SEEDS, oddsKey } from "../../engine/story/odds.mjs";
import gameDefinition from "../data/game-definition.json";
import type { TableOptions } from "../mat/engine-session";
import type { AutoReceipt, BoutOutcome, BoutToPlay } from "./story-bout-play";
import type { PersonnelFiling } from "../career/personnel-filing";
import { CANCELLED, createOddsCache, type MeasureOutcome, type Odds, type OddsAsk, type QueueRank } from "./odds-cache";
import { createWorkerPool, poolSize, seedShares, tallyShares, type PoolWorker, type SeedResult } from "./odds-pool";
import { saveKey } from "../platform/save-manifest.ts";
import { saveStorage } from "../platform/save-store.ts";
import { softFailure } from "../platform/soft-failure.ts";

export type { Odds };

/** Where this device keeps the measures (app/platform/save-manifest.ts: internal, never exported or synced). */
const ODDS_RECORD = saveKey("paper-fu-story-odds-v1");
/**
 * What a stored measure must have been measured under to serve: the rules revision, this build (the commit it was
 * built from, which covers the engine, the bots, the content and the auto-styles) and the fixed seed set. Vite writes
 * the build in (vite.config.ts); under Node (the tests) there is none.
 */
const ODDS_VERSION = [gameDefinition.rulesRevision, ((import.meta.env ?? {}) as { VITE_APP_BUILD?: string }).VITE_APP_BUILD ?? "unbuilt", ODDS_SEEDS.join(".")].join("|");

const pool = createWorkerPool({
  size: typeof navigator === "undefined" ? 1 : poolSize(navigator.hardwareConcurrency, (navigator as Navigator & { deviceMemory?: number }).deviceMemory),
  spawn: () => new Worker(new URL("../mat/bout.worker.ts", import.meta.url), { type: "module" }) as unknown as PoolWorker,
});

/** One bout's odds: its seeds shared across the pool, each share played in a worker, tallied in seed order. */
async function measureOdds(setup: BoutToPlay, table: TableOptions, rank: QueueRank, tag: string): Promise<Odds> {
  const shares = seedShares(ODDS_SEEDS, pool.size);
  const results = await Promise.all(shares.map((seeds) => pool.run<SeedResult[]>({ job: "story-odds-seeds", setup, seeds, table }, rank, tag)));
  return tallyShares(setup, ODDS_SEEDS, shares, results);
}

const outcomeOf = (error: unknown): MeasureOutcome => ({ error: error instanceof Error ? error.message : String(error) });

const keyOf = (setup: BoutToPlay, table: TableOptions) => `${oddsKey(setup)}|${JSON.stringify(table)}`;

// One cache per table (a table is part of every key): Story uses one table, so in practice there is one.
const caches = new Map<string, ReturnType<typeof createOddsCache<BoutToPlay>>>();
function cacheFor(table: TableOptions) {
  const name = JSON.stringify(table);
  let cache = caches.get(name);
  if (!cache) {
    cache = createOddsCache<BoutToPlay>({
      measure: (setups, { ahead, keys }) => Promise.all(setups.map((setup, at) => measureOdds(setup, table, ahead ? "ahead" : "normal", keys[at]).catch(outcomeOf))),
      onWanted: (key) => pool.promote(key, "normal"),
      version: ODDS_VERSION,
      store: { read: () => saveStorage.getItem(ODDS_RECORD), write: (text) => saveStorage.setItem(ODDS_RECORD, text) },
      onStoreFailure: (error) => softFailure("saga-odds-store", error),
    });
    caches.set(name, cache);
  }
  return cache;
}

/**
 * Measures ahead the bouts a throw can reach (engine/story/chapter-run.mjs reachableBouts), likeliest first, behind
 * every other request and only while the page is visible. A screen that then asks for one waits on that measure.
 */
export function measureAhead(setups: BoutToPlay[], table: TableOptions) {
  if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
  const asks = setups.map((setup) => ({ key: keyOf(setup, table), setup }));
  for (const odds of cacheFor(table).oddsOf(asks, { ahead: true })) odds.catch((error) => { if (error?.message !== CANCELLED) softFailure("saga-odds-ahead", error); });
}

/** The move landed (or the page went out of view): what was measured ahead and has not started is cancelled. */
export const dropAhead = () => pool.cancel("ahead", CANCELLED);
if (typeof document !== "undefined") document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") dropAhead(); });

/** Quick-file: the bout played from its own seed in the pool, ahead of waiting odds; its result and receipt. */
export const quickFileBout = (setup: BoutToPlay, table: TableOptions) => pool.run<BoutOutcome & { receipt: AutoReceipt | null; filing: PersonnelFiling | null }>({ job: "story-play", setup, table }, "first");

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
