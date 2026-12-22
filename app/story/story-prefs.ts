// How Story Mode plays on this player's devices (framework §7, SM2-147, SM2-174): Auto-roll and Auto-steer (both off by
// default) and Fast animations (halves every Story duration). One small settings record, synced like the other settings
// (app/platform/save-manifest.ts). Presentation only: what auto-play may do is the engine's (engine/story/sim.mjs autoPlayStep).
import { defineRecord } from "../platform/save-record.ts";
import { saveKey } from "../platform/save-manifest.ts";

/** Ringside's playback rate per bout kind (0 is Step), remembered when the player changes it (SM2-144). */
type BoutSpeeds = Record<"fight" | "elite" | "boss" | "carbon", 0 | 1 | 2 | 4>;
export type SagaPrefs = { autoRoll: boolean; autoSteer: boolean; fast: boolean; speeds: BoutSpeeds };
/** Every bout opens at 1× (lead, Dec 22: at 2× a beat read as a flash); 2× and 4× stay one tap away and are remembered. */
export const DEFAULT_SPEEDS: BoutSpeeds = Object.freeze({ fight: 1, elite: 1, boss: 1, carbon: 1 });
export const SAGA_PREFS_KEY = saveKey("paper-fu-story-play-v1");
export const DEFAULT_SAGA_PREFS: SagaPrefs = Object.freeze({ autoRoll: false, autoSteer: false, fast: false, speeds: DEFAULT_SPEEDS });
const RATES = [0, 1, 2, 4];

/** Stored preferences field by field; anything not an object is unusable (the defaults). */
function prefsFrom(stored: any): SagaPrefs | null {
  if (!stored || typeof stored !== "object") return null;
  const speeds = { ...DEFAULT_SPEEDS };
  for (const kind of Object.keys(speeds) as (keyof BoutSpeeds)[]) if (RATES.includes(stored.speeds?.[kind])) speeds[kind] = stored.speeds[kind];
  return { autoRoll: stored.autoRoll === true, autoSteer: stored.autoSteer === true, fast: stored.fast === true, speeds };
}

/** Version 2 (Dec 22): every bout opens at 1×, so a record from before forgets its remembered speeds once. */
const PREFS_VERSION = 2;
const speedsKept = (stored: unknown) => {
  const record = stored && typeof stored === "object" ? stored as Record<string, unknown> : null;
  return record && record.version !== PREFS_VERSION ? { ...record, speeds: undefined } : stored;
};
const prefsRecord = defineRecord<SagaPrefs>({
  label: "Story Mode setting", key: SAGA_PREFS_KEY, version: PREFS_VERSION, parse: prefsFrom, empty: () => ({ ...DEFAULT_SAGA_PREFS }),
  migrate: speedsKept, serialize: (prefs) => JSON.stringify({ ...prefs, version: PREFS_VERSION }),
});

/** The stored preferences; anything unreadable is the defaults. */
export const readSagaPrefs = (): SagaPrefs => prefsRecord.read();

/** Saves the preferences (Auto-steer needs Auto-roll: turning Auto-roll off turns it off too). */
export function writeSagaPrefs(next: SagaPrefs): SagaPrefs {
  const tidy = { ...next, autoSteer: next.autoRoll && next.autoSteer };
  prefsRecord.write(tidy); // storage blocked: the choice lasts this visit
  return tidy;
}

/** Remembers the rate a bout kind was watched at. */
export const withSpeed = (prefs: SagaPrefs, kind: string, speed: 0 | 1 | 2 | 4): SagaPrefs =>
  kind in prefs.speeds ? { ...prefs, speeds: { ...prefs.speeds, [kind]: speed } } : prefs;

/** A Story duration under the player's speed: halved with Fast animations. */
export const paced = (ms: number, fast: boolean) => (fast ? Math.round(ms / 2) : ms);
