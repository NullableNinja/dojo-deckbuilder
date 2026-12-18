/**
 * Custom cards: a table may bring its own cards (the Card Forge's), as compact specs checked against a menu
 * (content/card-forge.json, passed in as data.forge). The engine builds each spec into a printed-card record and an
 * effect program, so a forged card plays through the same rules as any other card. Nothing here knows a card by name,
 * and anything outside the menu's ranges is refused rather than guessed.
 *
 * A spec: { catalogId: "FORGE-…", name, kind: "Attack" | "Defense" | "Kata", zone?, power?, effects: [{ id, amount }],
 * flavor?, art? }. A Kata has no zone or power. `flavor` and `art` (the designer's scene of cast and props) are
 * presentation only: they are bounded, carried on the card and never read by the rules.
 *
 * A forged card plays as a Second Printing effect program (data built by createSecondPrintingData, which carries
 * `secondPrinting`): the spec compiles, through the menu's `secondPrinting` entries, to one ability on the kind's
 * trigger whose operations are the chosen effects in order. The program is checked by the interpreter's own
 * inspection, so a forged card runs on exactly the rules printed cards run on. (First Printing effect records were
 * retired with that printing, cut-over M12.)
 */
import { inspectCardProgram } from "./effects/effect-program.mjs";

const ID = /^FORGE-[A-Z0-9]{1,16}$/;
const SLUG = /^[a-z0-9][a-z0-9_-]{0,47}$/;
const int = (value) => (Number.isInteger(value) ? value : NaN);
const effectOf = (menu, id) => menu.effects.find((effect) => effect.id === id);
const weightOf = (effect, kind) => effect.weightByKind?.[kind] ?? effect.weight;

/** What one chosen effect adds to a spec's Focus cost, before rounding: its weight for the kind times its amount. */
export function customEffectCost(menu, kindName, entry) {
  const effect = effectOf(menu, entry?.id);
  return effect ? weightOf(effect, kindName) * entry.amount : 0;
}

/** What a spec is priced from, before rounding: the power, the kind's base, the zone's cost, each effect's weight x amount. */
function pricedParts(menu, spec) {
  const kind = menu.kinds[spec.kind];
  const parts = [];
  if (kind?.stat) parts.push({ label: `${kind.stat} ${spec.power}`, value: spec.power });
  parts.push({ label: spec.kind, value: kind?.baseCost ?? 1 });
  const zone = kind?.zone ? menu.zoneCost?.[spec.zone] ?? 0 : 0;
  if (zone) parts.push({ label: `${spec.zone} zone`, value: zone });
  for (const entry of spec.effects ?? []) {
    const effect = effectOf(menu, entry.id);
    if (effect) parts.push({ label: `${effect.label} ×${entry.amount}`, value: customEffectCost(menu, spec.kind, entry) });
  }
  return parts;
}

/** Menu weights are decimals; sums are taken to a thousandth, so 0.1 × 3 + 0.7 is 1, not 1.0000000000000002. */
const THOUSANDTHS = 1000;
const toThousandths = (value) => Math.round(value * THOUSANDTHS) / THOUSANDTHS;
const rawCostOf = (parts) => toThousandths(parts.reduce((sum, part) => sum + part.value, 0));

/** The Focus cost the menu sets for a spec: its priced parts summed, rounded up to a whole number, at most maxCost. */
export function customCardCost(menu, spec) {
  return Math.min(menu.maxCost, Math.ceil(rawCostOf(pricedParts(menu, spec))));
}

/**
 * The Focus cost of a spec, part by part: the priced parts, then what rounding up adds and what the cap takes off, so
 * the parts add up to customCardCost (to the thousandth).
 * [{ label: "Attack Power 4", value: 4 }, { label: "Attack", value: 1 }, { label: "Weaken their next Attack ×1", value: 0.5 }, { label: "Rounded up", value: 0.5 }]
 */
export function customCardCostParts(menu, spec) {
  const parts = pricedParts(menu, spec);
  const raw = rawCostOf(parts);
  const rounded = Math.ceil(raw);
  const cost = customCardCost(menu, spec);
  if (rounded > raw) parts.push({ label: "Rounded up", value: toThousandths(rounded - raw) });
  if (cost < rounded) parts.push({ label: `Capped at ${menu.maxCost}`, value: cost - rounded });
  return parts;
}

// ---------- A spec as an effect program ----------

const fill = (text, amount) => text.replaceAll("{n}", String(amount)).replaceAll("{cards}", amount === 1 ? "card" : "cards").replaceAll("{cuts}", amount === 1 ? "Cut" : "Cuts");

/** Why a spec cannot be written as a Second Printing program: a menu entry with no `secondPrinting` form. [] when it can. */
export function customCardProgramProblems(menu, spec) {
  const problems = [];
  if (!menu?.kinds?.[spec?.kind]?.secondPrinting) problems.push(`kind ${spec?.kind} has no Second Printing form`);
  for (const entry of spec?.effects ?? []) if (!effectOf(menu, entry?.id)?.secondPrinting) problems.push(`effect ${entry?.id} has no Second Printing form`);
  return problems;
}

/**
 * The Second Printing effect program for a spec: one ability on the kind's trigger ("onHit", "onBlock", "onPlay")
 * doing each chosen effect in order, amounts from the spec (negated for a penalty such as "weaken"). A spec outside
 * the menu, or with an entry that has no Second Printing form, throws.
 * [{ id: "forge-ability", trigger: "onHit", action: "conditional", target: "self", then: [{ action: "draw", target: "self", amount: 1 }] }]
 */
export function customCardProgram(menu, spec) {
  const problems = [...customCardProblems(menu, spec), ...customCardProgramProblems(menu, spec)];
  if (problems.length) throw new Error(`Custom card ${spec?.catalogId ?? "?"} has no Second Printing program: ${problems.join(", ")}`);
  const then = spec.effects.map((entry) => {
    const effect = effectOf(menu, entry.id);
    return { ...effect.secondPrinting.op, amount: effect.negative ? -entry.amount : entry.amount };
  });
  return [{ id: "forge-ability", trigger: menu.kinds[spec.kind].secondPrinting.trigger, action: "conditional", target: "self", then }];
}

/** The rules text for a spec: "On Hit: give the opponent 1 Paper Cut; then draw 1 card." */
export function customCardProgramText(menu, spec) {
  const parts = (spec.effects ?? []).map((entry) => fill(effectOf(menu, entry.id).secondPrinting.text, entry.amount));
  return parts.length ? `${menu.kinds[spec.kind].secondPrinting.label}: ${parts.join("; then ")}.` : "";
}

/**
 * A spec as a Second Printing card and its program. The card is the printed-card record buildCustomCard makes, in the
 * Second Printing's shape (its family as designType, its trigger label). Throws when the spec is outside the menu or
 * its program would not run.
 */
export function buildCustomProgramCard(menu, spec) {
  const { card: printed } = buildCustomCard(menu, spec);
  const form = menu.kinds[spec.kind].secondPrinting;
  const card = { ...printed, designType: spec.kind, triggerLabel: form.label.toUpperCase(), edition: "second-printing" };
  const program = customCardProgram(menu, spec);
  const reasons = inspectCardProgram(card, program);
  if (reasons.length) throw new Error(`Custom card ${spec.catalogId}'s Second Printing program does not run: ${reasons.join(", ")}`);
  return { card, program };
}

/** Why a spec cannot be built, or [] when it can. */
export function customCardProblems(menu, spec) {
  const problems = [];
  if (!menu) return ["no Card Forge menu"];
  if (!spec || typeof spec !== "object") return ["not a card"];
  const kind = menu.kinds[spec.kind];
  if (!ID.test(String(spec.catalogId))) problems.push("catalogId");
  if (typeof spec.name !== "string" || !spec.name.trim() || spec.name.length > 40) problems.push("name");
  if (!kind) problems.push("kind");
  if (kind?.zone && !menu.zones.includes(spec.zone)) problems.push("zone");
  if (kind?.stat && !(int(spec.power) >= kind.min && int(spec.power) <= kind.max)) problems.push("power");
  const effects = Array.isArray(spec.effects) ? spec.effects : [];
  if (!Array.isArray(spec.effects) || effects.length > menu.maxEffects || effects.length < (kind?.minEffects ?? 0)) problems.push("effects");
  if (new Set(effects.map((entry) => entry?.id)).size !== effects.length) problems.push("an effect twice");
  for (const entry of effects) {
    const effect = effectOf(menu, entry?.id);
    if (!effect || !effect.kinds.includes(spec.kind)) problems.push(`effect ${entry?.id}`);
    else if (!(int(entry.amount) >= effect.min && int(entry.amount) <= effect.max)) problems.push(`${entry.id} amount`);
  }
  return problems;
}

const clamp = (value, min, max, fallback) => { const number = Number(value); return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback; };
/** The designer's art scene, bounded: up to 6 layers of cast or props and an optional backdrop (presentation only). */
function cleanArt(art) {
  const layers = Array.isArray(art?.scene?.layers) ? art.scene.layers : [];
  return {
    scene: {
      layers: layers.slice(0, 6).filter((layer) => layer && (layer.kind === "cast" || layer.kind === "prop") && SLUG.test(String(layer.id))).map((layer) => ({
        kind: layer.kind, id: String(layer.id), pose: typeof layer.pose === "string" && SLUG.test(layer.pose) ? layer.pose : null,
        x: clamp(layer.x, 0, 1, 0.5), y: clamp(layer.y, 0, 1, 1), scale: clamp(layer.scale, 0.3, 2.5, 1), flip: Boolean(layer.flip),
      })),
      // A backdrop is a named paper (drawn by the app from its tokens); carried only when one is chosen.
      ...(SLUG.test(String(art?.scene?.backdrop ?? "")) ? { backdrop: art.scene.backdrop } : {}),
    },
  };
}

/**
 * A spec as a printed-card record: its Focus cost, stats, zone, timing, rules text and art, in its own "Forge" deck.
 * buildCustomProgramCard adds the program it plays. Throws when the spec is outside the menu.
 */
export function buildCustomCard(menu, spec) {
  const problems = customCardProblems(menu, spec);
  if (problems.length) throw new Error(`Custom card ${spec?.catalogId ?? "?"} is outside the Card Forge menu: ${problems.join(", ")}`);
  const kind = menu.kinds[spec.kind];
  const card = {
    catalogId: spec.catalogId, id: spec.catalogId.toLowerCase(), name: spec.name.trim(), cardType: "Technique", subtype: spec.kind, category: spec.kind,
    // Its own deck: never filtered by a career card pool, and in the Market only when the table places it there.
    deck: "Forge", fpCost: customCardCost(menu, spec), focusValue: menu.focusValue, zone: kind.zone ? spec.zone : null, timing: kind.secondPrinting.timing,
    rulesText: customCardProgramText(menu, spec), flavorText: typeof spec.flavor === "string" ? spec.flavor.slice(0, 140) : "",
    stats: kind.stat ? { [kind.stat]: String(spec.power) } : {}, tags: [spec.kind, "Forge"], custom: true, image: null, art: cleanArt(spec.art),
  };
  return { card };
}

const cache = new WeakMap();
/**
 * The data a table plays with when it brings custom cards: a patched copy; the canonical data is never mutated. Only
 * Second Printing data (createSecondPrintingData) can take them: a forged card plays as an effect program.
 */
export function applyCustomCards(data, specs) {
  if (!specs?.length) return data;
  if (!data.secondPrinting) throw new Error("Custom cards play only on Second Printing data (createSecondPrintingData): the First Printing is retired");
  const key = JSON.stringify(specs);
  const known = cache.get(data)?.get(key);
  if (known) return known;
  const patched = withProgramCards(data, specs);
  if (!cache.has(data)) cache.set(data, new Map());
  cache.get(data).set(key, patched);
  return patched;
}

/** No forged card may take the catalog ID of a card already on the table. */
function checkNewIds(data, cards) {
  const ids = new Set(data.cards.map((card) => card.catalogId));
  for (const card of cards) { if (ids.has(card.catalogId)) throw new Error(`Custom card ${card.catalogId} is already on the table`); ids.add(card.catalogId); }
}

/** Each forged card with its effect program (and no effect records, like every Second Printing card). */
function withProgramCards(data, specs) {
  const built = specs.map((spec) => buildCustomProgramCard(data.forge, spec));
  checkNewIds(data, built.map((entry) => entry.card));
  const cards = [...data.cards, ...built.map((entry) => entry.card)];
  const cardEffectById = new Map(data.cardEffectById);
  const programs = new Map(data.secondPrinting.programs);
  for (const { card, program } of built) { cardEffectById.set(card.catalogId, { name: card.name, effects: [] }); programs.set(card.catalogId, program); }
  return {
    ...data, cards, byId: new Map(cards.map((card) => [card.catalogId, card])), cardEffectById,
    cardEffects: { ...data.cardEffects, cards: Object.fromEntries(cardEffectById) },
    secondPrinting: { ...data.secondPrinting, programs }, customCardsApplied: built.map((entry) => entry.card.catalogId),
  };
}

/** Where a table's custom cards go: "deck" (a seat's deck, by position: the Forge's test bench) or "market". */
const CUSTOM_CARD_PLACEMENTS = /* @__PURE__ */ Object.freeze(["deck", "market"]);
/** The menu's Market numbers (content/card-forge.json `market`), with the plan's defaults for an older menu. */
export const marketRules = (menu) => ({ copiesEach: 1, openingRow: 1, maxCards: 5, ...(menu?.market ?? {}) });

/** The placement option: "deck" unless the table asks for "market"; anything else is refused. */
export function normaliseCustomCardPlacement(requested) {
  if (requested === undefined || requested === null) return "deck";
  if (!CUSTOM_CARD_PLACEMENTS.includes(requested)) throw new Error(`Table option customCardPlacement must be one of ${CUSTOM_CARD_PLACEMENTS.join(", ")}`);
  return requested;
}

const MAX_TABLE_SPECS = 12;
/**
 * The table option: up to 12 specs, or null. Their content is checked when the table is built. A Market-placed table
 * keeps only the first `market.maxCards` (the Forge Five): any more are cut, in the order they came.
 */
export function normaliseCustomCardsOption(requested, placement = "deck", menu = null) {
  if (requested === undefined || requested === null) return null;
  if (!Array.isArray(requested) || requested.length > MAX_TABLE_SPECS || requested.some((spec) => !spec || typeof spec !== "object")) throw new Error(`Table option customCards must be an array of up to ${MAX_TABLE_SPECS} card specs`);
  const kept = placement === "market" ? requested.slice(0, marketRules(menu).maxCards) : requested;
  return kept.length ? kept.map((spec) => ({ ...spec, effects: (spec.effects ?? []).map((entry) => ({ id: entry.id, amount: entry.amount })) })) : null;
}

/** The comparable part of a program operation: a status by name, anything else by its action. */
const operationKey = (op) => (op?.status ? `status:${op.status}` : op?.action ?? "");
/** Every operation in a program, nested ones (`then`, `else`) included. */
const operationsOf = (steps) => (Array.isArray(steps) ? steps : []).flatMap((step) => (step && typeof step === "object" ? [step, ...operationsOf(step.then), ...operationsOf(step.else)] : []));
const printedProgram = (data, catalogId) => (data.programs instanceof Map ? data.programs.get(catalogId) : data.programs?.[catalogId]) ?? [];

/**
 * The printed cards a spec is "priced like": printed Techniques of the same kind, nearest in Focus cost, then in power
 * (Attack Power or Guard), then sharing the most effects (by program operation); ties go by catalog ID, so the answer
 * is always the same. `data` is { forge (the menu), cards, programs (by catalog ID: a Map or a plain object) }: the
 * Second Printing's printed cards and their effect programs.
 */
export function nearestPrintedCards(data, spec, count = 2) {
  const menu = data.forge;
  const kind = menu.kinds[spec.kind];
  const cost = customCardCost(menu, spec);
  const wanted = new Set((spec.effects ?? []).map((entry) => operationKey(effectOf(menu, entry.id)?.secondPrinting?.op)));
  const stat = (card) => Number(card.stats?.[kind.stat]) || 0;
  return data.cards
    .filter((card) => !card.custom && card.cardType === "Technique" && card.subtype === spec.kind)
    .map((card) => ({
      card,
      costGap: Math.abs(Number(card.fpCost) - cost),
      powerGap: kind?.stat ? Math.abs(stat(card) - spec.power) : 0,
      shared: new Set(operationsOf(printedProgram(data, card.catalogId)).map(operationKey).filter((key) => wanted.has(key))).size,
    }))
    .sort((a, b) => a.costGap - b.costGap || a.powerGap - b.powerGap || b.shared - a.shared || a.card.catalogId.localeCompare(b.card.catalogId))
    .slice(0, count)
    .map(({ card, shared }) => ({ catalogId: card.catalogId, name: card.name, fpCost: Number(card.fpCost), power: kind?.stat ? stat(card) : null, shared }));
}
