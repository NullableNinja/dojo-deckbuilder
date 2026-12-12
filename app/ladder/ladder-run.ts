// The Corporate Ladder (content/field-test.json; "field test" in code and saves): a roguelite run, one stop at a time.
// Seven floors of stops, and after each of the first six floors a half floor (plan 3): a landing, a fork into two
// routes of two stops, a merchant, a Coffee Break and a door. A bout (or an elite, a floor boss or an optional grudge
// match) is a normal Quick Duel started from an engine position (engine/positions.mjs) that carries the run: HP, Max HP,
// cards added and shredded, start-of-bout Focus and Equipment, plus the day's Building Notice, an elite's twist, a
// boss's Case and any edge an incident left. Between bouts: lucky finds, the Supply Closet, vending machines, event
// decks (content/ladder-events.json), the merchant and the Infirmary's choice. A Spare Uniform sends you back in once
// at half HP (the opponent keeps the damage); a second knockout ends the run, and clearing the last floor's boss wins it.
// Thin wiring over the run engine (engine/run/): every deal, effect, twist and walk is its generic resolver, read from
// data and seeded from the run's own seed, so a run replays exactly. Nothing here names an event, card, fighter or
// layout. The run's kit (finds, rerolls, the Spare Uniform, the engine position) is shared with Story Mode through
// app/ladder/run-kit.ts.
import config from "../../content/field-test.json" with { type: "json" };
import ladderEvents from "../../content/ladder-events.json" with { type: "json" };
import ladderEventDropIns from "#drop-ins/ladder-events";
import { mergeById } from "../../engine/content/drop-ins.mjs";
import { FIELD_TEST_KEY } from "./ladder-status.ts";
import type { ForgeFiveHand, ForgeSpec } from "../forge/forge-five.ts";
import { opponentSeat } from "../career/spare-uniform.ts";
import { FIGHTERS, RUN_EQUIPMENT, RUN_MARKET, afterBout, canAfford as kitCanAfford, cardName, dealCardOffers, dealFinds, grantReroll as kitGrantReroll, offerRng, pickWeighted, rerollsAt, rerollsLeft as kitRerollsLeft, seatPosition, secondPrintingKit, shreddable as kitShreddable, spendReroll, stepRng, stepUp, takeOfferInto, type Boon, type Offer } from "./run-kit.ts";
import { saveStorage } from "../platform/save-store.ts";
import type { OrderLogEntry, StandingOrders } from "./ladder-orders.ts";
import { applyRunEffects, cashCost, dealRunEffects, describeEffects as describeRunEffects, mergeTwists, settleGamble as settleRunGamble, takeEdge } from "../../engine/run/effects.mjs";
import { dealEvent, duePayoff, secondBeat } from "../../engine/run/events.mjs";
import { buildStops, dealLayouts, LAYOUT_STEP, nextStopIndex } from "../../engine/run/ladder-path.mjs";
import { applyTwist, bandOf, bossCaseFor, eliteTwistFor, localDateKey, noticeFor, reputationHp } from "../../engine/run/twists.mjs";
import { pickByWeight } from "../../engine/run/seeds.mjs";
import type { Edition } from "../play/editions.ts";

export type { Boon, Offer } from "./run-kit.ts";
export { cardName } from "./run-kit.ts";

// ---------- Data shapes (content/field-test.json plan 3, content/ladder-events.json) ----------

/** A seat-only change: HP, Focus and an Equipment count (engine/run/twists.mjs). */
type SeatChange = { hp?: number; focus?: number; equipment?: number };
export type Twist = { you?: SeatChange; them?: SeatChange };
/** A run effect in Story v2's `{ kind, ... }` form (engine/run/effects.mjs); `cardId` once dealt. */
type RunEffect = { kind: string; amount?: number; from?: string; cardId?: string; flag?: string; you?: SeatChange; them?: SeatChange; chance?: number; win?: RunEffect[]; lose?: RunEffect[] };
type EventOption = { label: string; effects?: RunEffect[]; then?: { text: string; options: EventOption[] } };
type LadderEvent = { id: string; deck: string; title: string; text: string; line?: string; twist?: Twist; bands?: string[]; rarity?: string; heldBack?: number; places?: string[]; requires?: Record<string, unknown>; sets?: string; payoff?: string; options: EventOption[] };
type LaneData = { id: "a" | "b"; name: string; stamp: "fight" | "quiet" | "risk"; tags: string[]; stops: { kind: StopKind; deck?: string; twist?: string }[]; prize: string };
type Layout = { id: string; trade: string; lanes: LaneData[] };
type Floor = { id: string; name: string; intro?: string; stops: StopKind[]; difficulty: string; opponentHp: number; bossHpBonus: number; band?: string; boss?: { title?: string } };
type NamedTwist = Twist & { id: string; name: string; text: string; prize?: RunEffect[]; rewardOffers?: number; noReward?: boolean; difficultyStep?: number };
type RivalVariant = { id: string; title: string; text: string; opponent: string; them?: SeatChange; difficultyStep?: number; bossHp?: boolean; win?: RunEffect[]; weight?: number };
type ShopStock = { label: string; effects: RunEffect[]; price: number; weight: number };
type Shop = { id: string; name: string; keeper: string; text: string; offers: number; stock: ShopStock[] };
type Choice = { id: string; label: string; effects: RunEffect[] };

// A World Change's event (requires.worldFlag) is never held back for pacing: the run began after the story set it,
// and the change should show at once.
// The deck file plus every event dropped in content/additions/ladder-events/.
const EVENTS = (mergeById((ladderEvents as unknown as { events: LadderEvent[] }).events, ladderEventDropIns) as LadderEvent[]).map((event) => (event.requires?.worldFlag && event.heldBack === undefined ? { ...event, heldBack: 0 } : event));
const LAYOUTS = (config.halfFloorShape.layouts as unknown as Layout[]);
const HALF_FLOORS = config.halfFloors as { id: string; name: string; number: string; after: number; intro: string }[];
const SHOPS = config.shops as unknown as Shop[];
const RIVAL = config.rival as unknown as { lossHpShare: number; variants: RivalVariant[] };
const INFIRMARY = config.infirmary as unknown as { choices: Choice[] };
const STOP_KINDS = config.stopKinds as unknown as Record<string, { resolver?: string; label?: string; currency?: string }>;
const PETTY_CASH = config.pettyCash as { perWin: Record<string, number>; start: number };
const INCIDENT_DECK = config.incidentDeck as unknown as { rarityWeights: Record<string, number>; unseenWeight: number; pacing: [number, number][]; pacedDecks: string[] };
const NOTICE_DECK = (config.buildingNotice as { deck: string }).deck;
/** The deck a floor's event stop deals from. */
const FLOOR_EVENT_DECK = "office";

export type StopKind = "bout" | "elite" | "boss" | "boon" | "supply" | "vending" | "event" | "infirmary" | "rival" | "shop" | "fork";
/**
 * One stop on the walk (engine/run/ladder-path.mjs buildStops). `step` keys the stop's seeded draws: a floor stop keeps
 * its plan-2 number (the n-th floor stop), so the floors deal what they dealt before half floors existed.
 */
export type Stop = {
  kind: StopKind; floor: number; segment: "floor" | "half"; index?: number; half?: number;
  part?: "head" | "fork" | "lane" | "tail"; lane?: "a" | "b"; deck?: string; slot?: number; twist?: string; payoffs?: string;
  layout?: string; trade?: string; step: number;
};

/** Stops fought as a bout (a grudge match too). */
export const isFight = (kind: StopKind | string | undefined) => kind === "bout" || kind === "elite" || kind === "boss" || kind === "rival";
/** Stops that deal three offers (and can be rerolled). */
const dealsOffers = (kind: StopKind | string | undefined) => kind === "boon" || kind === "supply" || kind === "vending";
/** The resolver a stop kind uses (content/field-test.json stopKinds): fight, offers, route, choice or incident. */
export const resolverOf = (kind: StopKind | string | undefined) => STOP_KINDS[kind ?? ""]?.resolver ?? (isFight(kind) ? "fight" : dealsOffers(kind) ? "offers" : "pass");
/** Whether a stop spends Petty Cash (the merchant). */
export const spendsCash = (kind: StopKind | string | undefined) => STOP_KINDS[kind ?? ""]?.currency === "cash";

/** `opponentHpAfter`: the opponent's HP when the bout ended; a Spare Uniform retry starts them there (absent on older runs). */
type BoutRecord = { stop: number; opponentId: string; won: boolean; hpAfter: number; auto: boolean; attempt?: number; opponentHpAfter?: number };
export type FieldRun = {
  version: 1; id: string; seed: number; fighterId: string; startedAt: string;
  stop: number; hp: number; maxHp: number;
  added: string[]; removed: string[]; focus: number; equipment: string[];
  bouts: BoutRecord[]; picks: string[]; status: "active" | "won" | "lost";
  /** The Story Mode World Changes set when the run began (engine/world-flags.mjs): gated event stops may be dealt. */
  worldFlags?: string[];
  /** The printing recorded when the run started (cut-over M5). Still read from older saves, never used: every run
   * deals the Second Printing now (cut-over M12), a First Printing run included. */
  edition?: Edition;
  /** Spare Uniforms left: a knockout spends one and retries the bout at half HP, the opponent still hurt (content/field-test.json). */
  spares?: number;
  /** Max HP added at the start by Department references (content/field-test.json references). */
  references?: number;
  /** Set once the finished run's commendation has been filed in the career. */
  commended?: boolean;
  /** Rerolls left this run (content/field-test.json rerollsPerRun); runs saved before rerolls get the free one. */
  rerolls?: number;
  /** Rerolls spent, by stop: each one deals that stop's offers again from a new seed. */
  rerolled?: Record<string, number>;
  /** The floor plan the run was dealt on (content/field-test.json plan); an older plan's run cannot continue. */
  plan?: number;
  /** Events already met this run: each one happens at most once. */
  eventsSeen?: string[];
  /** What the last incident or bout left you with, shown at stop `at`. */
  notice?: { at: number; title: string; text: string };
  /**
   * The Forge Five this run brings to every bout's Market (app/forge/forge-five.ts), copied when the run starts, so editing
   * the binder mid-run changes nothing. Null or missing: none (the switch was off, nothing was starred, or an older run).
   */
  forge?: { specs: ForgeSpec[] } | null;
  /** Standing Orders copied onto the run when auto-continue first runs on it (app/ladder/ladder-orders.ts). */
  orders?: StandingOrders;
  /** Every automatic step taken on orders, with its stop index: the Brief view and the Run Report read it. */
  orderLog?: OrderLogEntry[];
  /** Auto-continue is running on this run (it resumes on the next open); `unpaid`: Keep going unpaid once the Timesheet is full. */
  autoContinue?: { on: boolean; unpaid?: boolean };
  // ---- plan 3 (all optional, so older records still read) ----
  /** Petty Cash: won fights pay it, the merchant spends it; it never leaves the run. */
  cash?: number;
  /** Errand flags set this run (engine/run/events.mjs duePayoff reads them). */
  flags?: string[];
  /** Errands waiting on a payoff (kept for the Run Report; the flags are what deals the payoff). */
  pending?: string[];
  /** One-bout twists an incident left: `next` (the next bout) and `boss` (the next floor boss). */
  edges?: { next?: Twist; boss?: Twist };
  /** The route taken on each half floor, by half index. */
  lanes?: Record<string, "a" | "b">;
  /** The fork layout dealt for each half floor, by id (engine/run/ladder-path.mjs dealLayouts). */
  layouts?: string[];
  /** The day's Building Notice, copied on at start (the existing `notice` stays the after-stop message). */
  buildingNotice?: { id: string; title: string; line: string };
  /** Events this player had never met when the run began (copied from the career, so dealing never reads live state). */
  fresh?: string[];
  /** Runs this player had finished when the run began: held-back events open with them. */
  runsFinished?: number;
  /** Max HP at the start (Reputation reads the Max HP gained since). */
  startMaxHp?: number;
  /** A second beat in progress: the event and the option that led to it, at stop `stop`. */
  beat?: { stop: number; event: string; option: number };
  /** The merchant's dealt offers at stop `stop`, and which are sold. */
  stall?: { stop: number; shop: number; offers: { label: string; price: number; effects: RunEffect[] }[]; sold: number[] };
};

export const BOONS = config.boons as Boon[];
export const FLOORS = config.floors as Floor[];

// ---------- The walk ----------

/** Floor stops keep their plan-2 numbers as draw keys; half-floor stops draw from their own range. */
const HALF_STEP = 5000;
const FLOOR_STOP_COUNT = FLOORS.reduce((sum, floor) => sum + floor.stops.length, 0);
function keyed(stops: Omit<Stop, "step">[]): Stop[] {
  let floorStep = 0;
  return stops.map((stop) => ({ ...stop, step: stop.segment === "half" ? HALF_STEP + 32 * (stop.half ?? 0) + (stop.slot ?? 0) : floorStep++ }));
}
const layoutById = new Map(LAYOUTS.map((layout) => [layout.id, layout]));
const walks = new Map<string, Stop[]>();
function walkFor(layoutIds: readonly string[]): Stop[] {
  const key = layoutIds.join("|");
  if (!walks.has(key)) walks.set(key, keyed(buildStops(config, layoutIds.map((id) => layoutById.get(id)))));
  return walks.get(key)!;
}
/** The fork layouts dealt for a run seed: never the same trade twice in a row (engine/run/ladder-path.mjs). */
const layoutsFor = (seed: number): string[] => (dealLayouts(config, (half: number) => stepRng(seed, LAYOUT_STEP + half)) as Layout[]).map((layout) => layout.id);
/**
 * The skeleton every plan-3 run shares: the same length and the same floor stops. Lane stops are shown with the first
 * layout; a run's own lanes come from stopsFor(run).
 */
export const STOPS: Stop[] = walkFor(HALF_FLOORS.map(() => LAYOUTS[0].id));
/** This run's stops, its lanes filled from the layouts it was dealt. */
export const stopsFor = (run: Pick<FieldRun, "layouts" | "seed">): Stop[] => walkFor(run.layouts?.length === HALF_FLOORS.length ? run.layouts : layoutsFor(run.seed));
/** The stop a run stands on, or null past the end. */
export const currentStop = (run: FieldRun): Stop | null => stopsFor(run)[run.stop] ?? null;

/** A generator for one stop: the same run and stop always give the same offers and opponent. */
const rngAt = (run: Pick<FieldRun, "seed">, stop: Stop | null | undefined, salt = 0) => stepRng(run.seed, stop?.step ?? 0, salt);
const rngFor = (run: FieldRun, salt = 0) => rngAt(run, currentStop(run), salt);

// ---------- The day's Building Notice ----------

const NOTICES = EVENTS.filter((event) => event.deck === NOTICE_DECK);
/** Today's Building Notice: the same for everyone on a local date. */
export function todaysNotice(date: Date = new Date()): { id: string; title: string; line: string } {
  const notice = noticeFor(localDateKey(date), NOTICES) as LadderEvent | null;
  return notice ? { id: notice.id, title: notice.title, line: notice.line ?? notice.text } : { id: "", title: "", line: "" };
}
const noticeTwist = (run: FieldRun): Twist => NOTICES.find((notice) => notice.id === run.buildingNotice?.id)?.twist ?? {};

// ---------- Starting a run ----------

/** What a run copies from the career at its start: events never met, and runs finished (held-back events). */
type CareerFacts = { fresh: string[]; runsFinished: number };
const DEALABLE_IDS = EVENTS.filter((event) => event.deck !== NOTICE_DECK).map((event) => event.id);
/** The career facts a new run copies (unseen-first dealing and held-back pacing). */
export function careerFacts(best: Pick<FieldBest, "eventsSeen" | "runsFinished"> | null | undefined): CareerFacts {
  const seen = best?.eventsSeen ?? {};
  return { fresh: DEALABLE_IDS.filter((id) => !(seen[id] > 0)), runsFinished: Math.max(0, best?.runsFinished ?? 0) };
}

/**
 * `bonusHp`: Max HP from Department references (referenceHp), granted at the start of the run. `forge`: the Forge Five
 * that join this run's Markets (app/forge/forge-five.ts), or null; the run keeps its own copy. `career`: careerFacts(best),
 * for unseen-first dealing (optional: without it every event deals at its plain weight).
 */
export function newRun(fighterId: string, seed: number, now = new Date().toISOString(), bonusHp = 0, forge: ForgeFiveHand | null = null, worldFlags: string[] = [], career: CareerFacts | null = null): FieldRun {
  const hp = config.startingHp + Math.max(0, bonusHp);
  const specs = forge?.on ? structuredClone(forge.specs) : [];
  const notice = todaysNotice(new Date(now));
  return {
    version: 1, id: `field-${seed}`, seed, fighterId, startedAt: now, stop: 0, hp, maxHp: hp, references: Math.max(0, bonusHp), rerolls: config.rerollsPerRun, rerolled: {}, plan: config.plan, eventsSeen: [], added: [], removed: [], focus: 0, equipment: [], bouts: [], picks: [], status: "active", spares: config.spareUniforms ?? 0, forge: specs.length ? { specs } : null, ...(worldFlags.length ? { worldFlags: [...worldFlags] } : {}), edition: "second-printing",
    cash: PETTY_CASH.start ?? 0, flags: [], edges: {}, lanes: {}, layouts: layoutsFor(seed), startMaxHp: hp,
    ...(notice.id ? { buildingNotice: notice } : {}),
    fresh: [...(career?.fresh ?? [])], runsFinished: career?.runsFinished ?? 0,
  };
}

/** The Forge Five every bout of this run brings: the copy taken when it started. */
export const runForgeFive = (run: FieldRun): ForgeFiveHand => ({ specs: run.forge?.specs ?? [], on: Boolean(run.forge?.specs.length) });

/** Floors fully cleared: all of them for a passed run, otherwise every floor before the one the run stands on. */
export const floorsCleared = (run: FieldRun) => { const stops = stopsFor(run); return run.status === "won" ? FLOORS.length : stops[Math.min(run.stop, stops.length - 1)]?.floor ?? 0; };
/** The floor a run reached (1-based), for records. A half floor counts as the floor above it. */
export const floorReached = (run: FieldRun) => run.status === "won" ? FLOORS.length : (stopsFor(run)[run.stop]?.floor ?? FLOORS.length - 1) + 1;
/** Where the run stands on its walk: its stop's number among the stops this run visits, and how many it visits in all. */
export function walkPlace(run: Pick<FieldRun, "layouts" | "seed" | "stop" | "lanes">) {
  const stops = stopsFor(run);
  const visited = (stop: Stop) => !stop.lane || (run.lanes?.[stop.half!] ?? "a") === stop.lane;
  return { at: stops.slice(0, run.stop + 1).filter(visited).length, of: stops.filter(visited).length };
}
/**
 * Where the run stands on the floor (or half floor) it is on, counting only the lane taken: its floor's number ("3",
 * or "2½" on a half floor) and its stop among that stretch's stops. The stage, the orders log and the ticker all say it
 * the same way (placeWords).
 */
export function floorPlace(run: Pick<FieldRun, "layouts" | "seed" | "stop" | "lanes">) {
  const stops = stopsFor(run);
  const here = stops[Math.min(run.stop, stops.length - 1)];
  const visited = (stop: Stop) => !stop.lane || (run.lanes?.[stop.half!] ?? "a") === stop.lane;
  const sameStretch = (stop: Stop) => Boolean(here) && stop.segment === here.segment && (here.segment === "half" ? stop.half === here.half : stop.floor === here.floor);
  const stretch = stops.map((stop, index) => ({ stop, index })).filter(({ stop }) => visited(stop) && sameStretch(stop));
  const half = here?.segment === "half";
  return { floor: half ? HALF_FLOORS[here.half ?? 0]?.number ?? "" : String((here?.floor ?? 0) + 1), at: stretch.filter(({ index }) => index <= run.stop).length, of: stretch.length, half };
}
/** "Floor 3 · Stop 3 of 7" (or "Floor 2½ · Stop 2 of 7" on a half floor). */
export const placeWords = (run: Pick<FieldRun, "layouts" | "seed" | "stop" | "lanes">) => { const place = floorPlace(run); return `Floor ${place.floor} · Stop ${place.at} of ${place.of}`; };
/** The closing line of a finished run, stable for that run. */
export const endingFor = (run: FieldRun) => stepRng(run.seed, FLOOR_STOP_COUNT, 98).pick(config.endings[run.status === "won" ? "won" : "lost"]) ?? "";
const FLOOR_FLAVOR = ((config as { floorFlavor?: { floors?: Record<string, Record<string, string[]>> } }).floorFlavor?.floors) ?? {};
/** A line for this stop: the floor's own lines for its kind when the data has them, else the shared list. */
export const flavorFor = (run: FieldRun) => { const stop = currentStop(run); if (!stop) return ""; const own = stop.segment === "half" ? undefined : FLOOR_FLAVOR[FLOORS[stop.floor]?.id ?? ""]?.[stop.kind]; const lines = own ?? (config.flavor as Record<string, string[]>)[stop.kind] ?? [""]; return rngFor(run, 99).pick(lines) ?? ""; };
/** The floor boss's title (content/field-test.json floors[].boss.title). */
export const bossTitle = (floorIndex: number): string | undefined => FLOORS[floorIndex]?.boss?.title;
/** Petty Cash on hand. */
export const pettyCash = (run: Pick<FieldRun, "cash">) => Math.max(0, run.cash ?? 0);
/** The half floor a stop belongs to (the current stop by default), or null on a floor. */
export function halfFloorFor(run: FieldRun, stopIndex = run.stop): { id: string; name: string; number: string; intro: string } | null {
  const stop = stopsFor(run)[stopIndex];
  const half = stop?.segment === "half" ? HALF_FLOORS[stop.half ?? -1] : undefined;
  return half ? { id: half.id, name: half.name, number: half.number, intro: half.intro } : null;
}

/** The opponent at a stop: never your own fighter. */
const opponentAt = (run: FieldRun, stop: Stop | null | undefined) => rngAt(run, stop, 1).pick(FIGHTERS.filter((id) => id !== run.fighterId))!;
/** The opponent at this bout: a grudge match's rival, else the stop's own draw. */
export function opponentFor(run: FieldRun) {
  const stop = currentStop(run);
  return stop?.kind === "rival" ? rivalOpponent(run) : opponentAt(run, stop);
}

/** Starter cards still in the deck that a Shredder may remove. */
export const shreddable = (run: FieldRun) => kitShreddable(run);

/** The three choices at a find, the Supply Closet or a vending machine. The closet and the machine offer cards only; the machine charges HP. */
export function offersFor(run: FieldRun): Offer[] {
  const stop = currentStop(run);
  if (!stop || !dealsOffers(stop.kind)) return [];
  const times = rerollsAt(run, run.stop);
  const rng = offerRng(run.seed, stop.step, times, 2);
  if (stop.kind === "supply" || stop.kind === "vending") return dealCardOffers(rng, config.offers, { vendingCost: stop.kind === "vending" ? config.vendingHpCost : undefined });
  // After a reroll, the finds with fixed text that were just shown stay out; finds that deal a card deal a new one.
  const shown = times ? offersFor({ ...run, rerolled: { ...run.rerolled, [run.stop]: times - 1 } }).filter((offer) => !offer.catalogId).map((offer) => offer.boon) : [];
  return dealFinds(run, rng, BOONS, config.offers, new Set(shown));
}

/** Rerolls this run can still spend. */
export const rerollsLeft = (run: FieldRun) => kitRerollsLeft(run, config.rerollsPerRun);

/** Spend a reroll: this stop deals three new offers. Unchanged when there is none left or nothing to reroll. */
export function rerollOffers(run: FieldRun): FieldRun {
  const stop = currentStop(run);
  if (run.status !== "active" || !stop || !dealsOffers(stop.kind) || rerollsLeft(run) < 1) return run;
  return spendReroll(run, run.stop, config.rerollsPerRun);
}

/**
 * Give the run one more reroll from somewhere other than the free one (a rewarded ad, later). Never past
 * maxRerollsPerRun, counting the ones already spent.
 */
export function grantReroll(run: FieldRun): FieldRun {
  if (run.status !== "active") return run;
  return kitGrantReroll(run, config.maxRerollsPerRun, config.rerollsPerRun);
}

/**
 * Move to the next stop, skipping the route not taken, with the after-stop `notice` (if any) filed on the stop it lands
 * on, so it shows there even when the route not taken lies between. Entering a new floor restores full HP
 * (content/field-test.json newFloorFullHeal): a half floor is the start of the floor above, so the heal comes on
 * entering it, and HP spent on the half floor carries into the floor.
 */
const advance = (moved: FieldRun, notice?: Omit<NonNullable<FieldRun["notice"]>, "at">): FieldRun => {
  const stops = stopsFor(moved);
  const next = nextStopIndex(stops, moved.stop, moved.lanes ?? {});
  const run = notice ? { ...moved, notice: { at: next, ...notice } } : moved;
  const { beat: _beat, stall: _stall, ...rest } = run;
  if (next >= stops.length) return { ...rest, stop: next, status: "won" };
  const newFloor = config.newFloorFullHeal && stops[next].floor !== stops[run.stop]?.floor;
  return { ...rest, stop: next, hp: newFloor ? run.maxHp : run.hp };
};

/** Whether the run can pay for an offer (a vending machine never takes your last HP). */
export const canAfford = (run: FieldRun, offer: Offer) => kitCanAfford(run, offer);

/** Take one of the offers at this stop. */
export function takeOffer(run: FieldRun, offer: Offer): FieldRun {
  if (!canAfford(run, offer)) return run;
  return advance(takeOfferInto(run, offer));
}

/**
 * Skip a stop's offers, leave the merchant, rest at an Infirmary (its first choice) or walk past an event stop whose
 * deck has nothing left. A bout, a fork and a dealt incident need their own call.
 */
export function passStop(run: FieldRun): FieldRun {
  const stop = currentStop(run);
  if (run.status !== "active" || !stop || isFight(stop.kind) || stop.kind === "fork") return run;
  if (stop.kind === "event") return incidentFor(run) ? run : advance(run);
  if (stop.kind === "infirmary") return chooseInfirmary(run, 0);
  return advance(run);
}

// ---------- Effects on the run (engine/run/effects.mjs) ----------

const MARKET_IDS = RUN_MARKET.map((card) => card.catalogId);
const EQUIPMENT_IDS = RUN_EQUIPMENT.map((card) => card.catalogId);
/** The pools a run's effects deal cards from: the Market and Equipment, and its starter cards left. */
const poolsFor = (run: FieldRun) => ({
  market: MARKET_IDS,
  equipment: EQUIPMENT_IDS,
  starter: kitShreddable(run),
});
const dealFor = (run: FieldRun, effects: RunEffect[] | undefined, rng: ReturnType<typeof stepRng>): RunEffect[] => dealRunEffects(run, effects ?? [], rng, poolsFor(run));
/** Dealt effects in words. */
export const effectWords = (effects: RunEffect[] | undefined) => describeRunEffects(effects ?? [], cardName) as string;
/** A plain (settled) effect list filed into the run. */
const applyPlain = (run: FieldRun, effects: RunEffect[]): FieldRun => applyRunEffects(run, effects) as FieldRun;
/** Every outcome of a dealt effect list, with its chance: one for plain effects, a win and a loss for a gamble. */
export function outcomesOf(run: FieldRun, effects: RunEffect[]): { chance: number; after: FieldRun }[] {
  const gamble = effects.find((effect) => effect.kind === "gamble");
  if (!gamble) return [{ chance: 1, after: applyPlain(run, settleRunGamble(effects, false).effects) }];
  const chance = gamble.chance ?? 0;
  return [{ chance, after: applyPlain(run, settleRunGamble(effects, true).effects) }, { chance: 1 - chance, after: applyPlain(run, settleRunGamble(effects, false).effects) }];
}
/** Roll a dealt list's gamble from the run's seed (salt `salt`) and file it. Returns the run and the words for what happened. */
function settleInto(run: FieldRun, effects: RunEffect[], salt: number): { run: FieldRun; outcome: string } {
  const gamble = effects.find((effect) => effect.kind === "gamble");
  const lucky = gamble ? rngFor(run, salt).next() < (gamble.chance ?? 0) : false;
  const settled = settleRunGamble(effects, lucky, cardName) as { effects: RunEffect[]; outcome: string };
  return { run: applyPlain(run, settled.effects), outcome: gamble ? settled.outcome : effectWords(effects) };
}
const sentence = (text: string) => (text.endsWith(".") ? text : `${text}.`);

// ---------- Bouts ----------

/** What an elite drops when beaten: a Locker Key for a piece of Equipment, the same for the same run and stop. */
export const eliteReward = (run: FieldRun) => rngFor(run, 6).pick(RUN_EQUIPMENT)!.catalogId;

/** The elite twist or boss Case at a stop (a grudge match on a twist route carries an elite twist too), or null. */
function namedTwistAt(run: FieldRun, stop: Stop | null | undefined): (NamedTwist & { kind: "twist" | "case" }) | null {
  if (!stop) return null;
  if (stop.kind === "elite" || (stop.kind === "rival" && stop.twist === "elite")) {
    const twist = eliteTwistFor(config, stop.floor, rngAt(run, stop, 13)) as NamedTwist | null;
    return twist ? { ...twist, kind: "twist" } : null;
  }
  if (stop.kind === "boss") {
    const found = bossCaseFor(config, stop.floor, rngAt(run, stop, 13)) as NamedTwist | null;
    return found ? { ...found, kind: "case" } : null;
  }
  return null;
}
/** The twist chip for a stop: an elite's twist or a floor boss's Case, or null. */
export function twistFor(run: FieldRun, stopIndex: number): { name: string; text: string; kind: "twist" | "case"; noReward?: true } | null {
  const twist = namedTwistAt(run, stopsFor(run)[stopIndex]);
  return twist ? { name: twist.name, text: twist.text, kind: twist.kind, ...(twist.noReward ? { noReward: true as const } : {}) } : null;
}

/** The Locker Keys an elite at this stop drops when beaten: none when its twist says so ("Off the Clock"), one more per `rewardOffers`. */
function eliteKeysAt(run: FieldRun, stop: Stop | null | undefined): string[] {
  const named = namedTwistAt(run, stop);
  if (stop?.kind !== "elite" || named?.noReward) return [];
  return [eliteReward(run), ...Array.from({ length: named?.rewardOffers ?? 0 }, () => rngFor(run, 18).pick(RUN_EQUIPMENT)!.catalogId)];
}
/** What the elite at a stop drops, as card names (empty: no Locker Key). */
export const eliteDrops = (run: FieldRun, stopIndex: number): string[] => eliteKeysAt(run, stopsFor(run)[stopIndex]).map(cardName);

// ---------- Grudge matches ----------

const rivalVariant = (run: FieldRun, stop: Stop | null | undefined) => pickByWeight(rngAt(run, stop, 12), RIVAL.variants, (variant: RivalVariant) => variant.weight ?? 1) as RivalVariant;
function rivalOpponent(run: FieldRun): string {
  const stop = currentStop(run);
  const variant = rivalVariant(run, stop);
  const rng = rngAt(run, stop, 1);
  if (variant.opponent === "beaten-this-run") {
    const beaten = [...new Set(run.bouts.filter((bout) => bout.won).map((bout) => bout.opponentId))].filter((id) => id !== run.fighterId);
    if (beaten.length) return rng.pick(beaten)!;
  }
  if (variant.opponent === "next-boss") {
    const stops = stopsFor(run);
    const boss = stops.find((entry, index) => index > run.stop && entry.kind === "boss");
    if (boss) return opponentAt(run, boss);
  }
  return opponentAt(run, stop);
}
const stakesFor = (run: FieldRun, variant: RivalVariant) =>
  `No Merit: off the clock. Win: ${effectWords(dealFor(run, variant.win, rngFor(run, 17)))}, plus ${PETTY_CASH.perWin.rival ?? 0} Petty Cash. Lose: you limp on at ${Math.round(RIVAL.lossHpShare * 100)}% of Max HP, not out of the run.`;
/** The grudge match at this stop: its variant's words, the rival and the stakes. Null elsewhere. */
export function rivalFor(run: FieldRun): { title: string; text: string; opponentId: string; stakes: string } | null {
  const stop = currentStop(run);
  if (run.status !== "active" || stop?.kind !== "rival") return null;
  const variant = rivalVariant(run, stop);
  return { title: variant.title, text: variant.text, opponentId: rivalOpponent(run), stakes: stakesFor(run, variant) };
}
/** The match event kind for a grudge match: off the clock (app/result/match-events.ts: no Merit, no Timesheet). */
export const GRUDGE_EVENT_KIND = "ladder-grudge";
/** Whether a bout's setup event is off the clock (pays no Merit and is never charged to the Timesheet). */
export const offTheClock = (event: { kind?: string } | undefined | null) => event?.kind === GRUDGE_EVENT_KIND;

/** The twist on this bout: the day's Notice, the stop's elite twist or Case, a grudge variant, and waiting edges. */
function boutTwist(run: FieldRun, stop: Stop): Twist {
  const named = namedTwistAt(run, stop);
  const variant = stop.kind === "rival" ? rivalVariant(run, stop) : null;
  const edge = takeEdge(run, { boss: stop.kind === "boss" }).twist as Twist;
  return [noticeTwist(run), named ?? {}, variant ? { them: variant.them } : {}, edge].reduce((sum: Twist, twist) => mergeTwists(sum, { you: twist.you, them: twist.them }), {});
}

/** The Quick Duel setup for this bout: the run's state as an engine position. */
export function boutSetup(run: FieldRun) {
  const stop = currentStop(run)!;
  const floor = FLOORS[stop.floor];
  const boss = stop.kind === "boss";
  const elite = stop.kind === "elite";
  const rival = stop.kind === "rival";
  const variant = rival ? rivalVariant(run, stop) : null;
  const named = namedTwistAt(run, stop);
  const reputation = reputationHp(config, stop.floor, run.maxHp - (run.startMaxHp ?? run.maxHp)) as number;
  const baseHp = floor.opponentHp + (boss || variant?.bossHp ? floor.bossHpBonus : 0) + (elite ? config.eliteHpBonus : 0) + reputation;
  const tries = run.bouts.filter((bout) => bout.stop === run.stop);
  // An elite plays one difficulty above its floor unless its twist says otherwise; a grudge match by its variant.
  const step = elite ? named?.difficultyStep ?? 1 : rival ? variant?.difficultyStep ?? 1 : 0;
  const equipmentRng = rngFor(run, 20 + tries.length);
  const [you, them] = applyTwist([seatPosition(secondPrintingKit(run)), { maxHp: baseHp, hp: baseHp }], boutTwist(run, stop), { dealEquipment: () => equipmentRng.pick(RUN_EQUIPMENT)!.catalogId }) as [ReturnType<typeof seatPosition>, { maxHp: number; hp: number; focus?: number; equipment?: string[] }];
  return {
    fighterId: run.fighterId,
    opponentId: opponentFor(run),
    seed: (rngFor(run, 3 + tries.length).next() * 2 ** 31) >>> 0 || 1,
    difficulty: step ? stepUp(floor.difficulty, step) : floor.difficulty,
    // A Spare Uniform retry is the same fight going on: the opponent keeps the damage from the last try.
    position: { seats: [you, { ...them, ...opponentSeat(them.hp, tries.at(-1)?.opponentHpAfter) }] },
    event: { kind: rival ? GRUDGE_EVENT_KIND : "field-test", id: `${run.id}:${run.stop}:${tries.length}` },
  };
}

/** A won fight's spoils: Petty Cash, a grudge match's win effects, a twist's or Case's prize, an elite's Locker Key(s). */
function spoils(run: FieldRun, stop: Stop): { run: FieldRun; words: string[] } {
  const named = namedTwistAt(run, stop);
  const rng = rngFor(run, 17);
  const variant = stop.kind === "rival" ? rivalVariant(run, stop) : null;
  const dealt = [...dealFor(run, variant?.win, rng), ...dealFor(run, named?.prize, rng), { kind: "cash", amount: PETTY_CASH.perWin[stop.kind] ?? 0 }];
  let next = applyPlain(run, settleRunGamble(dealt, false).effects);
  const words = [effectWords(dealt)].filter((text) => text !== "Nothing happens");
  const keys = eliteKeysAt(run, stop);
  if (keys.length) {
    next = { ...next, equipment: [...next.equipment, ...keys] };
    words.unshift(...keys.map((key) => `Locker Key: ${cardName(key)}. You start every bout with it equipped`));
  }
  return { run: next, words };
}

/**
 * File a bout's result once. A win heals a little, pays Petty Cash and any prize, and moves on; a loss spends a Spare
 * Uniform, or ends the run. A grudge match is off the clock: a loss limps on at lossHpShare of Max HP (no Spare
 * Uniform spent, the run goes on).
 */
export function recordBout(run: FieldRun, { stop, won, hpAfter, opponentId, auto, attempt: filedAttempt, opponentHpAfter }: { stop: number; won: boolean; hpAfter: number; opponentId: string; auto: boolean; attempt?: number; opponentHpAfter?: number }): FieldRun {
  // A stop is filed once won; a lost attempt can be retried with a Spare Uniform.
  if (run.status !== "active" || stop !== run.stop || run.bouts.some((bout) => bout.stop === stop && bout.won)) return run;
  const here = currentStop(run);
  if (!here || !isFight(here.kind)) return run;
  const attempt = run.bouts.filter((bout) => bout.stop === stop).length;
  // A result screen that renders twice must not file the same attempt twice.
  if (filedAttempt !== undefined && filedAttempt !== attempt) return run;
  const kept = typeof opponentHpAfter === "number" && Number.isFinite(opponentHpAfter) ? { opponentHpAfter: Math.max(0, Math.round(opponentHpAfter)) } : {};
  const bouts = [...run.bouts, { stop, opponentId, won, hpAfter, auto, attempt, ...kept }];
  const cleared = (kit: FieldRun) => takeEdge(kit, { boss: here.kind === "boss" }).kit as FieldRun;
  if (here.kind === "rival" && !won) {
    const limp = Math.max(1, Math.min(run.hp, Math.ceil(run.maxHp * RIVAL.lossHpShare)));
    return advance({ ...cleared({ ...run, bouts }), hp: limp }, { title: "Grudge match lost", text: `Off the clock: no Merit lost and no Spare Uniform spent. You limp on at ${limp} HP.` });
  }
  const { kit, outcome } = afterBout({ ...run, bouts }, { won, hpAfter }, config);
  if (outcome === "spare") return kit;
  if (outcome === "out") return { ...cleared(kit), status: "lost" };
  const { run: paid, words } = spoils(cleared(kit), here);
  const title = here.kind === "elite" ? "Elite reward" : here.kind === "rival" ? "Grudge match won" : here.kind === "boss" ? "Floor boss beaten" : "";
  return advance(paid, title && words.length ? { title, text: words.map(sentence).join(" ") } : undefined);
}

// ---------- Event stops ----------

export type Incident = { id: string; title: string; text: string; deck: string; beat?: 2; choices: { label: string; summary: string; effects: RunEffect[]; disabled?: true; then?: true }[] };

/** The event dealt at a stop: a due errand payoff first where the stop pays them off, else from the stop's deck. */
function eventAt(run: FieldRun, stop: Stop): LadderEvent | null {
  const seen = run.eventsSeen ?? [];
  if (stop.payoffs) {
    const due = duePayoff({ events: EVENTS, flags: run.flags ?? [], seen, at: stop.payoffs }) as LadderEvent | null;
    if (due) return due;
  }
  const deck = stop.deck ?? FLOOR_EVENT_DECK;
  const place = stop.segment === "half" ? HALF_FLOORS[stop.half ?? -1]?.id : FLOORS[stop.floor]?.id;
  return dealEvent({
    events: EVENTS, deck, band: bandOf(config, stop.floor), place, flags: run.flags ?? [], worldFlags: run.worldFlags ?? [], seen,
    fresh: run.fresh ?? [], runsFinished: run.runsFinished ?? 0, rarityWeights: INCIDENT_DECK.rarityWeights, unseenWeight: INCIDENT_DECK.unseenWeight,
    pacing: INCIDENT_DECK.pacedDecks.includes(deck) ? INCIDENT_DECK.pacing : null,
  }, rngAt(run, stop, 4)) as LadderEvent | null;
}

/** An event's options as choices, their cards dealt; a choice that costs more Petty Cash than the run holds is disabled. */
function choicesOf(run: FieldRun, options: EventOption[], salt: number): Incident["choices"] {
  const rng = rngFor(run, salt);
  return options.map((option) => {
    const effects = dealFor(run, option.effects, rng);
    const words = effectWords(effects);
    const summary = option.then ? (effects.length ? `${words} · There is more to it` : "There is more to it") : words;
    return { label: option.label, summary, effects, ...(option.then ? { then: true as const } : {}), ...(cashCost(effects) > pettyCash(run) ? { disabled: true as const } : {}) };
  });
}

/**
 * How the errand at an errand stop went, read from the run record only: `paid` (its payoff was dealt), `waiting` (taken,
 * payoff not yet due), `open` (taken, and the run ended before it paid), `declined`, or null (no errand met there).
 * Errands are matched to errand stops in walk order, the order the run met them.
 */
export function errandOutcome(run: FieldRun, stopIndex: number): "paid" | "waiting" | "open" | "declined" | null {
  const stops = stopsFor(run);
  const walked = (stop: Stop, at: number) => at < run.stop && stop.deck === "errand" && (!stop.lane || run.lanes?.[String(stop.half)] === stop.lane);
  const order = stops.flatMap((stop, at) => (walked(stop, at) ? [at] : [])).indexOf(stopIndex);
  const seen = run.eventsSeen ?? [];
  const errand = seen.map((id) => EVENTS.find((event) => event.id === id)).filter((event) => event?.deck === "errand")[order];
  if (order < 0 || !errand?.sets) return null;
  const paid = EVENTS.some((event) => event.deck === "payoff" && event.requires?.flag === errand.sets && seen.includes(event.id));
  if (paid) return "paid";
  if (!(run.flags ?? []).includes(errand.sets)) return "declined";
  return run.status === "active" ? "waiting" : "open";
}

/** The incident at this event stop (any deck), with its choices dealt: never one already met this run. A second beat in progress comes back as that beat. */
export function incidentFor(run: FieldRun): Incident | null {
  const stop = currentStop(run);
  if (!stop || stop.kind !== "event") return null;
  if (run.beat?.stop === run.stop) {
    const event = EVENTS.find((entry) => entry.id === run.beat!.event);
    const then = event ? secondBeat(event, run.beat.option) as EventOption["then"] | null : null;
    if (event && then) return { id: event.id, title: event.title, text: then.text, deck: event.deck, beat: 2, choices: choicesOf(run, then.options, 14) };
  }
  const event = eventAt(run, stop);
  if (!event) return null;
  return { id: event.id, title: event.title, text: event.text, deck: event.deck, choices: choicesOf(run, event.options, 4) };
}

/**
 * Make a choice at an incident: its effects apply (a gamble rolls from the run's seed). A choice with a second beat
 * stays on the stop (run.beat), and incidentFor then deals that beat; otherwise the run moves on.
 */
export function chooseIncident(run: FieldRun, index: number): FieldRun {
  const incident = incidentFor(run);
  const choice = incident?.choices[index];
  if (run.status !== "active" || !incident || !choice || choice.disabled) return run;
  const { run: next, outcome } = settleInto(run, choice.effects, incident.beat ? 15 : 7);
  if (choice.then && !incident.beat) return { ...next, beat: { stop: run.stop, event: incident.id, option: index } };
  const seen = { ...next, eventsSeen: [...(run.eventsSeen ?? []), incident.id] };
  return advance(seen, { title: `${incident.title}: ${choice.label}`, text: sentence(outcome) });
}

// ---------- The fork ----------

export type RouteCardData = { id: "a" | "b"; name: string; stamp: "fight" | "quiet" | "risk"; tags: string[]; prize: string; stops: { kind: string; label: string; chip?: string; text?: string }[] };
const DECK_WORDS: Record<string, { label: string; text: string; chip?: string }> = {
  office: { label: "Office Incident", text: "A short story with a choice." },
  landing: { label: "Landing", text: "A story on the stairs, with a choice." },
  wager: { label: "Office Pool", text: "Stake Petty Cash or HP on the odds.", chip: "A bet" },
  errand: { label: "Errand", text: "Take on a job that pays off at the door or on the next landing.", chip: "Pays off later" },
  "coffee-break": { label: "Coffee Break", text: "Three things to do with fifteen minutes." },
  door: { label: "The door", text: "Stairs or elevator, and any errand comes due." },
};
const KIND_WORDS: Record<string, { label: string; text: string; chip?: string }> = {
  rival: { label: STOP_KINDS.rival?.label ?? "Grudge match", text: "An optional grudge match: no Merit, and a loss costs HP, not the run.", chip: "Off the clock" },
  shop: { label: STOP_KINDS.shop?.label ?? "Merchant", text: "Spend Petty Cash on what the merchant has.", chip: "Petty Cash" },
  boon: { label: "Lucky find", text: "Something left lying around. Pick one of three." },
  infirmary: { label: STOP_KINDS.infirmary?.label ?? "Infirmary", text: "The nurse allows one: heal, Max HP or a shred." },
};
function routeStop(stop: { kind: string; deck?: string; twist?: string }) {
  const words = (stop.kind === "event" ? DECK_WORDS[stop.deck ?? FLOOR_EVENT_DECK] : KIND_WORDS[stop.kind]) ?? { label: stop.kind, text: "" };
  const chip = stop.twist ? "Elite twist" : words.chip;
  return { kind: stop.kind === "event" ? stop.deck ?? stop.kind : stop.kind, label: words.label, text: words.text, ...(chip ? { chip } : {}) };
}
const layoutAt = (run: FieldRun, stop: Stop | null) => (stop?.kind === "fork" && stop.layout ? layoutById.get(stop.layout) ?? null : null);
/** The fork at this stop: its half floor, what it trades and both route cards. Null elsewhere. */
export function forkFor(run: FieldRun): { half: number; trade: string; lanes: RouteCardData[] } | null {
  const stop = currentStop(run);
  const layout = layoutAt(run, stop);
  if (run.status !== "active" || !stop || !layout) return null;
  return { half: stop.half ?? 0, trade: layout.trade, lanes: layout.lanes.map((lane) => ({ id: lane.id, name: lane.name, stamp: lane.stamp, tags: [...lane.tags], prize: lane.prize, stops: lane.stops.map(routeStop) })) };
}
/** Take a route at the fork: the walk then skips the other one. */
export function chooseLane(run: FieldRun, lane: "a" | "b"): FieldRun {
  const fork = forkFor(run);
  if (!fork || !fork.lanes.some((entry) => entry.id === lane)) return run;
  return advance({ ...run, lanes: { ...run.lanes, [fork.half]: lane } });
}

// ---------- The merchant ----------

function stallFor(run: FieldRun): NonNullable<FieldRun["stall"]> | null {
  const stop = currentStop(run);
  if (!stop || !spendsCash(stop.kind) || !SHOPS.length) return null;
  if (run.stall?.stop === run.stop) return run.stall;
  const rng = rngFor(run, 11);
  const shop = Math.floor(rng.next() * SHOPS.length);
  const stock = pickWeighted(rng, SHOPS[shop].stock, SHOPS[shop].offers);
  return { stop: run.stop, shop, offers: stock.map((entry) => ({ label: entry.label, price: entry.price, effects: dealFor(run, entry.effects, rng) })), sold: [] };
}
/** The merchant at this stop: who keeps it, the Petty Cash on hand and the offers (sold or affordable). Null elsewhere. */
export function shopFor(run: FieldRun): { name: string; keeper: string; text: string; cash: number; offers: { label: string; text: string; price: number; sold: boolean; affordable: boolean }[] } | null {
  const stall = run.status === "active" ? stallFor(run) : null;
  if (!stall) return null;
  const shop = SHOPS[stall.shop];
  const cash = pettyCash(run);
  return { name: shop.name, keeper: shop.keeper, text: shop.text, cash, offers: stall.offers.map((offer, index) => { const sold = stall.sold.includes(index); return { label: offer.label, text: effectWords(offer.effects), price: offer.price, sold, affordable: !sold && offer.price <= cash }; }) };
}
/** The run as if an offer at this merchant were bought (no checks): for valuing it. */
export function afterBuying(run: FieldRun, index: number): FieldRun | null {
  const offer = stallFor(run)?.offers[index];
  return offer ? applyPlain(run, settleRunGamble(offer.effects, false).effects) : null;
}
/** Buy an offer: its price in Petty Cash, its effects filed. The run stays at the merchant. */
export function buyOffer(run: FieldRun, index: number): FieldRun {
  const stall = run.status === "active" ? stallFor(run) : null;
  const offer = stall?.offers[index];
  if (!stall || !offer || stall.sold.includes(index) || offer.price > pettyCash(run)) return run;
  const bought = applyPlain({ ...run, cash: pettyCash(run) - offer.price }, settleRunGamble(offer.effects, false).effects);
  return { ...bought, stall: { ...stall, sold: [...stall.sold, index] }, notice: { at: run.stop, title: `Bought: ${offer.label}`, text: sentence(effectWords(offer.effects)) } };
}
/** Leave the merchant and move on. */
export function leaveShop(run: FieldRun): FieldRun {
  return run.status === "active" && spendsCash(currentStop(run)?.kind) ? advance(run) : run;
}

// ---------- The Infirmary ----------

const infirmaryChoices = (run: FieldRun) => { const rng = rngFor(run, 16); return INFIRMARY.choices.map((choice) => ({ label: choice.label, effects: dealFor(run, choice.effects, rng) })); };
/** The Infirmary's choices at this stop (Rest, Stretch, Tidy: content/field-test.json infirmary). Null elsewhere. */
export function infirmaryFor(run: FieldRun): { title: string; text: string; choices: { label: string; summary: string; effects: RunEffect[] }[] } | null {
  const stop = currentStop(run);
  if (run.status !== "active" || stop?.kind !== "infirmary") return null;
  return { title: STOP_KINDS.infirmary?.label ?? "Infirmary", text: "The nurse allows one thing before you go back out.", choices: infirmaryChoices(run).map((choice) => ({ ...choice, summary: effectWords(choice.effects) })) };
}
/** Make the Infirmary's choice and move on. */
export function chooseInfirmary(run: FieldRun, index: number): FieldRun {
  const choice = infirmaryFor(run)?.choices[index];
  if (!choice) return run;
  return advance(applyPlain(run, settleRunGamble(choice.effects, false).effects), { title: `Infirmary: ${choice.label}`, text: sentence(choice.summary) });
}

// ---------- Storage ----------

const KEY = FIELD_TEST_KEY;
/**
 * One fighter's Field Test record: runs finished, the furthest floor reached, runs passed, bouts won, and `handFloor`:
 * the furthest floor reached in a run they fought at least handShare of by hand, the floors auto-continue may climb.
 */
type FighterRuns = { runs: number; bestFloor: number; passed: number; wins: number; handFloor?: number };
/**
 * The career's Ladder record. `eventsSeen`: how many finished runs met each event (unseen-first dealing reads it);
 * `runsFinished`: runs finished on any fighter (held-back events open with it). Both optional: older records still read.
 */
export type FieldBest = { floors: number; wins: number; runsWon: number; byFighter: Record<string, FighterRuns>; eventsSeen?: Record<string, number>; runsFinished?: number };
type Saved = { run: FieldRun | null; best: FieldBest };
const emptyBest = (): FieldBest => ({ floors: 0, wins: 0, runsWon: 0, byFighter: {} });
const blankFighter = (): FighterRuns => ({ runs: 0, bestFloor: 0, passed: 0, wins: 0, handFloor: 0 });
/** Records from before auto-continue are grandfathered: every floor they reached counts as reached by hand. */
const grandfathered = (byFighter: Record<string, FighterRuns>) => Object.fromEntries(Object.entries(byFighter).map(([id, record]) => [id, record.handFloor === undefined ? { ...record, handFloor: Number(record.bestFloor) || 0 } : record]));

/** The share of the run's bouts fought by hand (0 before the first bout). */
export const handShare = (run: Pick<FieldRun, "bouts">) => run.bouts.length ? run.bouts.filter((bout) => !bout.auto).length / run.bouts.length : 0;
/** The furthest floor this fighter has reached by hand: auto-continue climbs no higher (content/field-test.json autoContinue). */
export const handFloorOf = (best: FieldBest, fighterId: string) => best.byFighter[fighterId]?.handFloor ?? 0;

export function readFieldTest(): Saved {
  try {
    const saved = JSON.parse(saveStorage.getItem(KEY) ?? "null");
    // A run still in progress on an older floor plan cannot continue: its stops no longer line up.
    const kept = saved?.run?.version === 1 && (saved.run.status !== "active" || saved.run.plan === config.plan) ? saved.run as FieldRun : null;
    // A run started on the First Printing continues on the Second: its kit keeps the cards the Second Printing deals.
    const current = kept && secondPrintingKit(kept);
    if (saved && typeof saved === "object") return { run: current, best: { ...emptyBest(), ...saved.best, byFighter: grandfathered({ ...(saved.best?.byFighter ?? {}) }) } };
  } catch { /* unreadable: start clean */ }
  return { run: null, best: emptyBest() };
}

const countSeen = (counts: Record<string, number>, met: readonly string[]) => { const next = { ...counts }; for (const id of new Set(met)) next[id] = (next[id] ?? 0) + 1; return next; };

/** The records after this save of `run`: a run counts as finished once, when it turns won or lost. Pure. */
export function nextBest(best: FieldBest, previous: FieldRun | null, run: FieldRun | null): FieldBest {
  if (!run) return best;
  const reached = floorReached(run);
  const wins = run.bouts.filter((bout) => bout.won).length;
  const finishedNow = run.status !== "active" && !(previous?.id === run.id && previous.status !== "active");
  const fighter = { ...blankFighter(), ...best.byFighter[run.fighterId] };
  const byHand = handShare(run) >= config.autoContinue.handShare;
  const record: FighterRuns = { runs: fighter.runs + (finishedNow ? 1 : 0), bestFloor: Math.max(fighter.bestFloor, reached), passed: fighter.passed + (finishedNow && run.status === "won" ? 1 : 0), wins: Math.max(fighter.wins, wins), handFloor: Math.max(fighter.handFloor ?? 0, byHand ? reached : 0) };
  const career = finishedNow ? { runsFinished: (best.runsFinished ?? 0) + 1, eventsSeen: countSeen(best.eventsSeen ?? {}, run.eventsSeen ?? []) } : {};
  return { ...best, floors: Math.max(best.floors, reached), wins: Math.max(best.wins, wins), runsWon: best.runsWon + (finishedNow && run.status === "won" ? 1 : 0), byFighter: { ...best.byFighter, [run.fighterId]: record }, ...career };
}

/** A run as the save reads it back, for comparing two copies. */
const savedForm = (run: FieldRun | null) => JSON.stringify(run && secondPrintingKit(run));

/**
 * Save `run`. `base` is the run the page last read or wrote: when the save no longer holds it (another tab played on,
 * or a cloud restore landed), nothing is written and the saved record comes back, so a page that fell behind can never
 * undo a finished run, replay a stop or count a run twice. Without storage the run lasts the visit, unguarded.
 */
export function writeFieldTest(run: FieldRun | null, base?: FieldRun | null) {
  const saved = readFieldTest();
  if (base !== undefined && saveStorage.available && savedForm(saved.run) !== savedForm(base)) return saved;
  const best = nextBest(saved.best, saved.run, run);
  try { saveStorage.setItem(KEY, JSON.stringify({ run, best })); } catch { /* storage blocked: the run lasts this visit */ }
  return { run, best };
}

/** Department references: fighters whose record reaches the references floor, and the Max HP they add to a new run. */
export function references(best: FieldBest) {
  const rules = config.references;
  const vouching = Object.entries(best.byFighter).filter(([, record]) => record.bestFloor >= rules.floor).map(([id]) => id);
  return { fighters: vouching, bonusHp: Math.min(rules.cap, vouching.length * rules.maxHpEach), floor: rules.floor, cap: rules.cap, each: rules.maxHpEach };
}
