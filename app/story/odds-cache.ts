// The Story odds cache (framework §3.6, S7, S9; SM2-136), framework-free so it is tested without a worker. A measure is
// seeded and deterministic (engine/story/odds.mjs), so within a page load a setup is measured once: a second ask while
// it is measuring waits on the same measure, and every later ask has the answer at once. Measures are kept on the
// device too: after a reload the last measure for the same setup is shown at once as approximate ("≈") and may open
// Quick-file, while one fresh measure runs behind the others and replaces it (the engine may have changed in between).
// The setups still missing when a screen asks are measured in one batch.
import { percent, quickFileOpen } from "../../engine/story/odds.mjs";

export type Odds = { win: number; hpLost: number; runs: number };
/** Odds as a screen shows them: `approximate` while they are a stored measure from an earlier page load. */
export type ShownOdds = Odds & { approximate?: boolean };
/** A setup to measure, with its cache key (engine/story/odds.mjs oddsKey and the table). */
export type OddsAsk<Setup> = { key: string; setup: Setup };
/** Measures setups in one batch; `behind` asks for a background measure that waits for everything else. */
export type MeasureBatch<Setup> = (setups: Setup[], options: { behind: boolean }) => Promise<Odds[]>;
/** Where the measures are kept between page loads: synchronous, and either side may fail (blocked storage). */
export type OddsStore = { read: () => string | null; write: (text: string) => void };

/** The most measures kept on the device; the oldest go first. */
export const STORED_ODDS_LIMIT = 200;

/** The stored measures, or none when the record is missing or unreadable. */
function storedOdds(store: OddsStore | undefined): Map<string, Odds> {
  const text = store?.read();
  if (!text) return new Map();
  const parsed = JSON.parse(text) as { odds?: Record<string, Odds> };
  return new Map(Object.entries(parsed.odds ?? {}));
}

export function createOddsCache<Setup>({ measure, store, onStoreFailure }: { measure: MeasureBatch<Setup>; store?: OddsStore; onStoreFailure?: (error: unknown) => void }) {
  const measured = new Map<string, Odds>();
  const measuring = new Map<string, Promise<Odds>>();
  let stored = new Map<string, Odds>();
  try { stored = storedOdds(store); } catch (error) { onStoreFailure?.(error); }

  const keep = (key: string, odds: Odds) => {
    measured.set(key, odds);
    stored.delete(key);
    stored.set(key, odds);
    while (stored.size > STORED_ODDS_LIMIT) stored.delete(stored.keys().next().value as string);
    try { store?.write(JSON.stringify({ odds: Object.fromEntries(stored) })); } catch (error) { onStoreFailure?.(error); }
  };

  /** The odds known now: this page load's measure, else the stored one as approximate, else null. */
  const known = (key: string): ShownOdds | null => {
    const fresh = measured.get(key);
    if (fresh) return fresh;
    const earlier = stored.get(key);
    return earlier ? { ...earlier, approximate: true } : null;
  };

  /**
   * The fresh odds of each ask: measured ones at once, ones being measured from that measure, and the rest in one
   * batch (behind the others when every one of them already shows a stored measure).
   */
  const fresh = (asks: OddsAsk<Setup>[]): Promise<Odds>[] => {
    const missing = asks.filter(({ key }, at) => !measured.has(key) && !measuring.has(key) && asks.findIndex((other) => other.key === key) === at);
    if (missing.length) {
      const batch = measure(missing.map(({ setup }) => setup), { behind: missing.every(({ key }) => stored.has(key)) });
      missing.forEach(({ key }, at) => {
        const one = batch.then((results) => { keep(key, results[at]); return results[at]; }).finally(() => measuring.delete(key));
        measuring.set(key, one);
      });
    }
    return asks.map(({ key }) => (measured.has(key) ? Promise.resolve(measured.get(key)!) : measuring.get(key)!));
  };

  return { known, fresh };
}

/** Where a request waits in the worker's queue: Quick-file first, the odds a screen waits on, then re-measures. */
export type QueueRank = "first" | "normal" | "behind";
const RANK_ORDER: Record<QueueRank, number> = { first: 0, normal: 1, behind: 2 };

/** The index a request of `rank` goes in at: after every waiting request of its rank or a nearer one. */
export function queuePlace(waiting: readonly { rank: QueueRank }[], rank: QueueRank): number {
  const after = waiting.findIndex((job) => RANK_ORDER[job.rank] > RANK_ORDER[rank]);
  return after < 0 ? waiting.length : after;
}

/** "62%", or "≈ 62%" while the odds are a stored measure. */
export const shownPercent = (odds: ShownOdds) => `${odds.approximate ? "≈ " : ""}${percent(odds.win)}`;

/**
 * Why Quick-file is closed, or null when it is open. Any known odds open it, a stored measure included: Quick-file
 * never waits for a fresh measure of a setup it has a measure for.
 */
export function quickFileBlock(bout: { kind: string; quickFile?: { minOdds: number } | null }, odds: ShownOdds | null, failed: boolean): string | null {
  if (!bout.quickFile) return bout.kind === "boss" ? "Never for the boss" : "Never for an elite";
  if (!odds) return failed ? "Odds unavailable" : "Measuring the odds…";
  return quickFileOpen(bout, odds) ? null : `Needs ${percent(bout.quickFile.minOdds)} odds`;
}
