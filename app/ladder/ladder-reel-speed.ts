// How fast this player watches a Ladder bout reel (W1-10): the Ringside speeds (Step, 1×, 2×, 4×), remembered when the
// player changes them, as Story Mode remembers its own (app/story/story-prefs.ts). A per-player choice, never in
// Settings. Presentation only: how a watched reel counts is packs.json earnRules.clearance.watchedBySpeed.
import { defineRecord } from "../platform/save-record.ts";
import { saveKey } from "../platform/save-manifest.ts";

export type LadderReelSpeed = 0 | 1 | 2 | 4;
const SPEEDS: readonly LadderReelSpeed[] = [0, 1, 2, 4];
/** Until the player picks one, the Ladder reel plays at 1× (the full Clearance credit for a watched reel). */
export const DEFAULT_LADDER_REEL_SPEED: LadderReelSpeed = 1;

const speedRecord = defineRecord<LadderReelSpeed>({ label: "Ladder reel speed",
  key: saveKey("paper-fu-ladder-reel-speed-v1"), version: 1,
  parse: (value) => SPEEDS.includes(value as LadderReelSpeed) ? value as LadderReelSpeed : null,
  empty: () => DEFAULT_LADDER_REEL_SPEED,
});

export const readLadderReelSpeed = (): LadderReelSpeed => speedRecord.read();
/** Remembers the speed (storage blocked: it lasts this visit). */
export const writeLadderReelSpeed = (speed: LadderReelSpeed) => { speedRecord.write(speed); };
