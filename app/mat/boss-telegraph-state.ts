// What the mat can show of a Boss encounter (docs/boss-encounter-contract.md, "Events the mat can show"): the phase
// the Boss is in and the Attack it has telegraphed, read from the engine's encounter state (engine/bosses/boss-seat.mjs).
// Boss rules revision 2 (docs/boss-encounter-v2.md) adds the Boss header and the Intent memo, read from the one stored
// plan (engine/bosses/boss-v2-game.mjs bossV2View): rule first, joke after, in the owner's Boss copy
// (content/bosses/boss-v2-copy.json). Pure and framework-free, so Node tests read a real session with it, and reading
// never advances the engine's RNG. Presentation only: nothing here changes a rule.
import bossCopy from "../../content/bosses/boss-v2-copy.json" with { type: "json" };

type Intent = { id: string; name: string; telegraph: string; power?: number; target?: string | null };
type EncounterGame = {
  encounter?: () => { id: string; title?: string | null; phases: { id: string; name: string; transition?: string | null }[] } | null;
  encounterState?: { phase: number; telegraphed: { intent: Intent; card: { zone?: string; name?: string } } | null } | null;
  boss?: { defeated?: boolean; hp?: number } | null;
};

type BossTelegraph = {
  encounter: string; title: string | null;
  phase: { index: number; count: number; name: string; transition: string | null };
  /** The Attack the Boss has announced for its next turn, or null when nothing is telegraphed. */
  intent: { name: string; telegraph: string; zone: string | null } | null;
};

/** The encounter on the mat now, or null in a game without one (every match but an encounter's Boss stage). */
export function bossTelegraph(game: unknown): BossTelegraph | null {
  const boss = game as EncounterGame;
  const encounter = typeof boss.encounter === "function" ? boss.encounter() : null;
  const state = boss.encounterState;
  if (!encounter || !state || boss.boss?.defeated) return null;
  const phase = encounter.phases[state.phase];
  if (!phase) return null;
  const telegraphed = state.telegraphed;
  return {
    encounter: encounter.id, title: encounter.title ?? null,
    phase: { index: state.phase, count: encounter.phases.length, name: phase.name, transition: phase.transition ?? null },
    intent: telegraphed ? { name: telegraphed.intent.name, telegraph: telegraphed.intent.telegraph, zone: telegraphed.card.zone ?? null } : null,
  };
}

// ---- Boss rules revision 2: the Boss header and the Intent memo ---------------------------------------------------

export type MemoVerb = "strike" | "guardUp" | "status" | "deadline" | "armorPart";
type PlannedStep = { verb: "strike" | "guardUp" | "status"; cardId?: string; cardName?: string; rulesText?: string | null; zone?: string; power?: number; bonus?: number; due?: number; reduction?: number; targetId?: number | null; status?: string; stacks?: number; cap?: number; duration?: string; conditional?: boolean };
type Part = { id: string; hp: number; maxHp: number; reduction: number; zone?: string | null; broken: boolean };
type Clock = { id: string; left: number; turns: number; damage: number; postponeDamage: number | null; postponeZones?: number | null; zones?: string[]; postponesLeft: number; duePower: number; fired: number; done: boolean };
type V2View = { encounter: string; profile: string; stage: string; hp: number; maxHp: number; defeated: boolean; phase: { index: number; count: number; id: string; name: string }; parts: Part[]; clocks: Clock[]; plan: { turn: number; cursor: number; steps: PlannedStep[] } | null };
type V2Game = { bossV2View?: () => V2View | null; players?: { id: number; isBoss?: boolean; character?: { name?: string } | null }[]; coop?: boolean };
type ProfileCopy = { name: string; stages?: Record<string, { stageIntro?: string; phaseLines?: string[] }>; intentTemplates?: Partial<Record<MemoVerb, string>>; counterHints?: Partial<Record<MemoVerb, string>>; deadlineName?: string; partName?: string; defeatLine?: string };
const COPY = bossCopy as unknown as Record<string, ProfileCopy>;

/** One line of the Intent memo: the rule (what happens, what to do), then the joke. */
/** `card`: the reserved Arsenal card a strike or Guard plays, with its printed rules (its riders apply as it is played). */
export type MemoLine = { verb: MemoVerb; rule: string; joke: string | null; hint: string | null; zone: string | null; done?: boolean; card?: { id: string; name: string; rules: string | null } };
export type PartView = Part & { name: string; state: "intact" | "cracked" | "broken" };
/** `toPostpone`: what still postpones it once, in words ("deal 2 more damage", "hit 1 more zone"), or null. */
type ClockView = { id: string; name: string; left: number; duePower: number; postponesLeft: number; toPostpone: string | null };

/** What still postpones a clock, from its own data (damage dealt, or zones hit), or null when it can no longer move. */
function toPostpone(clock: Clock): string | null {
  if (clock.postponesLeft <= 0) return null;
  if (clock.postponeZones) { const left = clock.postponeZones - (clock.zones?.length ?? 0); return `land hits in ${left} more zone${left === 1 ? "" : "s"}${clock.zones?.length ? ` (not ${clock.zones.join(" or ")})` : ""}`; }
  return `deal ${Math.max(0, (clock.postponeDamage ?? 0) - clock.damage)} more damage`;
}

/** What a holding part does to strikes on the core, from its own data (every strike, or one zone's). */
const partCondition = (part: Part) => part.zone ? `against up to ${part.reduction} damage per strike` : `each strike on the core loses up to ${part.reduction} damage`;
export type BossV2Header = {
  encounter: string; name: string; fullName: string; stage: string; hp: number; maxHp: number;
  phase: { index: number; count: number; name: string; line: string | null };
  parts: PartView[]; clocks: ClockView[]; memo: MemoLine[]; standing: MemoLine[];
};

const shortName = (name = "") => name.split(/[,:]/)[0].trim();
/** A template with its {fields} filled in. */
const fill = (template: string, fields: Record<string, string | number>) => template.replace(/\{(\w+)\}/g, (whole, key: string) => (key in fields ? String(fields[key]) : whole));
/** The rule sentences and the closing joke of a filled template (the copy always ends on its joke). */
export function ruleThenJoke(text: string): { rule: string; joke: string | null } {
  const sentences = text.match(/[^.!?]+[.!?]+/g)?.map((sentence) => sentence.trim()) ?? [text];
  if (sentences.length < 2) return { rule: text.trim(), joke: null };
  return { rule: sentences.slice(0, -1).join(" "), joke: sentences.at(-1) ?? null };
}

/** A planned status the Boss applies whatever the players do: no advice to avoid it (the copy's `status` template is
 * written for a Profile's conditional trigger, so it is used only for a step marked `conditional`). */
const UNCONDITIONAL_STATUS = "{boss} gives {target} {stacks} {status} on its turn ({duration}). It lands whatever you do: plan around it.";

/** The generic rule for a verb a Profile's copy has no template for (no joke: the rule always shows). */
const GENERIC: Record<MemoVerb, string> = {
  strike: "{zone} strike, {power} Power, at {target}. Block {zone}.",
  guardUp: "Guard {zone}, reducing damage by up to {power} {condition}.",
  status: "Give {target} {stacks} {status} ({duration}).",
  deadline: "{name}: {turns} Boss turns until {condition}.",
  armorPart: "{part} has {hp} HP. While it holds, {condition}.",
};

function memoLine(copy: ProfileCopy | undefined, verb: MemoVerb, fields: Record<string, string | number>, zone: string | null = null): MemoLine {
  const template = copy?.intentTemplates?.[verb];
  const { rule, joke } = template ? ruleThenJoke(fill(template, fields)) : { rule: fill(GENERIC[verb], fields), joke: null };
  return { verb, rule, joke, hint: copy?.counterHints?.[verb] ?? null, zone };
}

/** Who a planned step names, as the player knows them: the seat's fighter on the mat. */
function targetName(game: V2Game, targetId: number | null | undefined) {
  const seat = targetId === null || targetId === undefined ? null : game.players?.[targetId];
  if (!seat) return "no one";
  if (seat.isBoss) return shortName(seat.character?.name ?? "the Boss");
  const fighter = shortName(seat.character?.name ?? `Player ${seat.id + 1}`);
  return game.coop ? `${fighter} (Player ${seat.id + 1})` : fighter;
}

function stepLine(game: V2Game, copy: ProfileCopy | undefined, step: PlannedStep): MemoLine {
  const line = stepRule(game, copy, step);
  return step.cardId ? { ...line, card: { id: step.cardId, name: step.cardName ?? step.cardId, rules: step.rulesText ?? null } } : line;
}

function stepRule(game: V2Game, copy: ProfileCopy | undefined, step: PlannedStep): MemoLine {
  if (step.verb === "strike") return memoLine(copy, "strike", { zone: step.zone ?? "Any", power: step.power ?? 0, target: targetName(game, step.targetId) }, step.zone ?? null);
  if (step.verb === "guardUp") return memoLine(copy, "guardUp", { zone: step.zone ?? "Any", power: step.reduction ?? 0, condition: step.zone ? `on the next Attack in the ${step.zone} zone` : "on the next Attack in its zone" }, step.zone ?? null);
  const onBoss = step.targetId !== null && step.targetId !== undefined && Boolean(game.players?.[step.targetId]?.isBoss);
  const fields = { boss: shortName(copy?.name ?? "The Boss"), target: onBoss && !step.conditional ? "itself" : targetName(game, step.targetId), stacks: step.stacks ?? 1, status: step.status ?? "", duration: step.duration ?? "", condition: "its next turn comes" };
  if (step.conditional) return memoLine(copy, "status", fields);
  return { verb: "status", rule: fill(UNCONDITIONAL_STATUS, fields), joke: null, hint: null, zone: null };
}

const partState = (part: Part): PartView["state"] => (part.broken ? "broken" : part.hp * 2 <= part.maxHp ? "cracked" : "intact");

/** The Boss header and Intent memo of a revision 2 Boss fight, or null in any other match. */
export function bossV2Header(game: unknown): BossV2Header | null {
  const v2 = game as V2Game;
  const view = typeof v2.bossV2View === "function" ? v2.bossV2View() : null;
  if (!view || view.defeated) return null;
  const copy = COPY[view.profile];
  const partName = copy?.partName ?? "Armor part";
  const parts = view.parts.map((part) => ({ ...part, name: partName, state: partState(part) }));
  const clocks = view.clocks.filter((clock) => !clock.done).map((clock) => ({ id: clock.id, name: copy?.deadlineName ?? "Deadline", left: clock.left, duePower: clock.duePower, postponesLeft: clock.postponesLeft, toPostpone: toPostpone(clock) }));
  const lines = copy?.stages?.[view.stage]?.phaseLines ?? [];
  const standing = [
    ...parts.filter((part) => !part.broken).map((part) => memoLine(copy, "armorPart", { part: part.name, hp: part.hp, zone: part.zone ?? "every zone", condition: partCondition(part) })),
    ...clocks.map((clock) => memoLine(copy, "deadline", { name: clock.name, turns: clock.left, condition: `the next strike gets +${clock.duePower} Power` })),
  ];
  return {
    encounter: view.encounter, name: shortName(copy?.name ?? "Boss"), fullName: copy?.name ?? "Boss", stage: view.stage, hp: view.hp, maxHp: view.maxHp,
    phase: { index: view.phase.index, count: view.phase.count, name: view.phase.name, line: lines[Math.min(view.phase.index, lines.length - 1)] ?? null },
    parts, clocks, standing,
    // The whole plan; during the Boss turn, the steps already played are marked done (a strike being answered is not).
    memo: (view.plan?.steps ?? []).map((step, index) => ({ ...stepLine(v2, copy, step), done: index < (view.plan?.cursor ?? 0) - 1 || (index < (view.plan?.cursor ?? 0) && step.verb !== "strike") })),
  };
}

/** The parts a player may aim an Attack at now (intact ones). */
export const aimableParts = (header: BossV2Header | null) => header?.parts.filter((part) => !part.broken) ?? [];

type ActionLike = { type: string; playerId?: number; cardId?: string; part?: string; replaceCardIds?: string[] };

/**
 * A hand card's variants that need the equip sheet: the same action on the same card, Boss part variants aside. A part
 * is aimed on the Boss header (aimedAction), so one variant per intact part is never a choice to ask about here.
 */
export const equipSheetVariants = <T extends ActionLike>(legal: T[], action: T) => legal.filter((candidate) => candidate.type === action.type && candidate.cardId === action.cardId && !candidate.part);
/** Where the player aims their Attacks on each game's Boss header (the core when unset). Presentation state only. */
const aims = new WeakMap<object, string | null>();
export const bossAimOf = (game: unknown) => (game && typeof game === "object" ? aims.get(game) ?? null : null);
export function setBossAim(game: unknown, part: string | null) { if (game && typeof game === "object") aims.set(game, part); }

/**
 * A play-attack aimed where the player chose on the Boss header: the engine's legal action for the same card aimed at
 * that part, when there is one; otherwise the action unchanged (the core).
 */
export function aimedAction<T extends ActionLike>(game: unknown, action: T, part: string | null = bossAimOf(game)): T {
  if (!part || action.type !== "play-attack" || action.part) return action;
  const legal = (game as { getLegalActions?: (seat?: number) => T[] }).getLegalActions?.(action.playerId) ?? [];
  return legal.find((entry) => entry.type === "play-attack" && entry.cardId === action.cardId && entry.part === part) ?? action;
}
