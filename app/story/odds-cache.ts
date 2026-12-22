// The Story odds cache (framework §3.6, S7, S9; SM2-136), framework-free so it is tested without a worker. Odds may be
// measured ahead (the bouts a throw can reach) before any screen asks, at the back of the queue. A measure is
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
/**
 * Measures setups in one batch: one outcome per setup, in the order asked, each settling on its own (a cancelled one
 * does not wait for the rest). `ahead`: a measure made before any screen asks (the bouts a throw can reach), which waits
 * behind everything else and may be cancelled; `keys` name the setups.
 */
export type MeasureBatch<Setup> = (setups: Setup[], options: { ahead: boolean; keys: string[] }) => Promise<MeasureOutcome>[];
/** A measure cancelled before it ran (a throw's landing was known): not a failure, and asked again it is measured. */
export const CANCELLED = "cancelled";
/** How often a page load measures a setup that keeps failing: once, then once more on the next view. */
const TRIES = 2;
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

/** This device's copy of the measures under `version`: read (a failure reads as none) and keep one more. */
function deviceOdds(store: OddsStore | undefined, version: string, onStoreFailure?: (error: unknown) => void) {
  const read = () => { try { return storedOdds(store, version); } catch (error) { onStoreFailure?.(error); return new Map<string, Odds>(); } };
  // Another tab may have written measures since this one loaded: read, merge (this measure newest), cap, write.
  const keep = (key: string, odds: Odds) => {
    if (!store) return;
    const merged = read();
    merged.delete(key);
    merged.set(key, odds);
    while (merged.size > STORED_ODDS_LIMIT) merged.delete(merged.keys().next().value as string);
    try { store.write(JSON.stringify({ version, odds: Object.fromEntries(merged) })); } catch (error) { onStoreFailure?.(error); }
  };
  return { read, keep };
}

export function createOddsCache<Setup>({ measure, store, version, onStoreFailure, onWanted }: {
  measure: MeasureBatch<Setup>; store?: OddsStore; version: string; onStoreFailure?: (error: unknown) => void;
  /** A screen asked for a setup already being measured ahead: its measure should stop waiting behind the rest. */
  onWanted?: (key: string) => void;
}) {
  const measured = new Map<string, Odds>();
  const measuring = new Map<string, { odds: Promise<Odds>; ahead: boolean }>();
  const failures = new Map<string, number>();
  const device = deviceOdds(store, version, onStoreFailure);
  for (const [key, odds] of device.read()) measured.set(key, odds);
  const keep = (key: string, odds: Odds) => { measured.set(key, odds); device.keep(key, odds); };

  /** The odds known now (measured this page load or stored under this version), else null. */
  const known = (key: string): Odds | null => measured.get(key) ?? null;

  const settled = (key: string, outcome: MeasureOutcome | undefined): Odds => {
    if (isOdds(outcome)) { failures.delete(key); keep(key, outcome); return outcome; }
    const error = (outcome as { error?: string } | undefined)?.error ?? "No odds came back for this bout.";
    if (error !== CANCELLED) failures.set(key, (failures.get(key) ?? 0) + 1);
    throw new Error(error);
  };

  const cancelled = (outcome: MeasureOutcome | undefined) => (outcome as { error?: string } | undefined)?.error === CANCELLED;

  /** Follows one setup's measure: its settled odds, or, cancelled after a screen asked for it, a new measure for that screen. */
  function follow(key: string, setup: Setup, ahead: boolean, outcome: Promise<MeasureOutcome>) {
    const entry = { ahead, odds: Promise.resolve(null as unknown as Odds) };
    entry.odds = outcome.then((result) => {
      if (measuring.get(key) === entry) measuring.delete(key);
      if (cancelled(result) && !entry.ahead) return oddsOf([{ key, setup }])[0];
      return settled(key, result);
    });
    // Each asker reports a failure itself (useOddsList: softFailure); a measure nobody waits on any more is not one.
    entry.odds.catch(() => undefined);
    measuring.set(key, entry);
  }

  /**
   * The odds of each ask: known ones at once, ones being measured from that measure (a screen's ask brings a measure
   * made ahead forward), and the rest in one batch. A setup that has failed TRIES times this page load is not measured
   * again: it fails at once.
   */
  function oddsOf(asks: OddsAsk<Setup>[], { ahead = false } = {}): Promise<Odds>[] {
    const spent = (key: string) => (failures.get(key) ?? 0) >= TRIES;
    const missing = asks.filter(({ key }, at) => !measured.has(key) && !measuring.has(key) && !spent(key) && asks.findIndex((other) => other.key === key) === at);
    if (!ahead) for (const { key } of asks) { const running = measuring.get(key); if (running?.ahead) { running.ahead = false; onWanted?.(key); } }
    if (missing.length) {
      const outcomes = measure(missing.map(({ setup }) => setup), { ahead, keys: missing.map(({ key }) => key) });
      missing.forEach(({ key, setup }, at) => follow(key, setup, ahead, outcomes[at]));
    }
    return asks.map(({ key }) => (measured.has(key) ? Promise.resolve(measured.get(key)!)
      : measuring.get(key)?.odds ?? Promise.reject(new Error("Odds unavailable right now."))));
  }

  return { known, oddsOf };
}

/** Where a request waits in the worker's queue: Quick-file first, the odds a screen waits on, then odds measured ahead. */
export type QueueRank = "first" | "normal" | "ahead";
const RANK_ORDER: Record<QueueRank, number> = { first: 0, normal: 1, ahead: 2 };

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
