// The Story odds cache (framework §3.6, S7, S9; SM2-136), framework-free so it is tested without a worker. A measure is
// seeded and deterministic (engine/story/odds.mjs), so within a page load a setup is measured once: a second ask while
// it is measuring waits on the same measure, and every later ask has the answer at once. Measures are kept on the
// device under a version (the rules revision, the build and the seed set, app/story/story-odds.ts): a stored measure of
// the same version is the measure a fresh one would give, so it serves at once, Quick-file included; a record of
// another version is dropped whole. The setups still missing when a screen asks are measured in one batch, and one
// setup's failure fails that setup only.
import { percent, quickFileOpen } from "../../engine/story/odds.mjs";

export type Odds = { win: number; hpLost: number; runs: number };
/** A setup to measure, with its cache key (engine/story/odds.mjs oddsKey and the table). */
export type OddsAsk<Setup> = { key: string; setup: Setup };
/** One setup's measure in a batch: its odds, or why it could not be measured. */
export type MeasureOutcome = Odds | { error: string };
/** Measures setups in one batch, an outcome per setup in the order asked. */
export type MeasureBatch<Setup> = (setups: Setup[]) => Promise<MeasureOutcome[]>;
/** Where the measures are kept between page loads: synchronous, and either side may fail (blocked storage). */
export type OddsStore = { read: () => string | null; write: (text: string) => void };

/** The most measures kept on the device; the oldest go first. */
export const STORED_ODDS_LIMIT = 200;

const isOdds = (value: unknown): value is Odds => {
  const odds = value as Odds;
  return Boolean(odds) && Number.isFinite(odds.win) && odds.win >= 0 && odds.win <= 1 && Number.isFinite(odds.hpLost) && odds.hpLost >= 0 && Number.isInteger(odds.runs) && odds.runs > 0;
};

/** The stored measures of `version`, well-formed entries only (none when the record is missing or of another version). */
function storedOdds(store: OddsStore | undefined, version: string): Map<string, Odds> {
  const text = store?.read();
  if (!text) return new Map();
  const record = JSON.parse(text) as { version?: unknown; odds?: Record<string, unknown> };
  if (record.version !== version || !record.odds || typeof record.odds !== "object") return new Map();
  return new Map(Object.entries(record.odds).filter((entry): entry is [string, Odds] => isOdds(entry[1])));
}

export function createOddsCache<Setup>({ measure, store, version, onStoreFailure }: { measure: MeasureBatch<Setup>; store?: OddsStore; version: string; onStoreFailure?: (error: unknown) => void }) {
  const measured = new Map<string, Odds>();
  const measuring = new Map<string, Promise<Odds>>();
  const readStored = () => { try { return storedOdds(store, version); } catch (error) { onStoreFailure?.(error); return new Map<string, Odds>(); } };
  for (const [key, odds] of readStored()) measured.set(key, odds);

  // Another tab may have written measures since this one loaded: read, merge (this measure newest), cap, write.
  const keep = (key: string, odds: Odds) => {
    measured.set(key, odds);
    if (!store) return;
    const merged = readStored();
    merged.delete(key);
    merged.set(key, odds);
    while (merged.size > STORED_ODDS_LIMIT) merged.delete(merged.keys().next().value as string);
    try { store.write(JSON.stringify({ version, odds: Object.fromEntries(merged) })); } catch (error) { onStoreFailure?.(error); }
  };

  /** The odds known now (measured this page load or stored under this version), else null. */
  const known = (key: string): Odds | null => measured.get(key) ?? null;

  /** The odds of each ask: known ones at once, ones being measured from that measure, and the rest in one batch. */
  const oddsOf = (asks: OddsAsk<Setup>[]): Promise<Odds>[] => {
    const missing = asks.filter(({ key }, at) => !measured.has(key) && !measuring.has(key) && asks.findIndex((other) => other.key === key) === at);
    if (missing.length) {
      const batch = measure(missing.map(({ setup }) => setup));
      missing.forEach(({ key }, at) => {
        const one = batch.then((outcomes) => {
          const outcome = outcomes[at];
          if (!isOdds(outcome)) throw new Error((outcome as { error?: string })?.error ?? "No odds came back for this bout.");
          keep(key, outcome);
          return outcome;
        }).finally(() => measuring.delete(key));
        // Each asker reports a failure itself (useOddsList: softFailure); a measure nobody waits on any more is not one.
        one.catch(() => undefined);
        measuring.set(key, one);
      });
    }
    return asks.map(({ key }) => (measured.has(key) ? Promise.resolve(measured.get(key)!) : measuring.get(key)!));
  };

  return { known, oddsOf };
}

/** Where a request waits in the worker's queue: Quick-file first, then the odds a screen waits on. */
export type QueueRank = "first" | "normal";
const RANK_ORDER: Record<QueueRank, number> = { first: 0, normal: 1 };

/** The index a request of `rank` goes in at: after every waiting request of its rank or a nearer one. */
export function queuePlace(waiting: readonly { rank: QueueRank }[], rank: QueueRank): number {
  const after = waiting.findIndex((job) => RANK_ORDER[job.rank] > RANK_ORDER[rank]);
  return after < 0 ? waiting.length : after;
}

/**
 * Why Quick-file is closed, or null when it is open. Known odds open it at once (a measure stored under this version
 * included), and its own bout does not wait behind measures still queued.
 */
export function quickFileBlock(bout: { kind: string; quickFile?: { minOdds: number } | null }, odds: Odds | null, failed: boolean): string | null {
  if (!bout.quickFile) return bout.kind === "boss" ? "Never for the boss" : "Never for an elite";
  if (!odds) return failed ? "Odds unavailable" : "Measuring the odds…";
  return quickFileOpen(bout, odds) ? null : `Needs ${percent(bout.quickFile.minOdds)} odds`;
}
