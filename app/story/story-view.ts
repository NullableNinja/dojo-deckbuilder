// What the Story Mode v2 screens show, read from the chapter run (framework §7, §8.2). Framework-free so it is tested in
// Node. Every rule stays in engine/story: this file only names things (space kinds, effect words), classifies the
// decision the engine is waiting on, and asks the engine itself where a die would land (by stepping a copy of the run:
// `step` is pure), so nothing here prices, scores or moves anything. It never branches on a story, chapter or fighter id.
import { COUNTED_GOALS, GOAL_NOTES, GOAL_WORDS, type GoalRole } from "./story-goal-words.ts";
import { bossPreview, choiceBlockedReason, describe, legalActions, reachableBouts, runReceipt, step } from "../../engine/story/chapter-run.mjs";
import { companionsOf } from "../../engine/story/dice.mjs";
import { gambleShares } from "../../engine/story/events.mjs";
import { sceneTree } from "../../engine/story/scenes.mjs";
import { conditionMet } from "../../engine/story/conditions.mjs";
import { runFacts } from "../../engine/story/run-state.mjs";
import { resolveSpeaker } from "../../engine/story/package.mjs";
import { softFailure } from "../platform/soft-failure.ts";
import type { BoutToPlay } from "./story-bout-play.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type RunEnv = { pkg: any; catalog: unknown };
export type RunState = any;
export type RunAction = Record<string, unknown> & { type: string };
export type LogEntry = Record<string, unknown> & { kind: string };
export type Effect = Record<string, unknown> & { kind: string; amount?: number | "full" };
export type Option = { label: string; text?: string; effects?: Effect[]; walkAway?: boolean; card?: string; deskItem?: string; perk?: string; board?: boolean; tags?: string[]; rarity?: string; unlocked?: string | null; internal?: string; gamble?: { label: string; weight?: number; effects?: Effect[] }[]; requires?: unknown };
/** Names the screens need from outside the run: a fighter or card id to its printed name. */
export type Names = { fighter: (id: string) => string; card: (id: string) => string };

// ---------- Spaces ----------

/** Each space kind's printed name and the glyph id the board draws (app/story/story-board.tsx draws the glyphs). */
const SPACE_WORDS: Record<string, { name: string; short: string }> = {
  start: { name: "Front Desk", short: "Start" }, bout: { name: "Fight", short: "Fight" }, elite: { name: "Elite fight", short: "Elite" },
  "boss-gate": { name: "Boss Gate", short: "Boss" }, event: { name: "Event", short: "Event" }, shop: { name: "Bake Sale", short: "Stall" },
  rest: { name: "Rest stop", short: "Rest" }, training: { name: "Training", short: "Train" }, story: { name: "Story stop", short: "Story" },
  treasure: { name: "Lost Property", short: "Lost" }, hazard: { name: "Hazard", short: "Hazard" }, crossroads: { name: "Crossroads", short: "Cross" },
  shortcut: { name: "Shortcut tube", short: "Tube" }, witness: { name: "Witness", short: "Witness" }, door: { name: "Door", short: "Door" }, key: { name: "Key", short: "Key" },
  carbon: { name: "Carbon challenge", short: "Carbon" },
};
export const spaceName = (kind: string) => SPACE_WORDS[kind]?.name ?? kind.replace(/-/g, " ").replace(/^./, (letter) => letter.toUpperCase());

/**
 * Story's own words for the titles the engine gives two spaces (docs/cleanup/story-ladder-overlap.md §4): the Supply
 * Closet is the Ladder's office word, and Story's shop is a board-game stall, not surplus stock. Presentation only.
 */
const STORY_TITLES: Record<string, string> = { "Supply Closet": spaceName("treasure"), "Surplus Supply": spaceName("shop") };
export const choiceTitle = <T extends string | undefined>(title: T) => (title && STORY_TITLES[title]) || title;

/** The board's spaces as the engine describes them, with a visited state the board draws: ahead, passed or landed. */
export function boardSpaces(described: { spaces: any[]; peg: string }) {
  return described.spaces.map((space) => ({
    ...space,
    name: space.label ?? spaceName(space.kind),
    mark: space.id === described.peg ? "here" : space.visited > 0 ? "landed" : space.passed > 0 ? "passed" : "ahead",
  })) as (any & { name: string; mark: "here" | "landed" | "passed" | "ahead" })[];
}

/** The board's paths: the package's edges between spaces. */
export const boardEdges = (env: RunEnv, chapterId: string): [string, string][] => {
  const board = env.pkg.chapters.get(chapterId)?.board;
  return board?.edges ?? [...(board?.tiles?.values?.() ?? [])].flatMap((tile: any) => (tile.next ?? []).map((to: string) => [tile.id, to]));
};

// ---------- Effects and options (the cost is shown before you choose) ----------

const signed = (amount: number) => `${amount > 0 ? "+" : "−"}${Math.abs(amount)}`;
const NUMERIC_NAMES: Record<string, string> = { xp: "XP", receipts: "Receipts", hp: "HP", maxHp: "max HP", focus: "Focus next bout" };

/** A run modifier's stat in words (camelCase ids read as words when they have no entry). */
const STAT_WORDS: Record<string, string> = { nextMovePips: "on your next move", opponentHp: "opponent HP in bouts", boutFocus: "Focus in every bout", xpBonus: "XP on gains", receiptBonus: "Receipts on gains", shopDiscount: "off at the Bake Sale", lapBonus: "HP and XP at a new lap", healOnWin: "of damage healed after a win" };
const STATE_WORDS: Record<string, string> = { closed: "Closes", open: "Opens", restock: "Restocks" };
const statWords = (stat: string) => STAT_WORDS[stat] ?? stat.replace(/([A-Z])/g, " $1").toLowerCase();

function modifierWords(stat: string, amount: number): string {
  if (stat === "opponentHp") return `${signed(-amount)} ${statWords(stat)}`;
  if (Math.abs(amount) < 1) return `${signed(Math.round(amount * 100))}% ${statWords(stat)}`;
  return `${signed(amount)} ${statWords(stat)}`;
}

/** Where a `move` effect takes the peg: so many spaces, somewhere in a range, or to the nearest space of a kind. */
function moveWords(effect: Effect): string {
  const to = effect.to as { nearest?: string } | undefined;
  if (to?.nearest) return `Move to the nearest ${spaceName(to.nearest)}`;
  const range = effect.range as number[] | undefined;
  if (Array.isArray(range) && range.length === 2) return `Move ${range[0]}–${range[1]} spaces`;
  const steps = Number(effect.steps);
  if (Number.isInteger(steps) && steps !== 0) return steps > 0 ? `Move ${steps} ahead` : `Move ${-steps} back`;
  return "Move";
}

/** What a `bout.next` effect does to the next bout, seat by seat (the numbers are the effect's own). */
function boutNextWords(effect: Effect): string {
  const who = effect.seat === "opponent" ? "Next opponent" : "Next bout";
  const parts = (["hp", "focus"] as const).filter((stat) => typeof effect[stat] === "number" && effect[stat] !== 0)
    .map((stat) => `${signed(Number(effect[stat]))} ${stat === "hp" ? "HP" : "Focus"}`);
  return parts.length ? `${who}: ${parts.join(", ")}` : "Changes your next bout";
}

/** One effect in a few words, or null for bookkeeping the player does not need (flags). */
export function effectWords(effect: Effect, names?: Names): string | null {
  const amount = effect.amount;
  if (effect.kind === "hp" && amount === "full") return "Full heal";
  if (effect.kind in NUMERIC_NAMES && typeof amount === "number") return `${signed(amount)} ${NUMERIC_NAMES[effect.kind]}`;
  switch (effect.kind) {
    case "card.add": {
      const card = effect.cardId && names ? names.card(String(effect.cardId)) : null;
      if (effect.to === "equipment") return `Equip ${card ?? "a random item"} for the next bout`;
      return card ? `Add ${card}` : effect.offer ? `Pick 1 of ${effect.offer} cards` : "Add a card";
    }
    case "card.remove": return "Shred a card";
    case "card.copy": return "Copy a card";
    case "card.fromDeck": return "Pick a card from your deck";
    case "deskItem.add": return effect.offer ? `Pick 1 of ${effect.offer} Desk Items` : "A Desk Item";
    case "token.add": return `${signed(Number(effect.amount ?? 1))} ${String(effect.token).replace(/([A-Z])/g, " $1").toLowerCase()}`;
    case "dice.add": return "A new die for your tray";
    case "modifier": return typeof amount === "number" ? modifierWords(String(effect.stat), amount) : null;
    case "move": return moveWords(effect);
    case "board.plant": return effect.tileKind ? `Puts a ${spaceName(String(effect.tileKind))} ahead` : "Changes the board";
    case "board.swap": return "Shuffles spaces ahead";
    case "board.door": return effect.state === "open" ? (effect.all ? "Opens all doors" : "Opens a door") : "Changes the board";
    case "board.state": return effect.nearest && effect.state ? `${STATE_WORDS[String(effect.state)] ?? "Changes"} the nearest ${spaceName(String(effect.nearest))}` : "Changes the board";
    case "board.reveal": return typeof effect.ahead === "number" ? `Reveals ${effect.ahead} spaces ahead` : "Reveals spaces ahead";
    case "bout.next": return boutNextWords(effect);
    case "bout.now": return "A fight, now";
    case "iou": return `IOU: ${String(effect.label ?? "due later")}`;
    case "curse.add": return "A curse";
    case "curse.clear": return "Clears curses";
    case "event.next": case "event.draw": return "Something follows";
    case "objective.progress": return "Goal progress";
    default: return null;
  }
}

/** An option split into what it costs (first, as the plan asks) and what it gives. */
export function optionView(option: Option, names?: Names) {
  const effects = option.effects ?? [];
  const costs = effects.filter((effect) => typeof effect.amount === "number" && effect.amount < 0 && effect.kind in NUMERIC_NAMES).map((effect) => effectWords(effect, names)!).filter(Boolean);
  const gains = effects.filter((effect) => !(typeof effect.amount === "number" && effect.amount < 0 && effect.kind in NUMERIC_NAMES)).map((effect) => effectWords(effect, names)).filter(Boolean) as string[];
  const gamble = gambleShares(option.gamble ?? []).map((outcome: { label: string; share: number }) => `${outcome.label} ${Math.round(outcome.share * 100)}%`);
  const label = option.card && names && option.label === option.card ? names.card(option.card) : option.label;
  return { label, text: option.text ?? null, costs, gains, gamble, walkAway: Boolean(option.walkAway), nothing: !costs.length && !gains.length && !gamble.length };
}

/** The same printed Desk Item terms are used before picking one, on the board, and when carrying a Keepsake. */
export function deskItemView(env: RunEnv, id: string, names?: Names) {
  const item = env.pkg.deskItems.get(id);
  const effects = ((item?.effects ?? []) as Effect[]).map((effect) => {
    if (effect.kind === "dice.add" && effect.die) return `Add ${env.pkg.dice.get(effect.die)?.name ?? "a die"} to the tray`;
    return effectWords(effect, names);
  }).filter(Boolean) as string[];
  return { name: item?.name ?? id, effects };
}

// ---------- A space's info sheet (the engine's spaceInfo, in words) ----------

export type SpaceInfo = { id: string; kind: string; lap?: boolean; label: string | null; wing: string | null; land: any; extra: Effect[]; pass: Effect[]; passDeals: boolean; exact: Effect[]; objective: GoalRole | null; visited: number; passed: number; here: boolean };
type SpaceRow = { heading: string; lines: string[] };

const BOUT_KIND_WORDS: Record<string, string> = { fight: "a fight", elite: "an elite fight", boss: "the boss fight" };
const listWords = (effects: Effect[], names?: Names) => effects.map((effect) => effectWords(effect, names)).filter(Boolean) as string[];

/** What landing on the space does now, in a line or two. */
function landingLines(land: any, names?: Names): string[] {
  switch (land?.does) {
    case "bout": return [`Starts ${BOUT_KIND_WORDS[land.boutKind] ?? "a fight"}${land.opponentId && names ? ` against ${names.fighter(land.opponentId)}` : ""}.`];
    case "event": return [land.closed ? "Closed this lap." : "Deals an event card."];
    case "scene": return ["The story plays here: the peg stops, the scene plays, the move carries on."];
    case "gateClosed": return [land.gate ?? "Gate closed.", land.effects ? `Meanwhile: ${listWords(land.effects, names).join(", ")}.` : "Meanwhile it deals an event card."];
    case "shop": return [`Buy with Receipts: cards ${land.prices.card}, a Desk Item ${land.prices.deskItem}, a meal ${land.prices.heal} (heals ${land.prices.healAmount}), shred ${land.prices.remove}, copy ${land.prices.copy}${land.discount ? ` (${land.discount} off each)` : ""}.`];
    case "pick": return [`Take one: a card, a Desk Item or ${listWords(land.effects, names).join(", ")}.`];
    case "choice": return [
      ...(land.spent ? ["No fights left on the docket: a training spar instead."] : []),
      `${choiceTitle(land.title)}${land.exit ? " (to the far wing)" : ""}, pick one:`,
      ...(land.options ?? []).map((option: Option) => {
        const view = optionView(option, names);
        const terms = [...view.costs, ...view.gains].filter((term) => term !== view.label);
        return terms.length ? `${view.label}: ${terms.join(", ")}.` : `${view.label}.`;
      }),
    ];
    case "effects": {
      const words = listWords(land.effects ?? [], names);
      if (land.closed) return ["Closed this lap.", ...words];
      return words.length ? [words.join(", ") + "."] : ["Nothing."];
    }
    default: return [];
  }
}

/** The rows a space's info sheet prints: what it is, landing, passing, an exact landing, the goal, the record. */
export function spaceRows(info: SpaceInfo, names?: Names, wingLabel?: string | null): SpaceRow[] {
  const rows: SpaceRow[] = [];
  const kindLine = info.kind === "story" && info.land?.opensOnLap > 1 && info.land?.does !== "scene" && !info.land?.seen ? [`Opens on lap ${info.land.opensOnLap}.`] : [];
  rows.push({ heading: "Land here", lines: [...landingLines(info.land, names), ...kindLine, ...(info.extra.length ? [`Also: ${listWords(info.extra, names).join(", ")}.`] : [])] });
  const passing = [...(info.lap ? ["starts a new lap and pays the lap bonus (twice on an exact landing)"] : []), ...listWords(info.pass, names), ...(info.passDeals ? ["deals an event card"] : [])];
  if (passing.length) rows.push({ heading: "Pass by", lines: [`${passing.join(", ").replace(/^./, (letter) => letter.toUpperCase())}.`] });
  if (info.exact.length) rows.push({ heading: "Exact landing", lines: [`${listWords(info.exact, names).join(", ")}.`] });
  if (info.objective) rows.push({ heading: "Goal", lines: [GOAL_WORDS[info.objective]] });
  rows.push({ heading: "So far", lines: [info.here ? "The peg is here." : info.visited ? `Landed ${info.visited === 1 ? "once" : `${info.visited} times`}.` : info.passed ? `Passed ${info.passed === 1 ? "once" : `${info.passed} times`}.` : "Not reached yet."] });
  if (wingLabel) rows[0].lines.unshift(`In the ${wingLabel}.`);
  return rows;
}

// ---------- What the engine is waiting on ----------

type ListedOption = { option: Option; index: number; legal: boolean; unavailable: string | null };

const CHOICE_UNAVAILABLE: Record<string, string> = {
  receipts: "Not enough Receipts",
  rerolls: "No offer rerolls left",
  "desk-items-full": "Desk Item slots full",
  "desk-item-owned": "Already in your Desk Items",
};

export type Decision =
  | { kind: "over"; status: string }
  /** `companions`: tray positions thrown with every pair (a Third die). */
  | { kind: "roll"; pairs: number[][]; pockets: number[]; companions: number[] }
  | { kind: "keep"; keeps: KeepChoice[]; reroll: boolean; nudges: number; pocketRoom: boolean }
  /** `ahead`: the spaces down each branch (the engine shows three), by the branch's first space. */
  | { kind: "branch"; at: string; options: string[]; ahead: Record<string, { id: string; kind: string }[]> }
  /** `intro`: the perspective switch a hand-off opens the chapter with. */
  | { kind: "scene"; scene: string; vs: boolean; halt: boolean; intro: boolean; outcome?: "won" | "lost" }
  | { kind: "bout"; bout: any }
  /** `more`: level-ups queued behind this one (a big XP gain can cross two thresholds at once). */
  | { kind: "levelUp"; pending: any; options: ListedOption[]; more: number }
  | { kind: "choice"; pending: any; options: ListedOption[] };

/** `faces`: a die whose face the player picks (a Loaded die, a wheel's "any 1-6"): each face with where it lands. */
export type KeepChoice = {
  index: number; die: string; steps: number | null; label: string | null; action: RunAction; landing: Landing;
  canPocket: boolean;
  nudged: { amount: number; landing: Landing }[];
  faces: { steps: number; action: RunAction; landing: Landing }[];
};

/** The decision waiting now, read from the engine's queue and legal actions. */
export function decisionOf(env: RunEnv, state: RunState): Decision {
  const legal = legalActions(env, state) as RunAction[];
  if (state.status !== "active" || !legal.length) return { kind: "over", status: state.status };
  const pending = state.queue[0];
  if (pending?.kind === "branch") return { kind: "branch", at: pending.at, options: [...pending.options], ahead: describe(env, state).pending?.ahead ?? {} };
  if (pending?.kind === "scene") return { kind: "scene", scene: pending.scene, vs: Boolean(pending.vs), halt: Boolean(pending.halt), intro: Boolean(pending.intro), ...(pending.outcome ? { outcome: pending.outcome } : {}) };
  if (pending?.kind === "bout") return { kind: "bout", bout: describe(env, state).bout };
  if (pending?.kind === "choice") {
    const legalIndex = new Set(legal.filter((action) => action.type === "choose").map((action) => action.option as number));
    const options = pending.options.map((option: Option, index: number) => {
      const legal = legalIndex.has(index);
      return { option, index, legal, unavailable: legal ? null : CHOICE_UNAVAILABLE[choiceBlockedReason(env, state, option) ?? ""] ?? "Unavailable" };
    });
    if (pending.source !== "levelUp") return { kind: "choice", pending, options };
    const more = state.queue.slice(1).filter((queued: { source?: string }) => queued.source === "levelUp").length;
    return { kind: "levelUp", pending, options, more };
  }
  if (state.thrown) {
    const keeps = state.thrown.results.map((result: any, index: number) => {
      const action = { type: "keep", index, pocket: false, nudge: 0, ...(result.choose ? { steps: result.choose[0] } : {}) };
      const legalKeeps = legal.filter((entry) => entry.type === "keep" && entry.index === index);
      const faces = result.choose ? Array.from({ length: result.choose[1] - result.choose[0] + 1 }, (_, at) => {
        const chosen = { ...action, steps: result.choose[0] + at };
        return { steps: chosen.steps, action: chosen, landing: landingOf(env, state, chosen) };
      }) : [];
      const nudged = legalKeeps.filter((entry) => !entry.pocket && entry.nudge).map((entry) => ({ amount: Number(entry.nudge), landing: landingOf(env, state, entry) }));
      return { index, die: result.die, steps: Number.isFinite(result.steps) ? result.steps : null, label: result.label ?? null, action, landing: landingOf(env, state, action), canPocket: legalKeeps.some((entry) => entry.pocket), nudged, faces };
    });
    return { kind: "keep", keeps, reroll: legal.some((action) => action.type === "reroll"), nudges: state.tokens.nudge, pocketRoom: legal.some((action) => action.pocket) };
  }
  return { kind: "roll", pairs: legal.filter((action) => action.type === "roll").map((action) => action.pair as number[]), pockets: legal.filter((action) => action.type === "usePocket").map((action) => action.index as number), companions: companionsOf(env, state) };
}

// ---------- Where a die would land (asked of the engine) ----------

export type Landing = { path: string[]; at: string | null; stop: "land" | "branch" | "halt" | "gate" | "none" };

/**
 * Where keeping a die would take the peg: the engine plays the keep on a copy of the run and the hops are read off its
 * log, up to the first stop (the landing, a branch to choose, a story stop or the boss gate).
 */
export function landingOf(env: RunEnv, state: RunState, action: RunAction): Landing {
  try {
    const { log } = step(env, state, action) as { log: LogEntry[] };
    return travelOf(log);
  } catch (error) { softFailure("saga-travel-preview", error);
    return { path: [], at: null, stop: "none" };
  }
}

/** The peg's journey in a step's log: each space hopped, and how it stopped. */
export function travelOf(log: LogEntry[]): Landing {
  const path: string[] = [];
  for (const entry of log) {
    if (entry.kind === "hop" || entry.kind === "jump") path.push(String(entry.to));
    if (entry.kind === "halt") return { path, at: String(entry.at), stop: "halt" };
    if (entry.kind === "forcedStop") return { path, at: String(entry.at), stop: "gate" };
    if (entry.kind === "moveEnd") return { path, at: String(entry.at), stop: "land" };
  }
  return { path, at: path.at(-1) ?? null, stop: path.length ? "branch" : "none" };
}

// ---------- The roll's timing (framework SM2-058/059: under 1.2 s; instant under reduced motion) ----------

export const ROLL_MS = { tumble: 260, hop: 110, settle: 160 } as const;

/** When each hop of a journey lands (ms from the keep), and when the space is revealed; all zero under reduced motion. */
export function travelTimes(hops: number, still: boolean) {
  if (still) return { hops: Array.from({ length: hops }, () => 0), reveal: 0 };
  // Long moves hop a little faster so a 6 still reveals inside the budget.
  const hop = hops > 6 ? Math.floor((6 * ROLL_MS.hop) / hops) : ROLL_MS.hop;
  return { hops: Array.from({ length: hops }, (_, index) => (index + 1) * hop), reveal: hops * hop + ROLL_MS.settle };
}

// ---------- Scenes ----------

export type StageBeat = { scene: string; beat: any; speaker: string | null; choice: { prompt: string; options: { label: string; goto?: string }[] } | null };

/** The beats a story stop plays, in order, resolved by the engine (variants, conditions); a choice beat's `goto` is
 * followed by the player's pick (`followScene`). */
export function stageScene(env: RunEnv, state: RunState, sceneId: string) {
  const tree = sceneTree(env, state, sceneId) as { id: string; scene: any }[];
  const facts = runFacts(env, state);
  const scenes = new Map(tree.map((entry) => [entry.id, entry.scene]));
  const beatsOf = (id: string): StageBeat[] => (scenes.get(id)?.beats ?? [])
    .filter((beat: any) => conditionMet(beat.when, facts))
    .map((beat: any) => ({ scene: id, beat, speaker: beat.speaker ? resolveSpeaker(env.pkg, beat.speaker) : null, choice: beat.kind === "choice" ? { prompt: beat.prompt ?? "", options: beat.options ?? [] } : null }));
  return { first: tree[0]?.id ?? null, scene: (id: string) => scenes.get(id) ?? null, beatsOf };
}

// ---------- Perspective links (framework §1.2) ----------

type CrossedPath = { event: string; lead: string; arcTitle: string; arcNumber: number; chapterNumber: number; chapterTitle: string; place: string };

/**
 * "Same event, other side": the earlier arcs' chapters that retell an event this chapter retells (`retells` on both), for
 * the scene's margin note "You saw this from Parry's side in Arc 1, ch 2". Read from the package, never by name.
 */
// A one-chapter case needs no chapter number: "Arc 2" says where it is.
function placeOf(arcNumber: number, arcChapters: readonly string[], chapterId: string): string {
  return arcChapters.length <= 1 ? `Arc ${arcNumber}` : `Arc ${arcNumber}, ch ${arcChapters.indexOf(chapterId) + 1}`;
}

export function crossedPaths(env: RunEnv, chapterId: string): CrossedPath[] {
  const chapter = env.pkg.chapters.get(chapterId);
  const arcs = sagaArcs(env);
  const arcOf = (id: string) => arcs.find((arc: any) => arc.chapters.includes(id));
  const mine = arcOf(chapterId);
  return (chapter?.retells ?? []).flatMap((event: string) => [...env.pkg.chapters.values()]
    // "You saw this from ... side" points back only: the other side is told by an arc earlier in the Saga.
    .filter((other: any) => other.id !== chapterId && (other.retells ?? []).includes(event) && arcOf(other.id) && arcOf(other.id) !== mine && arcs.indexOf(arcOf(other.id)) < arcs.indexOf(mine))
    .map((other: any) => { const arc = arcOf(other.id); return { event, lead: arc.protagonistId, arcTitle: arc.title, arcNumber: arcs.indexOf(arc) + 1, chapterNumber: arc.chapters.indexOf(other.id) + 1, chapterTitle: other.title, place: placeOf(arcs.indexOf(arc) + 1, arc.chapters, other.id) }; }));
}

/** "Minor character becomes the lead": the fighters a later arc introduces in this scene (`arc.introducedIn`). */
export function laterLeads(env: RunEnv, chapterId: string, sceneId: string): Set<string> {
  return new Set(sagaArcs(env).filter((arc: any) => arc.introducedIn?.chapterId === chapterId && arc.introducedIn?.scene === sceneId).map((arc: any) => arc.protagonistId));
}

// ---------- Chapters and the receipt ----------

/** The Gold Stars a chapter's first clear pays (its forgeMaterial reward, read from the data). */
export function goldStarsOf(chapter: any): number {
  return (chapter?.rewards?.firstClear ?? []).filter((reward: any) => reward.kind === "forgeMaterial").reduce((sum: number, reward: any) => sum + (reward.amount ?? 0), 0);
}

/** The Gold Stars an arc's completion pays (its onComplete forgeMaterial rewards, read from the data). */
export function arcStars(arc: any): number {
  return (arc?.rewards?.onComplete ?? []).filter((reward: any) => reward.kind === "forgeMaterial").reduce((sum: number, reward: any) => sum + (reward.amount ?? 0), 0);
}

type ChapterCard = { id: string; number: number; title: string; playable: boolean; won: boolean; current: boolean; goldStars: number; bossId: string | null };

/** An arc's chapters for the picker: playable when the chapter has a board; `won` and `current` from the save. */
export function arcChapters(env: RunEnv, arcId: string, progress: { won?: string[]; current?: string | null } = {}): ChapterCard[] {
  const arc = env.pkg.arcs.get(arcId);
  return (arc?.chapters ?? []).map((id: string, index: number) => {
    const chapter = env.pkg.chapters.get(id);
    return { id, number: index + 1, title: chapter?.title ?? id, playable: Boolean(chapter?.playable), won: Boolean(progress.won?.includes(id)), current: progress.current === id, goldStars: goldStarsOf(chapter), bossId: chapter?.bouts?.boss?.opponentId ?? null };
  });
}

/** The package's arcs in the Saga's order. */
const sagaArcs = (env: RunEnv): any[] => (env.pkg.meta?.saga?.arcs ?? [...env.pkg.arcs.keys()]).map((id: string) => env.pkg.arcs.get(id)).filter(Boolean);

/** The chapter receipt (framework S13): the engine's runReceipt, with the Gold Stars a win pays. */
export function receiptView(env: RunEnv, state: RunState, names: Names) {
  const receipt = runReceipt(env, state) as any;
  const chapter = env.pkg.chapters.get(state.chapterId);
  const quick = receipt.bouts.filter((bout: any) => bout.how === "quick").length;
  const watched = receipt.bouts.filter((bout: any) => bout.how && bout.how !== "hand" && bout.how !== "quick").length;
  const payouts = receipt.bouts.flatMap((bout: any) => Number.isSafeInteger(bout.pay?.merit) ? [bout.pay.merit as number] : []) as number[];
  const ways = [`${receipt.bouts.length - watched - quick} by hand`, watched ? `${watched} watched` : "", quick ? `${quick} quick-filed` : ""].filter(Boolean).join(", ");
  return {
    ...receipt,
    won: receipt.status === "won",
    title: chapter?.title ?? state.chapterId,
    number: (env.pkg.arcs.get(state.arcId)?.chapters ?? []).indexOf(state.chapterId) + 1,
    protagonist: names.fighter(receipt.protagonistId),
    goldStars: receipt.status === "won" ? goldStarsOf(chapter) : 0,
    /** The chapter's goal as the receipt files it: its label and how far the run got (null when it has none). */
    goal: chapter?.objective ? { label: chapter.objective.label ?? "Goal", progress: receipt.objective.progress ?? 0, count: COUNTED_GOALS.includes(chapter.objective.kind ?? "collect") ? chapter.objective.count ?? null : null, done: Boolean(receipt.objective.done) } : null,
    /** The case number as printed: the seed only (the package and chapter are on the receipt already). */
    caseLabel: `No. ${String(receipt.caseNumber).split("/").at(-1)}`,
    boutsLine: `${receipt.bouts.length} bout${receipt.bouts.length === 1 ? "" : "s"}${receipt.bouts.length ? ` (${ways})` : ""}`,
    meritTotal: payouts.length ? payouts.reduce((total, merit) => total + merit, 0) : null,
    perkNames: receipt.perks.map((id: string) => env.pkg.perks.get(id)?.name ?? id),
    deskItemNames: receipt.deskItems.map((id: string) => env.pkg.deskItems.get(id)?.name ?? id),
  };
}

// ---------- What just happened (a short ticker under the board) ----------

/** The few log entries worth a line after a move or a choice, newest last; numbers are the engine's. */
export function logNotes(log: LogEntry[], env?: RunEnv): string[] {
  const notes: string[] = [];
  for (const entry of log) {
    const amount = Number(entry.amount);
    if (entry.kind === "xp" && amount) notes.push(`${signed(amount)} XP`);
    else if (entry.kind === "receipts" && amount) notes.push(`${signed(amount)} Receipts`);
    else if (entry.kind === "hp" && amount) notes.push(`${signed(amount)} HP`);
    else if (entry.kind === "maxHp" && amount) notes.push(`${signed(amount)} max HP`);
    else if (entry.kind === "levelUp") notes.push(`Level ${entry.level}!`);
    else if (entry.kind === "lap") notes.push(`Lap ${Number(entry.lapsDone) + 1} begins`);
    else if (entry.kind === "mutation") notes.push(String(entry.label));
    else if (entry.kind === "reveal" && Array.isArray(entry.tiles) && entry.tiles.length) notes.push(`Default route ahead: ${entry.tiles.map((tile) => spaceName(tile.kind)).join(", ")}`);
    else if (entry.kind === "carbonLost") notes.push(`Carbon lost: down to ${entry.hp} HP`);
    else if (entry.kind === "objective") notes.push(`Goal ${entry.progress}/${entry.of}`);
    else if (entry.kind in GOAL_NOTES) notes.push(GOAL_NOTES[entry.kind](entry));
    else if (entry.kind === "gamble") notes.push(`It came up: ${entry.label}`);
    else if (entry.kind === "iouDue") notes.push(`IOU due: ${entry.label}`);
    else if (entry.kind === "gateClosed") notes.push("The gate is still closed");
    else if (entry.kind === "deskItem" && entry.action === "add" && env) notes.push(`${deskItemView(env, String(entry.id)).name} picked up`);
    else if (entry.kind === "spareUniform") notes.push(Number.isInteger(entry.opponentHp) ? `Spare Uniform: you're back up at half HP, and they're still hurt (${entry.opponentHp} HP)` : `Lost the bout. A Spare Uniform puts you back on the board at half HP (${entry.hp})`);
    else if (entry.kind === "autoKeep") notes.push("Same number on both dice: kept");
    else if (entry.kind === "noRoute") notes.push("No way there from here: the peg stays put");
    else if (entry.kind === "stuck") notes.push("No way on: the move ends here");
  }
  return notes;
}

// ---------- Boss odds on a level-up, and what a bout pays (asked of the engine) ----------

/**
 * The boss bout as it stands now and as it would stand after each option of a level-up (framework S7, SM2-235): the
 * engine plays each pick on a copy of the run (`step` is pure) and deals the boss preview from it. The odds worker
 * measures each setup; null for an option the engine refuses (or a reroll of the offer).
 */
export function levelUpPreviews(env: RunEnv, state: RunState, options: { option: Option; index: number; legal: boolean }[]) {
  const after = options.map(({ option, index, legal }) => {
    if (!legal || option.internal) return null;
    try { return bossPreview(env, (step(env, state, { type: "choose", option: index }) as { state: RunState }).state); } catch (error) { softFailure("saga-boss-preview", error); return null; }
  });
  return { before: bossPreview(env, state), after };
}

/**
 * The bouts worth measuring while a throw waits to be kept: every bout the throw can lead to (likeliest first), then
 * the boss as it stands, which a level-up's odds start from.
 */
export function boutsAhead(env: RunEnv, state: RunState): BoutToPlay[] {
  return [...reachableBouts(env, state), bossPreview(env, state)].filter(Boolean) as BoutToPlay[];
}

export type BoutPay = { fight: string; watch: string; quick: string | null };

/** What a win hands over, by name (the engine's winPreview): "Laminated Badge, Stapler Nunchaku or Overtime (rare perk)". */
export function namedPrizes(env: RunEnv, named: { deskItems: string[]; perks: string[]; cards: string[] } | null | undefined, names: Names): string | null {
  if (!named) return null;
  const items = [
    ...named.deskItems.map((id) => env.pkg.deskItems.get(id)?.name ?? id),
    ...named.perks.map((id) => `${env.pkg.perks.get(id)?.name ?? id} (rare perk)`),
    ...named.cards.map((id) => names.card(id)),
  ];
  if (!items.length) return null;
  return items.length === 1 ? items[0] : `${items.slice(0, -1).join(", ")} or ${items.at(-1)}`;
}

/** The starter deck every chapter of an arc begins with (the catalog the run deals from). */
export const starterDeckOf = (env: RunEnv): string[] => (env.catalog as { starterDeck?: string[] } | null)?.starterDeck ?? [];

/** A deck as rows of a card and its copies, the rarest first (the cards that make this deck itself before the basics). */
export function deckRows(deck: string[], added: string[] = []): { cardId: string; copies: number; added: boolean }[] {
  const counts = new Map<string, number>();
  for (const id of deck) counts.set(id, (counts.get(id) ?? 0) + 1);
  const extra = new Set(added);
  return [...counts].map(([cardId, copies]) => ({ cardId, copies, added: extra.has(cardId) }))
    .sort((a, b) => Number(b.added) - Number(a.added) || a.copies - b.copies || a.cardId.localeCompare(b.cardId));
}

/**
 * What each way into a bout pays, printed on its button before you choose (SM2-128): the engine's prizes for the bout
 * (XP by hand or watched, half on Quick-file, Receipts, an elite's pick, a Carbon's card) and, for the boss, the
 * chapter's Gold Stars on a first clear.
 */
export function boutPay(bout: { kind: string; prizes?: { xp: number; quickXp: number | null; receipts: number; deskItems: number; rarePerk: boolean; cards: number } }, goldStars = 0): BoutPay {
  const prizes = bout.prizes ?? { xp: 0, quickXp: null, receipts: 0, deskItems: 0, rarePerk: false, cards: 0 };
  const extra = [
    prizes.deskItems ? `pick of ${prizes.deskItems} Desk Items${prizes.rarePerk ? " or a rare perk" : ""}` : "",
    prizes.cards ? `pick of ${prizes.cards} cards` : "",
    bout.kind === "boss" ? `wins the chapter${goldStars ? ` · ${goldStars} Gold Star${goldStars === 1 ? "" : "s"} (first clear)` : ""}` : "",
  ].filter(Boolean);
  const line = (xp: number) => [xp ? `+${xp} XP` : "", prizes.receipts ? `+${prizes.receipts} Receipts` : "", ...extra].filter(Boolean).join(" · ") || "No pay";
  return { fight: line(prizes.xp), watch: line(prizes.xp), quick: prizes.quickXp === null ? null : line(prizes.quickXp) };
}
