// The Corporate Ladder's walk and the shared pieces every stop resolves with (engine/ladder/run.mjs is the public
// face): the stops a run's seed lays out, the seeded generator for each stop, moving on, and dealing, wording and
// filing run effects. Behaviour lives in data (content/field-test.json, content/ladder-events.json) and the run
// engine's generic resolvers (engine/run/).
import config from "../../content/field-test.json" with { type: "json" };
import ladderEvents from "../../content/ladder-events.json" with { type: "json" };
import ladderEventDropIns from "#drop-ins/ladder-events";
import { mergeById } from "../content/drop-ins.mjs";
import { RUN_EQUIPMENT, RUN_MARKET, cardName, shreddable as kitShreddable, stepRng } from "./kit.mjs";
import { applyRunEffects, dealRunEffects, describeEffects as describeRunEffects, settleGamble as settleRunGamble } from "../run/effects.mjs";
import { buildStops, dealLayouts, LAYOUT_STEP, nextStopIndex } from "../run/ladder-path.mjs";
// A World Change's event (requires.worldFlag) is never held back for pacing: the run began after the story set it,
// and the change should show at once.
// The deck file plus every event dropped in content/additions/ladder-events/.
export const EVENTS = mergeById(ladderEvents.events, ladderEventDropIns).map((event) => (event.requires?.worldFlag && event.heldBack === undefined ? { ...event, heldBack: 0 } : event));
const LAYOUTS = config.halfFloorShape.layouts;
export const HALF_FLOORS = config.halfFloors;
const STOP_KINDS = config.stopKinds;
/** Every stop kind a run can walk: the floors' plans, the half floors' head, tail and routes, and the fork between them. */
function walkedStopKinds() {
    const shape = config.halfFloorShape;
    const kindOf = (stop) => (typeof stop === "string" ? stop : stop.kind);
    return new Set([...config.floors.flatMap((floor) => floor.stops.map(kindOf)), ...[...shape.head, ...shape.tail].map(kindOf),
        ...shape.layouts.flatMap((layout) => layout.lanes.flatMap((lane) => lane.stops.map(kindOf))), "fork"]);
}
// A stop kind the data walks but never declares would resolve as nothing at all (a silent "pass"): refuse to load.
const UNDECLARED = [...walkedStopKinds()].filter((kind) => !STOP_KINDS[kind]?.resolver);
if (UNDECLARED.length)
    throw new Error(`content/field-test.json stopKinds: no resolver for ${UNDECLARED.join(", ")}`);
/** The resolver a stop kind uses (content/field-test.json stopKinds): fight, offers, route, choice, incident or keep-one (the corridor). */
export const resolverOf = (kind) => STOP_KINDS[kind ?? ""]?.resolver ?? "pass";
/** Stops fought as a bout (stopKinds resolver "fight": a bout, an elite, a floor boss, a grudge match). */
export const isFight = (kind) => resolverOf(kind) === "fight";
/** A fight kind's rules (stopKinds): namedTwist, stepUp, hpBonus, lockerKeys, floorBoss, grudge, limpsOnLoss and its titles. */
export const fightRulesOf = (kind) => (isFight(kind) ? STOP_KINDS[kind] : {});
/** Whether a stop spends Per Diem (the merchant). */
export const spendsCash = (kind) => STOP_KINDS[kind ?? ""]?.currency === "cash";
/** Stops that deal three free offers (and can be rerolled): an "offers" stop that spends no Per Diem. */
export const dealsOffers = (kind) => resolverOf(kind) === "offers" && !spendsCash(kind);
/** A fight that is off the clock (stopKinds offTheClock): it never pays Merit and is never charged to the Timesheet. */
export const offTheClockStop = (kind) => Boolean(STOP_KINDS[kind ?? ""]?.offTheClock);
/** The view a stop's auto-battle always plays in, when its stop kind names one ("reel"), else null (the Watch switch decides). */
export const stopDefaultView = (kind) => STOP_KINDS[kind ?? ""]?.defaultView ?? null;
export const BOONS = config.boons;
export const FLOORS = config.floors;
// ---------- The walk ----------
/** Floor stops keep their plan-2 numbers as draw keys; half-floor stops draw from their own range. */
const HALF_STEP = 5000;
export const FLOOR_STOP_COUNT = FLOORS.reduce((sum, floor) => sum + floor.stops.length, 0);
function keyed(stops) {
    let floorStep = 0;
    return stops.map((stop) => ({ ...stop, step: stop.segment === "half" ? HALF_STEP + 32 * (stop.half ?? 0) + (stop.slot ?? 0) : floorStep++ }));
}
export const layoutById = new Map(LAYOUTS.map((layout) => [layout.id, layout]));
const walks = new Map();
function walkFor(layoutIds) {
    const key = layoutIds.join("|");
    if (!walks.has(key))
        walks.set(key, keyed(buildStops(config, layoutIds.map((id) => layoutById.get(id)))));
    return walks.get(key);
}
/** The fork layouts dealt for a run seed: never the same trade twice in a row (engine/run/ladder-path.mjs). */
export const layoutsFor = (seed) => dealLayouts(config, (half) => stepRng(seed, LAYOUT_STEP + half)).map((layout) => layout.id);
/**
 * The skeleton every plan-3 run shares: the same length and the same floor stops. Lane stops are shown with the first
 * layout; a run's own lanes come from stopsFor(run).
 */
export const STOPS = walkFor(HALF_FLOORS.map(() => LAYOUTS[0].id));
/** This run's stops, its lanes filled from the layouts it was dealt. */
export const stopsFor = (run) => walkFor(run.layouts?.length === HALF_FLOORS.length ? run.layouts : layoutsFor(run.seed));
/** The stop a run stands on, or null past the end. */
export const currentStop = (run) => stopsFor(run)[run.stop] ?? null;
/** A generator for one stop: the same run and stop always give the same offers and opponent. */
export const rngAt = (run, stop, salt = 0) => stepRng(run.seed, stop?.step ?? 0, salt);
export const rngFor = (run, salt = 0) => rngAt(run, currentStop(run), salt);
/** The floor a run reached (1-based), for records. A half floor counts as the floor above it. */
export const floorReached = (run) => run.status === "won" ? FLOORS.length : (stopsFor(run)[run.stop]?.floor ?? FLOORS.length - 1) + 1;
/** Per Diem on hand. */
export const pettyCash = (run) => Math.max(0, run.cash ?? 0);
/**
 * Move to the next stop, skipping the route not taken, with the after-stop `notice` (if any) filed on the stop it lands
 * on, so it shows there even when the route not taken lies between. Entering a new floor restores full HP
 * (content/field-test.json newFloorFullHeal): a half floor is the start of the floor above, so the heal comes on
 * entering it, and HP spent on the half floor carries into the floor.
 */
export const advance = (moved, notice) => {
    const stops = stopsFor(moved);
    const next = nextStopIndex(stops, moved.stop, moved.lanes ?? {});
    const run = notice ? { ...moved, notice: { at: next, ...notice } } : moved;
    const { beat: _beat, stall: _stall, corridor: _corridor, ...rest } = run;
    if (next >= stops.length)
        return { ...rest, stop: next, status: "won" };
    const newFloor = config.newFloorFullHeal && stops[next].floor !== stops[run.stop]?.floor;
    return { ...rest, stop: next, hp: newFloor ? run.maxHp : run.hp };
};
// ---------- Effects on the run (engine/run/effects.mjs) ----------
const MARKET_IDS = RUN_MARKET.map((card) => card.catalogId);
const EQUIPMENT_IDS = RUN_EQUIPMENT.map((card) => card.catalogId);
/** The pools a run's effects deal cards from: the Market and Equipment, and its starter cards left. */
const poolsFor = (run) => ({
    market: MARKET_IDS,
    equipment: EQUIPMENT_IDS,
    starter: kitShreddable(run),
});
export const dealFor = (run, effects, rng) => dealRunEffects(run, effects ?? [], rng, poolsFor(run));
/** Dealt effects in words. */
export const effectWords = (effects) => describeRunEffects(effects ?? [], cardName);
/** A plain (settled) effect list filed into the run. */
export const applyPlain = (run, effects) => applyRunEffects(run, effects);
/** Every outcome of a dealt effect list, with its chance: one for plain effects, a win and a loss for a gamble. */
export function outcomesOf(run, effects) {
    const gamble = effects.find((effect) => effect.kind === "gamble");
    if (!gamble)
        return [{ chance: 1, after: applyPlain(run, settleRunGamble(effects, false).effects) }];
    const chance = gamble.chance ?? 0;
    return [{ chance, after: applyPlain(run, settleRunGamble(effects, true).effects) }, { chance: 1 - chance, after: applyPlain(run, settleRunGamble(effects, false).effects) }];
}
/** Roll a dealt list's gamble from the run's seed (salt `salt`) and file it. Returns the run and the words for what happened. */
export function settleInto(run, effects, salt) {
    const gamble = effects.find((effect) => effect.kind === "gamble");
    const lucky = gamble ? rngFor(run, salt).next() < (gamble.chance ?? 0) : false;
    const settled = settleRunGamble(effects, lucky, cardName);
    return { run: applyPlain(run, settled.effects), outcome: gamble ? settled.outcome : effectWords(effects) };
}
export const sentence = (text) => (text.endsWith(".") ? text : `${text}.`);
