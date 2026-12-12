// How the Card Forge walks a player through a card (docs/card-forge-v6-plan.md): five steps, one decision each (Type,
// Power, Effect, Look, Finish), a fresh name and a picture that fits for every new card, the six recipes, and where the
// finished card goes (the Market by default, or just My cards). Pure and framework-free, so Node tests it. Everything
// it says about a card's rules or price comes from app/forge/card-forge.ts, which asks the engine; the recipes, first picks,
// pictures and game words are data (content/forge-recipes.json, content/forge-guide.json).
import recipesJson from "../../content/forge-recipes.json" with { type: "json" };
import guideJson from "../../content/forge-guide.json" with { type: "json" };
import { cleanDesign, costOf, effectsFor, FORGE_MENU, randomName, type ForgeDesign, type ForgeKind, type MenuEffect } from "./card-forge.ts";
import { activeFive, type Binder } from "./forge-binder.ts";
import { cleanScene, type Scene } from "./forge-scene.ts";

// ---------- Steps ----------

export const FORGE_STEPS = ["type", "power", "effect", "look", "finish"] as const;
export type ForgeStep = (typeof FORGE_STEPS)[number];
export const STEP_TITLES: Record<ForgeStep, string> = { type: "Type", power: "Power", effect: "Effect", look: "Look", finish: "Finish" };
export const isForgeStep = (value: unknown): value is ForgeStep => FORGE_STEPS.includes(value as ForgeStep);
export const stepNumber = (step: ForgeStep) => FORGE_STEPS.indexOf(step) + 1;
/** The step after (1) or before (-1) this one, or null at either end. */
export function stepBeside(step: ForgeStep, by: 1 | -1): ForgeStep | null {
  return FORGE_STEPS[FORGE_STEPS.indexOf(step) + by] ?? null;
}

/** The Forge's screens: its home, the builder, a saved card, My cards, the recipes and the two Gold Star doors. */
export type ForgeScreen = "home" | "build" | "card" | "binder" | "recipes" | "improve" | "fighter";

// ---------- Data ----------

type Recipe = { id: string; pitch: string; design: Partial<ForgeDesign> };
type Guide = {
  firstPicks: Record<ForgeKind, string[]>;
  pictures: Record<ForgeKind, Record<string, Scene>>;
  terms: Record<string, { line: string; glossary: string }>;
};
const GUIDE = guideJson as unknown as Guide;

/** The recipes: finished, fairly priced cards to start from, each cleaned through the Forge's own rules. */
export const RECIPES = (recipesJson as unknown as { recipes: Recipe[] }).recipes.map((recipe) => ({ id: recipe.id, pitch: recipe.pitch, design: cleanDesign(recipe.design) }));
export type ForgeRecipe = (typeof RECIPES)[number];

/** A game word's one-line definition and its Glossary entry, or null for a word the Forge does not define. */
export const forgeTerm = (word: string) => GUIDE.terms[word] ?? null;

// ---------- Names and pictures ----------

/** A random name of this type that no card in `taken` already has (after a few tries, any random name). */
export function freshName(kind: ForgeKind, taken: Iterable<string>, random: () => number = Math.random) {
  const names = new Set([...taken].map((name) => name.toLocaleLowerCase()));
  let name = randomName(kind, random);
  for (let tries = 0; tries < 12 && names.has(name.toLocaleLowerCase()); tries += 1) name = randomName(kind, random);
  return name;
}

/** The picture the Forge draws for a type and zone (a Kata has one for every zone). */
export function fittingScene(kind: ForgeKind, zone: string): Scene {
  const pictures = GUIDE.pictures[kind] ?? {};
  return cleanScene(pictures[zone] ?? pictures.Any ?? Object.values(pictures)[0]);
}

/** What the Forge still chooses for the player: the name and the picture, until the player changes them. */
export type AutoParts = { name: boolean; art: boolean };
export const ALL_AUTO: AutoParts = { name: true, art: true };
export const NO_AUTO: AutoParts = { name: false, art: false };

/** A new card: an Attack to the Mid with power 2 and no effect yet, a fresh name and a picture that fits. */
export function newDesign(taken: Iterable<string>, random: () => number = Math.random): ForgeDesign {
  return cleanDesign({ name: freshName("Attack", taken, random), kind: "Attack", zone: "Mid", power: 2, effects: [], flavor: "", scene: fittingScene("Attack", "Mid"), foil: false, picture: null });
}

/**
 * A change to the design. While the Forge still owns the name or the picture, a new type renames the card and a new
 * type or zone redraws the picture, so a Defense is never left called "…Uppercut" with a punch on it.
 */
export function withChange(design: ForgeDesign, patch: Partial<ForgeDesign>, auto: AutoParts, taken: Iterable<string>, random: () => number = Math.random): ForgeDesign {
  const next = cleanDesign({ ...design, ...patch });
  const retyped = next.kind !== design.kind;
  const rezoned = next.zone !== design.zone;
  return cleanDesign({
    ...next,
    ...(auto.name && retyped && !("name" in patch) ? { name: freshName(next.kind, taken, random) } : {}),
    ...(auto.art && (retyped || rezoned) && !("scene" in patch) && !next.picture ? { scene: { ...fittingScene(next.kind, next.zone), ...(next.scene.backdrop ? { backdrop: next.scene.backdrop } : {}) } } : {}),
  });
}

/** A recipe's design, under its own name unless a card in `taken` already has it (then a fresh one). */
export function recipeDesign(recipe: ForgeRecipe, taken: Iterable<string>, random: () => number = Math.random): ForgeDesign {
  const names = new Set([...taken].map((name) => name.toLocaleLowerCase()));
  return names.has(recipe.design.name.toLocaleLowerCase()) ? { ...recipe.design, name: freshName(recipe.design.kind, taken, random) } : recipe.design;
}

// ---------- Effects ----------

/** Who an effect lands on: "them" (the other fighter) or "you". Read from the effect's own program operation in the menu. */
export function effectSide(effect: MenuEffect): "them" | "you" {
  return effect.secondPrinting.op.target === "opponent" ? "them" : "you";
}

/** The Effect step's lists for a type: the first picks, then the rest grouped by who they land on. */
export function effectChoices(kind: ForgeKind) {
  const offered = effectsFor(kind);
  const picks = (GUIDE.firstPicks[kind] ?? []).flatMap((id) => offered.filter((effect) => effect.id === id));
  const more = offered.filter((effect) => !picks.includes(effect));
  return { picks, onThem: more.filter((effect) => effectSide(effect) === "them"), onYou: more.filter((effect) => effectSide(effect) === "you") };
}

/** A whole or half Focus amount as a price chip says it: "+1", "+½", "+1½". */
export function priceStep(value: number) {
  const whole = Math.floor(Math.abs(value));
  const half = Math.abs(value) - whole >= 0.5 ? "½" : "";
  return `${value < 0 ? "−" : "+"}${whole || !half ? whole : ""}${half}`;
}

// ---------- What the card is, in a line ----------

/** "Attack · Low · Power 3", "Defense · Mid · Guard 2" or "Kata · on your turn". */
export function kindLine(design: ForgeDesign) {
  const kind = FORGE_MENU.kinds[design.kind];
  if (!kind.zone) return `${design.kind} · on your turn`;
  return `${design.kind} · ${design.zone} · ${design.kind === "Defense" ? "Guard" : "Power"} ${design.power}`;
}

/** What each step has decided so far, for the step list beside the builder. */
export function stepSummary(design: ForgeDesign, step: ForgeStep) {
  const kind = FORGE_MENU.kinds[design.kind];
  switch (step) {
    case "type": return kind.zone ? `${design.kind} · ${design.zone}` : design.kind;
    case "power": return kind.stat ? `${design.kind === "Defense" ? "Guard" : "Power"} ${design.power} · costs ${costOf(design)}` : `Costs ${costOf(design)}`;
    case "effect": return design.effects.length ? design.effects.map((chosen) => FORGE_MENU.effects.find((effect) => effect.id === chosen.id)?.label ?? chosen.id).join(", ") : "Optional";
    case "look": return design.name;
    case "finish": return "Save, then play it";
  }
}

// ---------- Where it goes ----------

export type Destination = "market" | "binder";

/**
 * What Save does with the destination chosen. `room`: the card takes an open Forge Five slot. `swap`: every slot is full,
 * so a starred card has to be picked to make room (`out` once one is). `stays`: it is already in the Forge Five.
 * `binder`: My cards only. `blocked`: it cannot join the Market (it is not ready, or it is a
 * design that needs reforging for the Second Printing), so it saves to My cards and says why.
 */
export type FinishPlan =
  | { kind: "room"; slot: number }
  | { kind: "swap"; out: string | null }
  | { kind: "stays"; slot: number }
  | { kind: "binder" }
  | { kind: "blocked"; reason: string };

export function finishPlan({ dest, binder, slots, uid, swapOut, blockedBy }: { dest: Destination; binder: Binder; slots: number; uid: string | null; swapOut: string | null; blockedBy: string | null }): FinishPlan {
  const five = activeFive(binder, slots);
  const slot = uid ? five.indexOf(uid) : -1;
  if (slot >= 0) return { kind: "stays", slot: slot + 1 };
  if (dest === "binder") return { kind: "binder" };
  if (blockedBy) return { kind: "blocked", reason: blockedBy };
  if (five.length < slots) return { kind: "room", slot: five.length + 1 };
  return { kind: "swap", out: swapOut && five.includes(swapOut) ? swapOut : null };
}

/** The Finish step's checklist: what is true of the card, in plain words. */
export function finishChecklist(design: ForgeDesign) {
  const kind = FORGE_MENU.kinds[design.kind];
  return [
    `${kind.zone ? `${design.kind}, ${design.zone}` : design.kind}: plays by the rules`,
    `Costs ${costOf(design)} Focus to buy: a fair price for what it does`,
    "Rules written by the Forge",
    `Named “${design.name}”`,
  ];
}
