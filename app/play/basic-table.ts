// The basic table (P1-06): a new player's Quick Duels deal without scenes, Tempo or Combos, against a Student opponent,
// until they pass the first Fundamentals exam. The preset lives in content/fundamentals.json (`newcomerTable`); this
// module decides when it applies and lays it over the player's table. No engine import: the deal itself is picked in
// app/mat/opening-deal.ts. A player who chose their own table rules, or unticked "Basic table", keeps their table.
import fundamentals from "../../content/fundamentals.json" with { type: "json" };
import type { TableOptions } from "../mat/engine-session.ts";
import type { QuickDuelStart } from "../mat/use-match-session.ts";
import { careerLevel, careerStore } from "../career/career.ts";
import { examsPassed } from "../learn/fundamentals-progress.ts";
import { defineRecord } from "../platform/save-record.ts";
import { saveKey } from "../platform/save-manifest.ts";
import { DEFAULT_SETTINGS, type Difficulty, type HouseSettings } from "./play-setup-settings.ts";

type NewcomerTable = {
  untilExamsPassed: number; maxClearanceLevel: number; table: Pick<TableOptions, "tempo" | "locations" | "learnedCombos">;
  difficulty: Difficulty; openingHand: { seat: number; needsKinds: string[]; seedTries: number };
};
export const NEWCOMER_TABLE = fundamentals.newcomerTable as NewcomerTable;
/** The examiner whose exam ends the basic table (the first in content/fundamentals.json: The Dummy). */
export const FIRST_EXAMINER_NAME = fundamentals.examiners[0].name;

/** Where the player stands on the way out of the basic table. */
export type NewcomerProgress = { examsPassed: number; clearanceLevel: number };

/** This device's progress: exams passed (app/learn/fundamentals-progress.ts) and the career's Clearance Level. */
export function newcomerProgress(): NewcomerProgress {
  const state = careerStore.get().state;
  return { examsPassed: examsPassed(), clearanceLevel: state ? careerLevel(state) : 1 };
}

/** Still new: the first exam not yet passed, at a low Clearance Level (a veteran who never took an exam is not new). */
export const newcomerQualifies = ({ examsPassed: passed, clearanceLevel }: NewcomerProgress) =>
  passed < NEWCOMER_TABLE.untilExamsPassed && clearanceLevel <= NEWCOMER_TABLE.maxClearanceLevel;

const TABLE_SWITCHES = ["tempo", "locations", "balancedMarket"] as const;
/** The switches the basic table deals for itself (Tempo and Locations): while it is on they show its values, and turning
 * them is not the player choosing their own table, so it neither ends the basic table nor makes the deal harder. */
const PRESET_SWITCHES = TABLE_SWITCHES.filter((key): key is "tempo" | "locations" => key in NEWCOMER_TABLE.table);
const isPresetSwitch = (key: (typeof TABLE_SWITCHES)[number]) => (PRESET_SWITCHES as readonly string[]).includes(key);
const standardTable = (settings: HouseSettings) =>
  TABLE_SWITCHES.every((key) => isPresetSwitch(key) || settings[key] === DEFAULT_SETTINGS[key]) && settings.houseRuleIds.length === 0;

type BasicTableQuestion = { mode: string; settings: HouseSettings; progress: NewcomerProgress };
/** A Quick Duel on the standard table, with "Basic table" left on, for a player who is still new. */
export function basicTableApplies({ mode, settings, progress }: BasicTableQuestion): boolean {
  return mode === "quick-duel" && settings.basicTable !== false && standardTable(settings) && newcomerQualifies(progress);
}

/** The opponent a Quick Duel deals: the basic table's, unless the player picked a difficulty of their own (even the default). */
export const basicTableDifficulty = (settings: HouseSettings, basicOn: boolean): Difficulty =>
  basicOn && !settings.difficultyPicked && settings.difficulty === DEFAULT_SETTINGS.difficulty ? NEWCOMER_TABLE.difficulty : settings.difficulty;

/** A difficulty the player picked on the Opponent tab: kept over the basic table's opponent. */
export const pickDifficulty = (difficulty: Difficulty): Pick<HouseSettings, "difficulty" | "difficultyPicked"> => ({ difficulty, difficultyPicked: true });

/** The settings as the Rules step shows them: while the basic table applies, its Tempo, Locations and opponent. */
export function basicTableSettings(settings: HouseSettings, basicOn: boolean): HouseSettings {
  if (!basicOn) return settings;
  const preset = Object.fromEntries(PRESET_SWITCHES.map((key) => [key, NEWCOMER_TABLE.table[key]]));
  return { ...settings, ...preset, difficulty: basicTableDifficulty(settings, true) };
}

/** What a new Quick Duel's launch adds for the basic table: the flag (read by withBasicTable and the mat) and the opponent. */
export function basicTableLaunch(mode: string, settings: HouseSettings, progress: NewcomerProgress = newcomerProgress()): { basicTable?: true; difficulty?: Difficulty } {
  return basicTableApplies({ mode, settings, progress }) ? { basicTable: true, difficulty: basicTableDifficulty(settings, true) } : {};
}

/** The basic table laid over a new match's table; a resumed match or an event keeps its own table. */
export function withBasicTable<T extends TableOptions>(table: T, start: QuickDuelStart): T {
  if (start === "resume" || start.event || !start.basicTable) return table;
  return { ...table, ...NEWCOMER_TABLE.table };
}

// ---------- The once-only "full table" note ----------

/** Where the player is with the note: never dealt a basic table, dealt one, or already shown the full-table note. */
export type FullTableNoteStage = "none" | "basic" | "shown";
const NOTE_STAGES: FullTableNoteStage[] = ["none", "basic", "shown"];
export const fullTableNoteRecord = defineRecord<FullTableNoteStage>({
  label: "table note", key: saveKey("paper-fu-full-table-note-v1"), version: 1, serialize: String, deserialize: String,
  parse: (stage) => NOTE_STAGES.includes(stage as FullTableNoteStage) ? stage as FullTableNoteStage : "none", empty: () => "none",
});

/** The first full-table Quick Duel after a basic one carries the note, once; a veteran never dealt a basic table never sees it. */
export function fullTableNote(stage: FullTableNoteStage, { basicOn, mode }: { basicOn: boolean; mode: string }): { note: boolean; next: FullTableNoteStage } {
  if (basicOn) return { note: false, next: stage === "shown" ? "shown" : "basic" };
  if (mode === "quick-duel" && stage === "basic") return { note: true, next: "shown" };
  return { note: false, next: stage };
}

/** A new match's launch additions for this player, recording where they are with the full-table note. */
export function newcomerLaunch(mode: string, settings: HouseSettings, progress = newcomerProgress()): ReturnType<typeof basicTableLaunch> & { fullTableNote?: true } {
  const launch = basicTableLaunch(mode, settings, progress);
  const stage = fullTableNoteRecord.read();
  const { note, next } = fullTableNote(stage, { basicOn: Boolean(launch.basicTable), mode });
  if (next !== stage) fullTableNoteRecord.write(next);
  return note ? { ...launch, fullTableNote: true } : launch;
}
