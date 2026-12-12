// Standing Orders and auto-continue on the Corporate Ladder (docs/proposals/progression-plan.md §3.3, milestone M4).
// The player sets a short list of orders once: how to fight (their Auto style), what to do at each kind of stop
// between bouts, and when to stop. Auto-continue then plays stop after stop on those orders.
//
// Every automatic choice is a pure function of (run, orders, context): `decide` reads the run and the data in
// content/field-test.json autoContinue, never a card, fighter or boon ID. An offer is valued by what taking it would do
// to the run (HP, Max HP, Focus, Spare Uniforms, cards added or shredded), and a card by its printed stats tilted by
// the style's Market weights. `applyStep` then makes the choice through the same calls a person's taps make
// (takeOffer, passStop, chooseIncident, rerollOffers, recordBout), so a run on orders equals the same choices by hand.
// Framework-free; the page (app/ladder/ladder-page.tsx) and tests drive it.
import config from "../../content/field-test.json" with { type: "json" };
import { cardScore } from "../../engine/bots/bots.mjs";
import { autoStyleById, AUTO_STYLES, ladderHabitsOf } from "../mat/auto-styles.ts";
import { runCard, takeOfferInto, type Offer } from "./run-kit.ts";
import { afterBuying, BOONS, buyOffer, canAfford, chooseIncident, chooseInfirmary, chooseLane, currentStop, FLOORS, forkFor, incidentFor, infirmaryFor, isFight, leaveShop, offersFor, outcomesOf, passStop, recordBout, rerollOffers, rerollsLeft, resolverOf, shopFor, spendsCash, takeOffer, type FieldRun, type RouteCardData, type Twist } from "./ladder-run.ts";

import { saveKey } from "../platform/save-manifest.ts";
type Option = { id: string; label: string };
type OrderRow = { id: string; label: string; default: string; options: Option[] };
type StopRow = { id: string; label: string; default: boolean };
type FindValue = { heal: number; maxHp: number; focus: number; shred: number; card: number; equipment: number; spare?: number; cash?: number; flag?: number; edgeFocus?: number; edgeOpponentHp?: number };
export const AUTO_CONTINUE = config.autoContinue as { handShare: number; hpLine: number; vendingAbove: number; rareWeight: number; findValue: FindValue; orders: OrderRow[]; stops: StopRow[]; fixedStops: string[]; infirmary: string; incidentRule?: string; infirmaryRestBelow?: number };

/** Choices for each kind of stop, and which stops are on. Copied onto a run when auto-continue first runs on it. */
export type StandingOrders = { style: string; choices: Record<string, string>; stops: Record<string, boolean> };
/** Why auto-continue handed the run back. */
export type StopReason = "run-over" | "new-ground" | "timesheet-full" | "ask" | "hp-line" | "spare-used" | "before-boss" | "before-elite" | "rare-find" | "you" | "fork" | "before-rival";
/**
 * One automatic step: fight the bout, take an offer, pass, answer an incident, reroll, take a route at a fork, buy at
 * the merchant or leave it, make the Infirmary's choice, or stop.
 */
export type OrderStep = { kind: "fight" } | { kind: "take"; index: number } | { kind: "pass" } | { kind: "incident"; index: number } | { kind: "reroll" } | { kind: "lane"; lane: "a" | "b" } | { kind: "buy"; index: number } | { kind: "leave" } | { kind: "infirmary"; index: number } | { kind: "stop"; reason: StopReason };
/**
 * One line of the orders log: the stop it happened at (`stop`, the walk index; `place`, its number among the stops the
 * run visits, as the stage counts them), what was done (with the choice's index) and a bout's Merit.
 */
export type OrderLogEntry = { stop: number; place?: number; where?: string; kind: OrderStep["kind"]; text: string; index?: number; lane?: "a" | "b"; won?: boolean; merit?: number | null; unpaid?: boolean };
/** The stop number a log line shows: the stage's "Stop N" (a line logged before `place` keeps its walk number). */
export const logStopNumber = (entry: OrderLogEntry) => entry.place ?? entry.stop + 1;
/**
 * Where a log line happened, as the stage says it: "Floor 3 · Stop 3 of 7" (`where`, app/ladder/ladder-run.ts placeWords). A
 * line logged before `where` keeps its old text ("Stop 23").
 */
export const logStopLabel = (entry: OrderLogEntry) => entry.where ?? `Stop ${logStopNumber(entry)}`;
/**
 * What a decision needs besides the run: the floors this fighter reached by hand, whether the Timesheet is full and the
 * player chose to keep going unpaid, and `ack`: the stop the player told auto-continue to carry on through (pressing
 * Auto-continue again after a stop), so a stop that asks before a bout does not ask twice.
 */
export type OrderContext = { handFloor: number; timesheetFull: boolean; unpaid: boolean; ack: number | null };

/** How "Play it safe" reads incidents: "safe-above-line" (best value among choices whose worst case stays above the HP line) or "worst-case" (best worst-case HP). */
const INCIDENT_RULES = ["safe-above-line", "worst-case"];

/** Every reason the orders data cannot be used (empty when it can). */
export function validateAutoContinue(data: typeof AUTO_CONTINUE = AUTO_CONTINUE): string[] {
  const errors: string[] = [];
  const share = (value: unknown, name: string) => { if (!(typeof value === "number" && value >= 0 && value <= 1)) errors.push(`autoContinue.${name} must be in [0, 1]`); };
  share(data.handShare, "handShare"); share(data.hpLine, "hpLine"); share(data.vendingAbove, "vendingAbove");
  if (data.infirmaryRestBelow !== undefined) share(data.infirmaryRestBelow, "infirmaryRestBelow");
  if (data.incidentRule !== undefined && !INCIDENT_RULES.includes(data.incidentRule)) errors.push(`autoContinue.incidentRule "${data.incidentRule}" is not one of ${INCIDENT_RULES.join(", ")}`);
  const rows = new Set(data.orders.map((row) => row.id));
  for (const needed of ["find", "supply", "vending", "incident", "reroll", "fork", "shop", "infirmary"]) if (!rows.has(needed)) errors.push(`autoContinue.orders: no "${needed}" row`);
  for (const row of data.orders) if (!row.options.some((option) => option.id === row.default)) errors.push(`autoContinue.orders ${row.id}: default "${row.default}" is not an option`);
  const stops = new Set(data.stops.map((row) => row.id));
  for (const needed of ["hp-line", "spare-used", "before-boss", "before-elite", "rare-find", "before-rival", "fork"]) if (!stops.has(needed)) errors.push(`autoContinue.stops: no "${needed}" row`);
  for (const [key, value] of Object.entries(data.findValue)) if (typeof value !== "number" || !Number.isFinite(value)) errors.push(`autoContinue.findValue.${key} must be a number`);
  return errors;
}
const DATA_ERRORS = validateAutoContinue();
if (DATA_ERRORS.length) throw new Error(DATA_ERRORS.join("; "));

/** The orders a player starts with: each row's default, and their Auto style. */
export function defaultOrders(style: string = AUTO_STYLES.default): StandingOrders {
  return {
    style: autoStyleById(style).id,
    choices: Object.fromEntries(AUTO_CONTINUE.orders.map((row) => [row.id, row.default])),
    stops: Object.fromEntries(AUTO_CONTINUE.stops.map((row) => [row.id, row.default])),
  };
}

/** Orders read from storage or a run: unknown rows and options fall back to their defaults. */
export function readOrders(raw: unknown): StandingOrders {
  const saved = raw && typeof raw === "object" ? raw as Partial<StandingOrders> : {};
  const base = defaultOrders(typeof saved.style === "string" ? saved.style : undefined);
  for (const row of AUTO_CONTINUE.orders) { const pick = saved.choices?.[row.id]; if (row.options.some((option) => option.id === pick)) base.choices[row.id] = pick!; }
  for (const row of AUTO_CONTINUE.stops) { const on = saved.stops?.[row.id]; if (typeof on === "boolean") base.stops[row.id] = on; }
  return base;
}

// ---------- Valuing a choice by what it does to the run ----------

type Card = { catalogId: string; subtype?: string; stats?: Record<string, string>; focusValue?: number; fpCost?: number | string | null };
const EQUIPMENT = new Set(["Weapon", "Gear", "Defense Equipment"]);
const printed = (value: unknown) => { const number = Number(value); return Number.isFinite(number) ? number : 0; };
/** The printed features an Auto style's Market weights read (engine/bots/difficulty.mjs MARKET_FEATURES), from card data only. */
const FEATURES: Record<string, (card: Card) => number> = {
  attack: (card) => printed(card.stats?.["Attack Power"]) + printed(card.stats?.["Attack Bonus"]),
  guard: (card) => printed(card.stats?.Guard),
  focus: (card) => printed(card.focusValue),
  speed: () => 0,
  cost: (card) => printed(card.fpCost),
  kata: (card) => (card.subtype === "Kata" ? 1 : 0),
  equipment: (card) => (EQUIPMENT.has(card.subtype ?? "") ? 1 : 0),
};

/** What a card is worth to a style: its printed balance score, tilted by the style's Market weights on the Ladder. */
export function styleCardScore(catalogId: string, styleId: string) {
  const card = runCard(catalogId) as Card | undefined;
  if (!card) return 0;
  const weights = (ladderHabitsOf(autoStyleById(styleId)).marketWeights ?? {}) as Record<string, number>;
  return cardScore(card, "balanced") + Object.entries(weights).reduce((sum, [feature, weight]) => sum + weight * (FEATURES[feature]?.(card) ?? 0), 0);
}

const fresh = (after: string[], before: string[]) => { const left = [...before]; return after.filter((id) => { const at = left.indexOf(id); if (at < 0) return true; left.splice(at, 1); return false; }); };

const edgeValue = (edges: FieldRun["edges"]) => {
  const value = AUTO_CONTINUE.findValue;
  return [edges?.next, edges?.boss].reduce((sum, twist: Twist | undefined) => sum + (value.edgeFocus ?? 0) * (twist?.you?.focus ?? 0) - (value.edgeOpponentHp ?? 0) * (twist?.them?.hp ?? 0), 0);
};
const newFlags = (after: FieldRun, before: FieldRun) => (after.flags ?? []).filter((flag) => !(before.flags ?? []).includes(flag)).length;

/**
 * What a change to the run is worth on these orders: HP, Max HP, Focus, Spare Uniforms, shredded and new cards, Petty
 * Cash, errands taken on (flags) and edges on the next bout or boss.
 */
function gainValue(before: FieldRun, after: FieldRun, styleId: string) {
  const value = AUTO_CONTINUE.findValue;
  return value.heal * (after.hp - before.hp)
    + (value.cash ?? 0) * ((after.cash ?? 0) - (before.cash ?? 0))
    + (value.flag ?? 0) * newFlags(after, before)
    + edgeValue(after.edges) - edgeValue(before.edges)
    + value.maxHp * (after.maxHp - before.maxHp)
    + value.focus * (after.focus - before.focus)
    + (value.spare ?? 0) * ((after.spares ?? 0) - (before.spares ?? 0))
    + value.shred * fresh(after.removed, before.removed).length
    + value.card * fresh(after.added, before.added).reduce((sum, id) => sum + styleCardScore(id, styleId), 0)
    + value.equipment * fresh(after.equipment, before.equipment).reduce((sum, id) => sum + styleCardScore(id, styleId), 0);
}

type Valued = { index: number; value: number; heal: number; maxHp: number; cards: number; hpAfter: number; offer: Offer };
function valueOffers(run: FieldRun, orders: StandingOrders): Valued[] {
  return offersFor(run).map((offer, index) => {
    const after = takeOfferInto(run, offer);
    return { index, offer, value: gainValue(run, after, orders.style), heal: after.hp - run.hp, maxHp: after.maxHp - run.maxHp, cards: fresh(after.added, run.added).length + fresh(after.equipment, run.equipment).length, hpAfter: after.hp };
  });
}

/** The best of `items` by `keys` in order (higher first); ties go to the first offered, as a person reading left to right. */
function best<T extends { index: number }>(items: T[], ...keys: ((item: T) => number)[]): T | null {
  return [...items].sort((a, b) => { for (const key of keys) { const diff = key(b) - key(a); if (diff) return diff; } return a.index - b.index; })[0] ?? null;
}

const belowLine = (run: FieldRun) => run.hp < AUTO_CONTINUE.hpLine * run.maxHp;

/** The offer the orders take at a find, the Supply Closet or a vending machine, or null to leave it. */
function pickOffer(run: FieldRun, orders: StandingOrders, kind: string): Valued | null {
  let valued = valueOffers(run, orders).filter((entry) => canAfford(run, entry.offer));
  if (kind === "supply" && orders.choices.supply === "skip") return null;
  if (kind === "vending") {
    if (orders.choices.vending === "never") return null;
    valued = valued.filter((entry) => entry.hpAfter >= AUTO_CONTINUE.vendingAbove * run.maxHp);
  }
  const value = (entry: Valued) => entry.value;
  if (kind === "boon") {
    const order = orders.choices.find;
    const chosen = order === "max-hp" ? best(valued, (entry) => entry.maxHp, value)
      : order === "cards" ? best(valued, (entry) => Math.min(1, entry.cards), value)
      : belowLine(run) ? best(valued, (entry) => entry.heal, value)
      : best(valued, value);
    return chosen && chosen.value > 0 ? chosen : null;
  }
  // The closet and the machine buy a card only when it adds something by the style's score (after its HP cost).
  const chosen = best(valued, value);
  return chosen && chosen.value > 0 ? chosen : null;
}

type Scored = { index: number; worstHp: number; expected: number };
/** Each outcome of a choice's dealt effects valued on these orders: its worst-case HP and its expected value. */
function scoreChoices(run: FieldRun, orders: StandingOrders, choices: { effects: Parameters<typeof outcomesOf>[1]; disabled?: true }[]): Scored[] {
  return choices.flatMap((choice, index) => {
    if (choice.disabled) return [];
    const results = outcomesOf(run, choice.effects);
    return [{ index, worstHp: Math.min(...results.map((result) => result.after.hp)), expected: results.reduce((sum, result) => sum + result.chance * gainValue(run, result.after, orders.style), 0) }];
  });
}

/**
 * "Safe above my line": the best value among the choices whose worst case stays above the HP line; with none, the best
 * worst-case HP. (incidentRule "worst-case": the best worst-case HP, then value.)
 */
function safeAboveLine(run: FieldRun, scored: Scored[]): Scored | null {
  const line = AUTO_CONTINUE.hpLine * run.maxHp;
  const safe = AUTO_CONTINUE.incidentRule === "safe-above-line" ? scored.filter((entry) => entry.worstHp >= line) : [];
  return safe.length ? best(safe, (entry) => entry.expected) : best(scored, (entry) => entry.worstHp, (entry) => entry.expected);
}

/** The incident choice the orders make: safe above the line, or (gambling above the line) the best expected value. */
function pickIncident(run: FieldRun, orders: StandingOrders): number | null {
  const incident = incidentFor(run);
  if (!incident) return null;
  const scored = scoreChoices(run, orders, incident.choices);
  const gamble = orders.choices.incident === "gamble" && !belowLine(run);
  return (gamble ? best(scored, (entry) => entry.expected) : safeAboveLine(run, scored))?.index ?? null;
}

/** A route's worth with no tag to go on: the fewest risky stops, then the most stops that are not fights. */
const laneWorth = (lane: RouteCardData) => (lane.tags.includes("risk") ? -1 : 0) + lane.stops.filter((stop) => !isFight(stop.kind)).length;
/**
 * The route the orders take at a fork: by default the one tagged "fight" while above the HP line, else one tagged
 * "quiet", else the best-valued; "quiet": one tagged "quiet", else the best-valued. Null: ask.
 */
function pickLane(run: FieldRun, orders: StandingOrders): "a" | "b" | null {
  const fork = forkFor(run);
  if (!fork) return null;
  const order = orders.choices.fork;
  if (order === "ask") return null;
  const tagged = (tag: string) => fork.lanes.find((lane) => lane.tags.includes(tag)) ?? null;
  const fight = order !== "quiet" && !belowLine(run) ? tagged("fight") : null;
  const lanes = fork.lanes.map((lane, index) => ({ lane, index }));
  return (fight ?? tagged("quiet") ?? best(lanes, (entry) => laneWorth(entry.lane))?.lane ?? null)?.id ?? null;
}

/** What the orders buy at the merchant: what the style values, best value per Petty Cash first; null to leave. */
function pickPurchase(run: FieldRun, orders: StandingOrders): number | null {
  if (orders.choices.shop === "save") return null;
  const shop = shopFor(run);
  const valued = (shop?.offers ?? []).flatMap((offer, index) => {
    const after = offer.affordable ? afterBuying(run, index) : null;
    return after ? [{ index, perCash: gainValue(run, after, orders.style) / Math.max(1, offer.price) }] : [];
  }).filter((entry) => entry.perCash > 0);
  return best(valued, (entry) => entry.perCash)?.index ?? null;
}

/** The Infirmary choice: the biggest heal below infirmaryRestBelow of Max HP (or always, on "rest"), else the best value. */
function pickInfirmary(run: FieldRun, orders: StandingOrders): number | null {
  const infirmary = infirmaryFor(run);
  if (!infirmary) return null;
  const scored = infirmary.choices.map((choice, index) => { const after = outcomesOf(run, choice.effects)[0].after; return { index, heal: after.hp - run.hp, value: gainValue(run, after, orders.style) }; });
  const rest = orders.choices.infirmary === "rest" || run.hp < (AUTO_CONTINUE.infirmaryRestBelow ?? 0.7) * run.maxHp;
  return (rest ? best(scored, (entry) => entry.heal, (entry) => entry.value) : best(scored, (entry) => entry.value))?.index ?? null;
}

/** Whether a find on offer here is rare (its kind is dealt at the rarest weight or below). */
const rareOnOffer = (run: FieldRun) => offersFor(run).some((offer) => (BOONS.find((boon) => boon.id === offer.boon)?.weight ?? Infinity) <= AUTO_CONTINUE.rareWeight);

/** The next automatic step on these orders. Pure: the same run, orders and context always give the same step. */
export function decide(run: FieldRun, orders: StandingOrders, context: OrderContext): OrderStep {
  const stop = currentStop(run);
  if (run.status !== "active" || !stop) return { kind: "stop", reason: "run-over" };
  if (stop.floor + 1 > context.handFloor) return { kind: "stop", reason: "new-ground" };
  const asked = context.ack === run.stop;
  switch (resolverOf(stop.kind)) {
    case "fight": {
      // A grudge match is off the clock: no Timesheet, and only its own stop toggle.
      if (stop.kind === "rival") return !asked && orders.stops["before-rival"] ? { kind: "stop", reason: "before-rival" } : { kind: "fight" };
      if (context.timesheetFull && !context.unpaid) return { kind: "stop", reason: "timesheet-full" };
      if (!asked && orders.stops["hp-line"] && belowLine(run)) return { kind: "stop", reason: "hp-line" };
      if (!asked && orders.stops["before-boss"] && stop.kind === "boss") return { kind: "stop", reason: "before-boss" };
      if (!asked && orders.stops["before-elite"] && stop.kind === "elite") return { kind: "stop", reason: "before-elite" };
      return { kind: "fight" };
    }
    case "route": {
      if (!asked && orders.stops.fork) return { kind: "stop", reason: "fork" };
      const lane = pickLane(run, orders);
      return lane ? { kind: "lane", lane } : { kind: "stop", reason: "fork" };
    }
    case "choice": {
      const index = pickInfirmary(run, orders);
      return index === null ? { kind: "pass" } : { kind: "infirmary", index };
    }
    case "incident": {
      if (!incidentFor(run)) return { kind: "pass" };
      if (orders.choices.incident === "ask") return { kind: "stop", reason: "ask" };
      const index = pickIncident(run, orders);
      return index === null ? { kind: "stop", reason: "ask" } : { kind: "incident", index };
    }
    case "offers": {
      if (spendsCash(stop.kind)) { const index = pickPurchase(run, orders); return index === null ? { kind: "leave" } : { kind: "buy", index }; }
      if (!asked && stop.kind === "boon" && orders.stops["rare-find"] && rareOnOffer(run)) return { kind: "stop", reason: "rare-find" };
      const chosen = pickOffer(run, orders, stop.kind);
      if (!chosen && orders.choices.reroll === "nothing-scores" && rerollsLeft(run) > 0) return { kind: "reroll" };
      return chosen ? { kind: "take", index: chosen.index } : { kind: "pass" };
    }
  }
  return { kind: "stop", reason: "ask" };
}

/** A bout's result as recordBout files it. */
export type BoutResult = { won: boolean; hpAfter: number; opponentId: string; opponentHpAfter?: number };

/**
 * Make a step on the run through the same calls a person's taps make. A fight needs its bout's result (filed as an auto
 * bout). A stop changes nothing.
 */
export function applyStep(run: FieldRun, step: OrderStep, bout?: BoutResult): FieldRun {
  switch (step.kind) {
    case "fight": return bout ? recordBout(run, { stop: run.stop, won: bout.won, hpAfter: bout.hpAfter, opponentHpAfter: bout.opponentHpAfter, opponentId: bout.opponentId, auto: true }) : run;
    case "take": { const offer = offersFor(run)[step.index]; return offer ? takeOffer(run, offer) : run; }
    case "pass": return passStop(run);
    case "incident": return chooseIncident(run, step.index);
    case "reroll": return rerollOffers(run);
    case "lane": return chooseLane(run, step.lane);
    case "buy": return buyOffer(run, step.index);
    case "leave": return leaveShop(run);
    case "infirmary": return chooseInfirmary(run, step.index);
    case "stop": return run;
  }
}

// ---------- Words ----------

/** The stop card's heading and line, for each reason auto-continue handed the run back. */
export const STOP_WORDS: Record<StopReason, { title: string; text: string }> = {
  "run-over": { title: "The run is over", text: "Auto-continue has nothing left to climb." },
  "new-ground": { title: "New ground", text: "This fighter has not reached this floor in a run fought at least half by hand. Fight on yourself: a floor opens for auto-continue once a run reaches it with at least half its bouts fought by you." },
  "timesheet-full": { title: "Timesheet full", text: "Today's allowance and the bank are used up. Keep going unpaid to watch the run, or keep it for later." },
  ask: { title: "Your call", text: "The orders say to ask you here. Make this choice yourself, then auto-continue picks up again." },
  "hp-line": { title: "HP below your line", text: "Patch up or fight this one yourself, or press Auto-continue to carry on." },
  "spare-used": { title: "Spare Uniform used", text: "Knocked out, and the Spare Uniform is on: you're back up at half HP, and they're still hurt. Press Auto-continue to go back in, or fight it yourself." },
  "before-boss": { title: "Floor boss ahead", text: "Your orders stop before a floor boss. Fight it yourself, or press Auto-continue to send your agent in." },
  "before-elite": { title: "Elite ahead", text: "Your orders stop before an elite. Fight it yourself, or press Auto-continue to send your agent in." },
  "rare-find": { title: "A rare find", text: "Your orders stop when a rare find is on offer. Pick it yourself, then auto-continue picks up again." },
  fork: { title: "A fork", text: "Your orders stop at a fork. Choose a route yourself, then auto-continue picks up again." },
  "before-rival": { title: "Grudge match ahead", text: "Your orders stop before a grudge match. It is off the clock: watch it, fight it yourself, or walk on." },
  you: { title: "Stopped", text: "You stopped auto-continue. Pick up where it left off whenever you like." },
};

/** Stops that hand the player one choice: once they make it by hand, auto-continue picks up again on its own. */
export const RESUMES_AFTER_ANSWER: ReadonlySet<StopReason> = new Set(["ask", "rare-find", "fork"]);

/**
 * What becomes of a stop card once the run has changed: "keep" while the run still stands on the stop it was handed back
 * at; once the player has moved it on by hand, "resume" for a stop that only asked them one choice, else "clear" (the
 * card spoke of a stop that has gone).
 */
export function afterHandBack(reason: StopReason, at: { id: string; stop: number }, run: Pick<FieldRun, "id" | "stop" | "status"> | null): "keep" | "resume" | "clear" {
  if (!run || run.id !== at.id || run.status !== "active") return "clear";
  if (run.stop === at.stop) return "keep";
  return RESUMES_AFTER_ANSWER.has(reason) ? "resume" : "clear";
}

const floorName = (run: FieldRun) => FLOORS[currentStop(run)?.floor ?? 0]?.name ?? "";

/** The orders log's line for a choice step (a fight's line is written by the page, which knows the bout). */
export function stepWords(before: FieldRun, step: OrderStep): string {
  const stop = currentStop(before);
  switch (step.kind) {
    case "take": { const offer = offersFor(before)[step.index]; return offer ? `${stop?.kind === "vending" ? "Bought" : "Took"} ${offer.label}${offer.cost ? ` for ${offer.cost} HP` : ""}.` : "Took a find."; }
    case "pass": return stop?.kind === "infirmary" ? "Rested at the Infirmary." : stop?.kind === "event" ? "Walked on." : "Left the offers.";
    case "lane": { const lane = forkFor(before)?.lanes.find((entry) => entry.id === step.lane); return lane ? `Took ${lane.name.replace(/^The /, "the ")}.` : "Took a route."; }
    case "buy": { const offer = shopFor(before)?.offers[step.index]; return offer ? `Bought ${offer.label} for ${offer.price} Petty Cash.` : "Bought from the merchant."; }
    case "leave": return "Left the merchant.";
    case "infirmary": { const choice = infirmaryFor(before)?.choices[step.index]; return choice ? `Infirmary: ${choice.label}.` : "Took the Infirmary's choice."; }
    case "incident": { const incident = incidentFor(before); const choice = incident?.choices[step.index]; return incident && choice ? `${incident.title}: ${choice.label}.` : "Answered an incident."; }
    case "reroll": return "Rerolled the offers.";
    case "fight": return `Bout on ${floorName(before)}.`;
    case "stop": return STOP_WORDS[step.reason].title;
  }
}

// ---------- Saved preferences ----------

/** The record that keeps the player's Standing Orders and view between runs (app/platform/save-manifest.ts). */
export const ORDERS_KEY = saveKey("paper-fu-ladder-orders-v1");
export type OrdersView = "watch" | "brief";
type Store = Pick<Storage, "getItem" | "setItem">;

export function readOrdersPreference(storage: Store | null): { orders: StandingOrders; view: OrdersView } {
  try {
    const saved = JSON.parse(storage?.getItem(ORDERS_KEY) ?? "null");
    return { orders: readOrders(saved?.orders), view: saved?.view === "brief" ? "brief" : "watch" };
  } catch { /* storage blocked or the record unreadable: use the fallback */ return { orders: defaultOrders(), view: "watch" }; }
}

export function writeOrdersPreference(storage: Store | null, value: { orders: StandingOrders; view: OrdersView }) {
  try { storage?.setItem(ORDERS_KEY, JSON.stringify(value)); } catch { /* storage blocked: the orders last this visit */ }
}
