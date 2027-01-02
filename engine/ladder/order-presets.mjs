// Standing Orders presets on the Corporate Ladder: Careful, Steady and Push (content/field-test.json
// autoContinue.presets). A preset is a set of handoffs: which autoContinue.stops rows hand the run back, and the HP line
// the "hp-line" stop checks. It changes only where auto-continue stops. The orders' own choices (which find to take,
// which route, which incident answer) keep autoContinue.hpLine, so pay, odds and every choice are the same on any preset.
// Framework-free and read from data: no preset, stop or fighter is named in code.
import config from "../../content/field-test.json" with { type: "json" };

const AUTO = config.autoContinue;
export const PRESETS = AUTO.presets;

/** Every reason the presets data cannot be used (empty when it can). */
export function validatePresets(data = AUTO) {
  const errors = [];
  const presets = data.presets;
  if (!presets || !Array.isArray(presets.list) || !presets.list.length) return ["autoContinue.presets.list is missing"];
  const rows = data.stops.map((row) => row.id);
  if (!presets.list.some((preset) => preset.id === presets.default)) errors.push(`autoContinue.presets.default "${presets.default}" is not a preset`);
  for (const preset of presets.list) {
    const where = `autoContinue.presets ${preset.id}`;
    if (typeof preset.label !== "string" || typeof preset.line !== "string" || typeof preset.hpWords !== "string") errors.push(`${where}: needs a label, a line and hpWords`);
    if (!(typeof preset.hpLine === "number" && preset.hpLine > 0 && preset.hpLine < 1)) errors.push(`${where}: hpLine must be in (0, 1)`);
    for (const id of rows) if (typeof preset.stops?.[id] !== "boolean") errors.push(`${where}: no on/off for stop "${id}"`);
    for (const id of Object.keys(preset.stops ?? {})) if (!rows.includes(id)) errors.push(`${where}: "${id}" is not a stop row`);
  }
  // The default preset is today's orders: each row's own default, at the orders' HP line.
  const base = presets.list.find((preset) => preset.id === presets.default);
  if (base) {
    if (base.hpLine !== data.hpLine) errors.push(`autoContinue.presets ${base.id}: the default preset's hpLine must equal autoContinue.hpLine`);
    for (const row of data.stops) if (base.stops?.[row.id] !== row.default) errors.push(`autoContinue.presets ${base.id}: stop "${row.id}" must match its row's default`);
  }
  return errors;
}

const ERRORS = validatePresets();
if (ERRORS.length) throw new Error(ERRORS.join("; "));

/** A preset by id, or the default for an id no longer on file. */
export const presetById = (id) => PRESETS.list.find((preset) => preset.id === id) ?? PRESETS.list.find((preset) => preset.id === PRESETS.default);

/** The preset id orders read from storage keep: a known one, else the default. */
export const readPresetId = (id) => presetById(typeof id === "string" ? id : undefined).id;

/** These orders with a preset's handoffs: its stops switched as it says, and its id (which carries its HP line). */
export const withPreset = (orders, id) => { const preset = presetById(id); return { ...orders, preset: preset.id, stops: { ...orders.stops, ...preset.stops } }; };

/** Whether the orders' handoffs are still exactly their preset's (false once a stop has been switched by hand). */
export const presetIntact = (orders) => { const preset = presetById(orders.preset); return Object.entries(preset.stops).every(([id, on]) => Boolean(orders.stops?.[id]) === on); };

/** The share of Max HP the "hp-line" stop hands back below, on these orders. */
export const stopLine = (orders) => presetById(orders?.preset).hpLine;

/** How that line reads in words ("half", "40%", "a quarter"). */
export const stopLineWords = (orders) => presetById(orders?.preset).hpWords;
