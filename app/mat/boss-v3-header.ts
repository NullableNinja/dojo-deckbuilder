// What the mat shows of a Bosses V3 fight (docs/bosses-v3.md §6): the Boss header (HP, Composure, phases), the memo
// for its next turn with the answer to each line, and its standing pieces (parts, deadlines, a Guard, a wind-up). Read
// from the engine's one stored plan (engine/bosses/boss-v3-game.mjs bossV3View). Phone first: a memo line stays
// within about 32 characters and an answer within about 24; the card's own rules wait in the details. Pure and
// framework-free, so Node tests read a real session with it, and reading never advances the engine's RNG.
// Presentation only: nothing here changes a rule.

type Step = {
  verb: "strike" | "windup" | "guardUp" | "status"; cardId?: string; cardName?: string; rulesText?: string | null; zone?: string | null;
  power?: number; reduction?: number; targetId?: number | null; interrupt?: number; dealt?: number; status?: string; stacks?: number;
  answerable?: boolean; answered?: boolean; cancelled?: boolean; windup?: boolean;
};
type Part = { id: string; hp: number; maxHp: number; reduction: number; zone?: string | null; broken: boolean };
type Clock = { id: string; left: number; damage: number; postponeDamage: number | null; postponesLeft: number; duePower: number; done: boolean };
type Composure = { max: number; left: number; flustered: boolean; recovering: boolean };
type V3View = {
  encounter: string; profile: string; stage: string; hp: number; maxHp: number; defeated: boolean; composure: Composure;
  phase: { index: number; count: number; id: string; name: string }; parts: Part[]; clocks: Clock[];
  guard: { cardId: string; zone: string; reduction: number; breakable: boolean } | null;
  windup: (Step & { dealt: number; landing: boolean }) | null;
  plan: { turn: number; cursor: number; steps: Step[] } | null;
};
type V3Game = { bossV3View?: () => V3View | null; boss?: { character?: { name?: string } | null }; players?: { id: number; isBoss?: boolean; character?: { name?: string } | null }[]; coop?: boolean };

/** What a line is about, for its icon and colour. */
export type V3LineKind = "strike" | "windup" | "guard" | "status" | "deadline" | "part" | "flustered";
/** One line of the memo: the rule (short), the answer (short) or null when there is none, and whether it is settled. */
export type V3Line = { kind: V3LineKind; rule: string; answer: string | null; state: "open" | "answered" | "done" | "off"; zone: string | null; card: { name: string; rules: string | null } | null };
export type V3PartView = Part & { name: string; state: "intact" | "cracked" | "broken" };
export type BossV3Header = {
  encounter: string; profile: string; stage: string; planTurn: number | null; name: string; fullName: string; hp: number; maxHp: number;
  composure: Composure; phase: { index: number; count: number; name: string };
  memo: V3Line[]; standing: V3Line[]; parts: V3PartView[];
  windup: { name: string; zone: string | null; power: number; dealt: number; interrupt: number; landing: boolean } | null;
};

const shortName = (name = "") => name.split(/[,:]/)[0].trim();
/** A part's name in words, from its data id ("wet-floor-sign" → "Wet Floor Sign"). */
const partName = (id: string) => id.split("-").map((word) => word[0].toUpperCase() + word.slice(1)).join(" ");
const partState = (part: Part): V3PartView["state"] => (part.broken ? "broken" : part.hp * 2 <= part.maxHp ? "cracked" : "intact");

/** Who a step names, as the player knows them: the seat's fighter (with the seat in co-op). */
function targetName(game: V3Game, targetId: number | null | undefined) {
  const seat = targetId === null || targetId === undefined ? null : game.players?.[targetId];
  if (!seat) return "no one";
  const fighter = shortName(seat.character?.name ?? `Player ${seat.id + 1}`);
  return game.coop ? `${fighter} (P${seat.id + 1})` : fighter;
}

const card = (step: Step) => (step.cardId ? { name: step.cardName ?? step.cardId, rules: step.rulesText ?? null } : null);
const stateOf = (step: Step, done: boolean): V3Line["state"] => (step.cancelled ? "off" : step.answered ? "answered" : done ? "done" : "open");

function strikeLine(game: V3Game, step: Step, done: boolean): V3Line {
  const zone = step.zone ?? null;
  const target = targetName(game, step.targetId);
  const rule = step.windup ? `Wind-up lands · ${zone} · ${step.power} → ${target}` : `${zone} strike · ${step.power} Power → ${target}`;
  const answer = step.cancelled ? "Called off" : step.answerable === false ? null : `Block ${zone}`;
  return { kind: step.windup ? "windup" : "strike", rule, answer, state: stateOf(step, done), zone, card: card(step) };
}

function stepLine(game: V3Game, step: Step, done: boolean): V3Line {
  if (step.verb === "strike") return strikeLine(game, step, done);
  if (step.verb === "windup") return { kind: "windup", rule: `Winding up · ${step.zone} · ${step.power} Power`, answer: `Deal ${step.interrupt} to stop it`, state: stateOf(step, done), zone: step.zone ?? null, card: card(step) };
  if (step.verb === "guardUp") return { kind: "guard", rule: `Guard up · ${step.zone} · −${step.reduction}`, answer: `Attack ${step.zone} to break it`, state: stateOf(step, done), zone: step.zone ?? null, card: card(step) };
  return { kind: "status", rule: `${step.status} ×${step.stacks ?? 1} on ${targetName(game, step.targetId)}`, answer: null, state: done ? "done" : "open", zone: null, card: null };
}

/** The standing pieces a player can answer: intact parts, running deadlines, a Guard the plan put up, a pending wind-up. */
function standingLines(view: V3View): V3Line[] {
  const lines: V3Line[] = [];
  for (const part of view.parts.filter((entry) => !entry.broken)) lines.push({ kind: "part", rule: `${partName(part.id)} · ${part.hp} HP · −${part.reduction}${part.zone ? ` ${part.zone}` : ""}`, answer: "Aim at it to break it", state: "open", zone: part.zone ?? null, card: null });
  for (const clock of view.clocks.filter((entry) => !entry.done)) {
    const toDelay = clock.postponesLeft > 0 && clock.postponeDamage !== null ? `Deal ${Math.max(0, clock.postponeDamage - clock.damage)} to delay` : null;
    lines.push({ kind: "deadline", rule: `${partName(clock.id)} · ${clock.left} turn${clock.left === 1 ? "" : "s"} · +${clock.duePower}`, answer: toDelay, state: "open", zone: null, card: null });
  }
  if (view.guard?.breakable) lines.push({ kind: "guard", rule: `Guard up · ${view.guard.zone} · −${view.guard.reduction}`, answer: `Attack ${view.guard.zone} to break it`, state: "open", zone: view.guard.zone, card: null });
  return lines;
}

const FLUSTERED: V3Line = { kind: "flustered", rule: "Flustered: no turn", answer: "Hit it now: DEF −2", state: "open", zone: null, card: null };

/** The Boss header and memo of a Bosses V3 fight, or null in any other match. */
export function bossV3Header(game: unknown): BossV3Header | null {
  const v3 = game as V3Game;
  const view = typeof v3.bossV3View === "function" ? v3.bossV3View() : null;
  if (!view || view.defeated) return null;
  const fullName = v3.boss?.character?.name ?? "Boss";
  const cursor = view.plan?.cursor ?? 0;
  // The plan still to come; while the Boss acts, a step already played is marked done (a strike being answered is not).
  const memo = view.composure.flustered ? [FLUSTERED] : (view.plan?.steps ?? []).map((step, index) => stepLine(v3, step, index < cursor - 1 || (index < cursor && step.verb !== "strike")));
  const windup = view.windup ? { name: view.windup.cardName ?? "Wind-up", zone: view.windup.zone ?? null, power: view.windup.power ?? 0, dealt: view.windup.dealt, interrupt: view.windup.interrupt ?? 0, landing: view.windup.landing } : null;
  return {
    encounter: view.encounter, profile: view.profile, stage: view.stage, planTurn: view.plan?.turn ?? null, name: shortName(fullName), fullName, hp: view.hp, maxHp: view.maxHp,
    composure: { ...view.composure }, phase: { index: view.phase.index, count: view.phase.count, name: view.phase.name },
    memo, standing: standingLines(view), parts: view.parts.map((part) => ({ ...part, name: partName(part.id), state: partState(part) })), windup,
  };
}

/**
 * Which plan the screen reader last heard about: a new Boss Turn's plan (the turn counts within a phase), a new phase,
 * stage or encounter, the Boss falling Flustered, or the plan's first strike moving to a new target (its target went
 * down). Steps played inside a turn and Composure cracks keep the key, so the live region speaks once per plan.
 */
export const memoAnnouncementKey = (header: BossV3Header) => [header.encounter, header.stage, header.phase.index, header.planTurn ?? "none", header.composure.flustered ? "flustered" : "plan", header.memo[0]?.rule ?? ""].join(":");

/** The sentence for a plan: its first line and that line's answer, worded the same whichever step is being played. */
export function memoAnnouncement(header: BossV3Header) {
  // A called-off line is news, but never the headline: the announcement leads with what will happen.
  const line = header.memo.find((entry) => entry.state !== "off") ?? header.memo[0];
  if (!line) return `${header.name}: nothing announced.`;
  const when = header.composure.flustered ? "" : ", next turn";
  return `${header.name}${when}: ${line.rule.replace(/\s*·\s*/g, ", ").replace("→", "at")}.${line.answer ? ` Answer: ${line.answer}.` : ""}`;
}

/** The latest between-stage heal of a Boss Blitz fight (engine event boss-stage-heal), for the mat's beat: its place
 * in the event log (a key, so each heal shows once) and the line it reads as; null before the first. */
export function stageHealBeat(game: unknown): { key: number; line: string } | null {
  const events = (game as { events?: { type: string; amount?: unknown }[] }).events ?? [];
  let at = events.length - 1;
  while (at >= 0 && events[at].type !== "boss-stage-heal") at -= 1;
  return at < 0 ? null : { key: at, line: `Between stages: everyone heals ${Number(events[at].amount) || 0}` };
}

/** Whether this game shows the V3 header (so the older strips stay out of its way). */
export const showsBossV3 = (game: unknown) => bossV3Header(game) !== null;

/** Whether this is a Bosses V3 fight at all, between stages included (when no header shows). */
export const isBossV3Fight = (game: unknown) => {
  const v3 = game as V3Game;
  return typeof v3?.bossV3View === "function" && v3.bossV3View() !== null;
};
