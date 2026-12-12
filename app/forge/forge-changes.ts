// The Card Forge's change list: what a design changed against its starting point, one line per change, each priced
// part with what it did to the Focus cost ("Zone High → Low (−0.5)", "Effect added: Weaken their next Attack ×1
// (+0.5)"). Every number comes from the engine's cost parts (engine/custom-cards.mjs customCardCostParts, through
// app/forge/forge-pricing.ts), so the list and the requisition slip always agree. Pure, so Node tests it.
import { costOf, FORGE_MENU, type ForgeDesign } from "./card-forge.ts";
import { costPartsOf, formatFocus, type CostPart } from "./forge-pricing.ts";

/** One change. `delta` is what it adds to the cost before rounding (null for a change the cost ignores). */
type ChangeLine = { id: string; text: string; delta: number | null };

type Priced = { stat: string | null; power: number; powerValue: number; base: number; zone: string | null; zoneValue: number; effects: Map<string, { amount: number; value: number }> };

/** A design's cost parts, by what they price: walked in the order the engine writes them (power, type, zone, effects). */
function pricedOf(design: ForgeDesign): Priced {
  const parts: CostPart[] = costPartsOf(design);
  const kind = FORGE_MENU.kinds[design.kind];
  let at = 0;
  const powerValue = kind.stat ? parts[at++].value : 0;
  const base = parts[at++].value;
  const zoneValue = kind.zone && parts[at]?.label === `${design.zone} zone` ? parts[at++].value : 0;
  const effects = new Map(design.effects.map((effect) => [effect.id, { amount: effect.amount, value: parts[at++]?.value ?? 0 }]));
  return { stat: kind.stat, power: design.power, powerValue, base, zone: kind.zone ? design.zone : null, zoneValue, effects };
}

const label = (id: string) => FORGE_MENU.effects.find((effect) => effect.id === id)?.label ?? id;
const toThousandths = (value: number) => Math.round(value * 1000) / 1000;
const line = (id: string, text: string, delta: number | null): ChangeLine => ({ id, text, delta: delta === null ? null : toThousandths(delta) });
const statText = (stat: string | null, power: number) => stat ? `${stat} ${power}` : "No power";

function rulesChanges(from: ForgeDesign, to: ForgeDesign, before: Priced, after: Priced): ChangeLine[] {
  const lines: ChangeLine[] = [];
  if (from.kind !== to.kind) lines.push(line("kind", `Type ${from.kind} → ${to.kind}`, after.base - before.base));
  if (before.stat !== after.stat || before.power !== after.power) {
    const text = before.stat === after.stat ? `${after.stat} ${before.power} → ${after.power}` : `${statText(before.stat, before.power)} → ${statText(after.stat, after.power)}`;
    lines.push(line("power", text, after.powerValue - before.powerValue));
  }
  if (before.zone !== after.zone) lines.push(line("zone", `Zone ${before.zone ?? "none"} → ${after.zone ?? "none"}`, after.zoneValue - before.zoneValue));
  for (const [id, was] of before.effects) {
    const now = after.effects.get(id);
    if (!now) lines.push(line(`effect-${id}`, `Effect removed: ${label(id)} ×${was.amount}`, -was.value));
    else if (now.amount !== was.amount || now.value !== was.value) lines.push(line(`effect-${id}`, `${label(id)} ×${was.amount} → ×${now.amount}`, now.value - was.value));
  }
  for (const [id, now] of after.effects) if (!before.effects.has(id)) lines.push(line(`effect-${id}`, `Effect added: ${label(id)} ×${now.amount}`, now.value));
  return lines;
}

function lookChanges(from: ForgeDesign, to: ForgeDesign): ChangeLine[] {
  const lines: ChangeLine[] = [];
  if (from.name !== to.name) lines.push(line("name", `Name: ${to.name}`, null));
  if (JSON.stringify(from.scene) !== JSON.stringify(to.scene) || (from.picture ?? null) !== (to.picture ?? null)) lines.push(line("art", "Art changed", null));
  if (from.flavor !== to.flavor) lines.push(line("flavor", "Flavor text changed", null));
  if (from.foil !== to.foil) lines.push(line("foil", to.foil ? "Foil printing on" : "Foil printing off", null));
  return lines;
}

/**
 * Every change from `from` to `to`: the priced ones first, each with what it does to the cost, then the ones the cost
 * ignores (name, art, flavor, foil), then the Focus cost itself when it moved. [] when nothing changed.
 */
export function changeList(from: ForgeDesign, to: ForgeDesign): ChangeLine[] {
  const lines = [...rulesChanges(from, to, pricedOf(from), pricedOf(to)), ...lookChanges(from, to)];
  const was = costOf(from), now = costOf(to);
  if (was !== now) lines.push(line("cost", `Focus cost ${was} → ${now}`, null));
  return lines;
}

/** A change as one line of text, its price in brackets: "Zone High → Low (−0.5)". */
export const changeText = (change: ChangeLine) => change.delta === null || change.delta === 0 ? change.text : `${change.text} (${formatFocus(change.delta, true)})`;
