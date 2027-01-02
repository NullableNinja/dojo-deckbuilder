// Story Auto-continue presets, Careful, Steady and Push (content/story/autopilot-presets.json): which bout kinds Auto
// fights and which gameplay stops it decides (engine/story/sim.mjs autoChoreStep), and the one line the dock says when
// the board waits for the player. A preset changes only where Auto-continue stops: every bout it fights is filed through
// the board's one door for a bout the computer played, so pay, odds and difficulty are the same on any preset.
// Framework-free and read from data: no preset, bout kind or fighter decides anything in code.
import data from "../../content/story/autopilot-presets.json" with { type: "json" };

/** The gameplay stops a preset may let Auto decide (autoChoreStep's chore kinds). */
export const CHORE_KINDS = Object.freeze(["choice", "branch", "pair"]);
export const AUTOPILOT_PRESETS = data;

/** Every reason the presets data cannot be used (empty when it can). */
export function validateAutopilotPresets(presets = data, boutKinds = []) {
  const errors = [];
  if (!Array.isArray(presets.list) || !presets.list.length) return ["autopilot presets: no list"];
  if (!presets.list.some((preset) => preset.id === presets.default)) errors.push(`autopilot presets: default "${presets.default}" is not a preset`);
  for (const preset of presets.list) {
    const where = `autopilot presets ${preset.id}`;
    if (typeof preset.label !== "string" || typeof preset.line !== "string") errors.push(`${where}: needs a label and a line`);
    if (!Array.isArray(preset.fights) || !preset.fights.length) errors.push(`${where}: fights must list bout kinds`);
    for (const kind of preset.fights ?? []) if (boutKinds.length && !boutKinds.includes(kind)) errors.push(`${where}: "${kind}" is not a bout kind`);
    for (const kind of preset.decides ?? []) if (!CHORE_KINDS.includes(kind)) errors.push(`${where}: "${kind}" is not a stop Auto can decide`);
  }
  for (const [kind, line] of Object.entries(presets.why ?? {})) if (!/^Stopped: \S/.test(line)) errors.push(`autopilot presets why.${kind}: must read "Stopped: ..."`);
  return errors;
}

const ERRORS = validateAutopilotPresets();
if (ERRORS.length) throw new Error(ERRORS.join("; "));

/** A preset by id, or the default for an id no longer on file. */
export const autopilotPreset = (id) => data.list.find((preset) => preset.id === id) ?? data.list.find((preset) => preset.id === data.default);

/** The preset id a stored setting keeps: a known one, else the default. */
export const readAutopilotPresetId = (id) => autopilotPreset(typeof id === "string" ? id : undefined).id;

/** Whether Auto-continue fights a bout of this kind on this preset (listed, so a kind added later waits for the player). */
export const fightsKindOnAuto = (id, kind) => autopilotPreset(id).fights.includes(kind);

/** The gameplay stops Auto decides on this preset. */
export const decidesOn = (id) => autopilotPreset(id).decides;

/**
 * The one line the dock says when Auto-continue hands the board back: by the bout's kind, the event, or the kind of
 * decision waiting; null when the data has no line for it.
 */
export function whyStoryStopped({ kind, boutKind = null, source = null }) {
  const why = data.why ?? {};
  if (kind === "bout") return why[boutKind] ?? why.bout ?? null;
  if (kind === "choice" && source === "event") return why.event ?? null;
  return why[kind] ?? null;
}
