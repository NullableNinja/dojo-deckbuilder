// Bout odds for the screens (framework §3.6, S7, S9; SM2-136): asked of the one bout worker (app/mat/bout.worker.ts), one
// request at a time, and cached per setup (engine/story/odds.mjs oddsKey) and printing, so a card opened again shows its
// odds at once. Quick-file plays the bout's own seed in the same worker. No rules here: the odds are the engine's tally.
import { useEffect, useState } from "react";
import { oddsKey } from "../../engine/story/odds.mjs";
import type { TableOptions } from "../mat/engine-session";
import type { AutoReceipt, BoutOutcome, BoutToPlay } from "./story-bout-play";
import { softFailure } from "../platform/soft-failure.ts";
import type { PersonnelFiling } from "../career/personnel-filing";
import { recordFiling } from "../career/personnel";

export type Odds = { win: number; hpLost: number; runs: number };
type Job = { type: "odds" | "play"; setup: BoutToPlay; table: TableOptions; resolve: (value: never) => void; reject: (error: Error) => void };

const cache = new Map<string, Odds>();
const queue: Job[] = [];
let worker: Worker | null = null;
let busy: (Job & { id: number }) | null = null;
let nextId = 1;

const keyOf = (setup: BoutToPlay, table: TableOptions) => `${oddsKey(setup)}|${JSON.stringify(table)}`;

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
  worker.postMessage({ job: busy.type === "odds" ? "story-odds" : "story-play", id: busy.id, setup: busy.setup, table: busy.table });
}

function ask<T>(type: Job["type"], setup: BoutToPlay, table: TableOptions): Promise<T> {
  return new Promise<T>((resolve, reject) => { queue.push({ type, setup, table, resolve: resolve as Job["resolve"], reject }); pump(); });
}

/** The odds of a setup: from the cache at once, else measured in the worker (and cached). */
function boutOddsOf(setup: BoutToPlay, table: TableOptions): Promise<Odds> {
  const key = keyOf(setup, table);
  const known = cache.get(key);
  if (known) return Promise.resolve(known);
  return ask<Odds>("odds", setup, table).then((odds) => { cache.set(key, odds); return odds; });
}

/** The odds already measured for a setup, without asking (null when not yet known). */
const cachedOdds = (setup: BoutToPlay | null, table: TableOptions) => (setup ? cache.get(keyOf(setup, table)) ?? null : null);

/**
 * Quick-file: the bout played from its own seed in the worker; the result the run files, and the receipt it pays. The
 * fight is filed to the fighter's Personnel File here, as a watched one is.
 */
export const quickFileBout = (setup: BoutToPlay, table: TableOptions) => ask<BoutOutcome & { receipt: AutoReceipt | null; filing: PersonnelFiling | null }>("play", setup, table)
  .then((result) => { recordFiling(result.filing); return result; });

/** The odds of each setup in a list (null while measuring, or when a setup is null); `failed` when the worker could not run. */
export function useOddsList(setups: (BoutToPlay | null)[], table: TableOptions): { odds: (Odds | null)[]; failed: boolean } {
  const key = setups.map((setup) => (setup ? keyOf(setup, table) : "-")).join("\n");
  const [state, setState] = useState<{ key: string; odds: (Odds | null)[]; failed: boolean }>(() => ({ key, odds: setups.map((setup) => cachedOdds(setup, table)), failed: false }));
  // Keyed on `key`, the setups and table by content: callers pass a new array and table object on every render.
  useEffect(() => {
    let live = true;
    setState({ key, odds: setups.map((setup) => cachedOdds(setup, table)), failed: false });
    setups.forEach((setup, index) => {
      if (!setup) return;
      boutOddsOf(setup, table)
        .then((odds) => { if (live) setState((now) => now.key === key ? { ...now, odds: now.odds.map((entry, at) => (at === index ? odds : entry)) } : now); })
        .catch((error) => { softFailure("saga-bout-odds", error); if (live) setState((now) => now.key === key ? { ...now, failed: true } : now); });
    });
    return () => { live = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return state.key === key ? { odds: state.odds, failed: state.failed } : { odds: setups.map((setup) => cachedOdds(setup, table)), failed: false };
}
