// The player's experimental-update switches (engine/experiments.mjs), remembered on this device.
// A convenience only: the table option they produce is recorded in each game's setup, so saves and replays never
// depend on this storage.
import registry from "../content/experimental/experiments.json" with { type: "json" };
import type { TableOptions } from "./engine-session.ts";

/** `visuals`: look-and-feel tests. They change only how the mat looks, so they never enter the engine's table option. */
export type ExperimentSettings = { modules: string[]; exclude: string[]; visuals: string[] };

/** The look-and-feel tests. Presentation only, so they live here rather than in the engine's registry. */
export const VISUAL_EXPERIMENTS = [
  { id: "fighter-sprites", name: "Fighter sprites", summary: "Fighters change pose with the fight: strikes and guards by zone, hits, K.O., Reversal, Combos, Yell, Kata, buying, gearing up, healing, Victory and Defeat, with a quick paper flip between poses. A fighter without sprites keeps its portrait." },
] as const;

const STORAGE_KEY = "ddb-experiments";
const KNOWN = new Set(registry.modules.map((module) => module.id));
const KNOWN_VISUALS = new Set<string>(VISUAL_EXPERIMENTS.map((entry) => entry.id));
export const EMPTY_EXPERIMENTS: ExperimentSettings = { modules: [], exclude: [], visuals: [] };

export function loadExperimentSettings(): ExperimentSettings {
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null") as Partial<ExperimentSettings> | null;
    if (!saved) return EMPTY_EXPERIMENTS;
    const modules = Array.isArray(saved.modules) ? saved.modules.filter((id) => typeof id === "string" && KNOWN.has(id)) : [];
    const exclude = Array.isArray(saved.exclude) ? saved.exclude.filter((id) => typeof id === "string") : [];
    const visuals = Array.isArray(saved.visuals) ? saved.visuals.filter((id) => typeof id === "string" && KNOWN_VISUALS.has(id)) : [];
    return { modules, exclude, visuals };
  } catch { return EMPTY_EXPERIMENTS; }
}

export function saveExperimentSettings(settings: ExperimentSettings) {
  try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings)); } catch { /* storage blocked: the switches last for this visit */ }
}

/** How many test updates are switched on, rules and look-and-feel together. */
export const experimentsOnCount = (settings: ExperimentSettings) => settings.modules.length + settings.visuals.length;

export const visualOn = (settings: ExperimentSettings, id: (typeof VISUAL_EXPERIMENTS)[number]["id"]) => settings.visuals.includes(id);

/** The `experiments` table option for these switches, or undefined when nothing is on. */
export function experimentsTableOption(settings: ExperimentSettings): TableOptions["experiments"] {
  if (!settings.modules.length) return undefined;
  return settings.exclude.length ? { modules: [...settings.modules], exclude: [...settings.exclude] } : { modules: [...settings.modules] };
}
