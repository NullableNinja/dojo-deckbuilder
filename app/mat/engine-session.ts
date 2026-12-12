// A browser session around the canonical engine: who sits where, which seats are human, and
// the full list of decisions taken. Setup + decisions is the whole game, so the same record
// drives save/resume, rematches and (later) peer-to-peer play. Framework-free on purpose.
import { createSecondPrintingModeGame } from "../../engine/game-factory.mjs";
import { clashData, type EngineCard } from "./clash-engine.ts";
import { difficultyPolicy } from "../../engine/bots/difficulty.mjs";
import { CANONICAL_STARTERS, createSecondPrintingData } from "../../engine/game.mjs";
import secondPrintingPack from "../../content/editions/second-printing/runtime.json" with { type: "json" };
import secondPrintingStatuses from "../../content/editions/second-printing/statuses.json" with { type: "json" };
import { applyPosition } from "../../engine/positions.mjs";
import { collectionActive, tableCardPool } from "../career/career.ts";
import { editionOf, playsSecondPrintingPack, SECOND_PRINTING_PACK, type Edition } from "../play/editions.ts";
import { isRetiredSave, isRetiredSetup } from "../play/retired-match.ts";
import { DURABILITY } from "./durability.ts";
import { openingPackSeats, withAllowedAssists } from "../play/care-package.ts";
import { assistHouseRules } from "../../engine/table-options.mjs";
import { PERSON, autoController, controllerAt, controllerPolicies, isAuto, isPerson, sameController, turnSplit, validEntry } from "../../engine/seat-control.mjs";
import { AUTO_STYLES, autoStyleById } from "./auto-styles.ts";
import { eventAllowsAuto } from "../result/match-events.ts";
import { AUTO_SPEEDS, readAutoSpeed } from "./auto-battle-controls.ts";
import { softFailure } from "../platform/soft-failure.ts";

/** `cardId` and `forgetId`: the card an option uses (a Combo draft names the Combo learned and the one it replaces). */
type EngineOption = { id: string; label: string; cardId?: string; forgetId?: string };
export type EnginePending = { kind: string; playerId: number; attackerId?: number; targetPlayerId?: number; cardId?: string; zone?: string; options: EngineOption[]; [key: string]: unknown };
/** `forgetId` and `decline`: answering a standing Combo offer (Second Printing Breakthrough). */
export type EngineAction = { type: string; playerId: number; cardId?: string; targetId?: number; zone?: string; fighterIndex?: number; replaceCardIds?: string[]; forgetId?: string; decline?: boolean };
export type EngineEvent = { type: string; [key: string]: unknown };
export type EngineStatus = { id?: string; action: string; amount?: number; value?: unknown; duration?: string; sourceId?: string };
export type EngineSeat = {
  id: number; character: EngineCard; hp: number; maxHp: number; xp: number; beltIndex: number; focus: number; tempo: boolean;
  atk: number; def: number; speed: number; tempSpeed: number; eliminated?: boolean;
  hand: EngineCard[]; deck: EngineCard[]; discard: EngineCard[]; played: EngineCard[]; equipment: EngineCard[]; destroyed: EngineCard[];
  exhaustedEquipment: string[]; statuses: EngineStatus[]; learnedCombos: EngineCard[];
  comboAttemptedThisTurn?: boolean; practiceUsed?: boolean; badHabitFocusUsed?: boolean; attackCount?: number;
  completedTasks: number[]; trainingStripes?: unknown; purchases?: number; plays?: number;
  roster?: { character: EngineCard; hp?: number; maxHp?: number; knockedOut: boolean }[] | null; activeIndex?: number; isBoss?: boolean;
  /** Free-for-All: the opponent this seat's untargeted effects name this turn (null: the engine's default). */
  targetId?: number | null;
};
export type EngineGame = {
  seed: number; players: EngineSeat[]; phase: string; activePlayer: number; round: number; turnOrder: number[];
  winner: number | null; reason: string; pendingChoice: EnginePending | null;
  market: EngineCard[]; marketDeck: EngineCard[]; currentLocation: EngineCard | null; events: EngineEvent[];
  definition: { rulesVersion: string; progression: { belts: { id: string; name: string; color: string; xp: number; exam: { title: string; summary: string }; reward: { summary: string } }[] }; economy: { badHabitFocus?: { catalogId: string } } };
  advanceAutomaticEvents(): void; getLegalActions(id: number): EngineAction[]; applyAction(action: EngineAction): boolean; resolveChoice(choice: { optionId: string }): boolean;
  defaultAction(legal: EngineAction[]): EngineAction; defaultChoice(): { optionId: string };
  legalTargets(player: EngineSeat): EngineSeat[]; purchaseCost(player: EngineSeat, card: EngineCard): number;
  canPromote(player: EngineSeat): boolean; statusValue(player: EngineSeat, action: string): number;
  /** Second Printing Learned Combos (engine/combos/learned-combos.mjs): the Combos a player knows, their Momentum meter, a
   * known or offered Combo by instance, and the learning rules (null at a table without Combo learning). */
  knownCombos?(player: EngineSeat): EngineCard[]; momentum?(player: EngineSeat): number; comboCard?(instanceId: string): EngineCard | null;
  comboRules?: { momentum: { cap: number }; known: { max: number }; draft?: { offers: number } | null } | null;
  /** Tempo (engine/tempo.mjs): the Speeds Honor read to lock this round's order, whether a fighter holds Tempo this
   * round, and what it would give a strike against a fighter. */
  turnOrderSpeeds?: Record<number, number>;
  holdsTempoThisRound?(player: EngineSeat): boolean;
  tempoAmount?(fighter: EngineSeat, opposing: EngineSeat, use?: "attack" | "guard"): number;
};

export type SessionMode = "quick-duel" | "standard-clash" | "tag-team" | "dojo-drama";
/** A mode's run context, shown on the mat during its bout (app/mat/event-context-strip.tsx): a title, a badge and facts. */
export type EventContext = { title: string; badge?: string; facts: { label: string; value: string }[] };

export type SessionSetup = {
  mode: SessionMode;
  seed: number;
  /** Fighter catalog IDs by seat (the first fighter of each roster in roster modes). */
  fighters: string[];
  /** Tag Team and Boss Blitz: each player seat's three-fighter roster, by catalog ID. */
  rosters?: string[][];
  /** Team play (Tag Team's 2v2 Dojo War): the seats of each team, e.g. [[0, 2], [1, 3]]. Left out, every seat is its own team. */
  teams?: number[][];
  humanSeats: number[];
  rulesVersion: string;
  /** Table options from content/dojo-game.json `tableOptions` (tempo, locations, market, house rules, card pool). */
  table?: TableOptions;
  /** How well computer seats play: "student" | "certified" | "master" (engine/bots/difficulty.mjs). */
  difficulty?: string;
  /** "arena": the retired Test Arena (First Printing). Kept only so older saves are recognised and refused. */
  variant?: "arena";
  /** Fighter cards that are not in the catalog (the Test Arena's Dummy), by catalog ID. */
  characterCards?: EngineCard[];
  /** Boss Blitz: the three Boss Profiles for Rival, Mini-Boss and Final Boss (a Case File), by Catalog ID. */
  bossProfiles?: string[];
  /** Boss Blitz: the stages to play, in ladder order (a Story Mode act elite plays one); all three when left out. */
  bossStages?: string[];
  /** Boss Blitz: a personal encounter per planned stage (engine/bosses/boss-encounter.mjs), or null for the shared Arsenal. */
  encounters?: (Record<string, unknown> | null)[];
  /** Start mid-fight (engine/positions.mjs): HP, hands, Equipment, Focus, XP, round. Applied before the first decision. */
  position?: { round?: number; seats?: { hp?: number; maxHp?: number; focus?: number; xp?: number; hand?: string[]; equipment?: string[]; deckTop?: string[]; discard?: string[]; deck?: string[]; remove?: string[]; redeal?: boolean }[] };
  /**
   * A special match (the Daily Bout, Orientation Day, a puzzle, a Case File, a Field Test bout). The engine never reads
   * it. `carbon`: a Story Mode Carbon bout, where the copied fighter never speaks (app/result/match-events.ts matchBanterMode).
   * `context`: what the mode wants kept in view during the bout (a Story Mode run's strip), shown as plain text.
   */
  /** `chapter`: the story chapter a bout belongs to, and `finishes` when winning it finishes that chapter (earnRules.storyReplay). */
  event?: { kind: string; id?: string; day?: number; carbon?: boolean; context?: EventContext; chapter?: string; finishes?: boolean; finishedBefore?: number };
  /** A career table (it pays and records card stamps), decided when the table is set up. Older saves: a table with a card pool. */
  career?: boolean;
  /** The printing of the game (app/play/editions.ts). Stamped on every session; older saves are inferred from their table. */
  edition?: Edition;
  /** Which meaning of the table options this setup was made under (TABLE_REVISION). Stamped on every new session. */
  tableRevision?: number;
  /**
   * Whether the player may hand their seat to Auto (docs/auto-battle-plan.md §3.9), decided when the match is set up
   * so a resumed save knows it. Left out, the seats and the event kind decide (autoAllowedFor). The engine never reads it.
   */
  auto?: { allowed: boolean };
};
/** `cardPool`: the Catalog IDs this table plays with (the seated players' collections); null is the full catalog. */
/** `experiments`: the retired v1.7 test packages (First Printing). Kept only so older saves are recognised and refused. */
/** `customCards` and `customCardPlacement`: forged cards (engine/custom-cards.mjs), dealt into a deck (the Forge's test
 * bench) or placed in the Market (the Forge Five, app/forge/forge-five.ts). */
/** `seatUpgrades`: what the player's Gold Stars bought for their seat (engine/seat-upgrades.mjs, app/forge/workshop-table.ts). */
/** `printing`: "combat-v3" plays Quick Duel with the Second Printing cards that run (engine/game.mjs). */
/** `balancedMarketCaps`: "fixed" keeps a balanced Market's older fixed price caps (set only by currentSetup). */
/** `learnedCombos`: "off" keeps an older Second Printing table without Combo learning or Momentum, and "v1" one with the
 * first learning rules (set only by currentSetup). */
/** `starters`: "canonical" keeps an older Second Printing table's canonical starter deck (set only by currentSetup). */
export type TableOptions = { starters?: "canonical"; tempo?: boolean; locations?: boolean; balancedMarket?: boolean; balancedMarketCaps?: "fixed"; learnedCombos?: "off" | "v1"; houseRules?: string[]; cardPool?: string[] | null; experiments?: { modules: string[]; exclude?: string[] }; customCards?: unknown[]; customCardPlacement?: "deck" | "market"; seatUpgrades?: unknown[]; printing?: "combat-v3" };
export type Decision = { kind: "action"; action: EngineAction } | { kind: "choice"; optionId: string };
/** Who is making a seat's decisions (engine/seat-control.mjs): a person, an Auto style, or the computer opponent. */
type Controller = { kind: "person" } | { kind: "auto"; style: string } | { kind: "computer" };
/** A change of hands: from decision number `at` on, `seat` is played by `controller`. */
type ControlEntry = { at: number; seat: number; controller: Controller };
/** Who made one decision, kept beside it: the seat, whether it was the seat's own turn (`turn`: the engine's turn
 * counter), the window it answered, and whether Auto made it. Rebuilt on restore from the decisions and the control log. */
/** `unwatched`: Auto made it while nobody watched (Skip to result, or a bout finished while its player was away). */
/** `speed`: Auto made it while watched faster than 1x (the shared auto-speed setting of the mat and the pop-up). */
type DecisionMark = { seat: number; own: boolean; turn: number; window: string | null; auto: boolean; unwatched?: boolean; speed?: number };
/**
 * A saved match: setup + decisions is the whole game. `control` (left out when a person played every decision, as in
 * every save made before Auto) says who played each owned seat when. `unattended`: Auto had the seat when the player
 * left, so the match is finished without them (app/mat/auto-runner.ts). `reel`: the match is playing on Auto in the app
 * shell's pop-up (app/mat/live-bout.ts), not on the mat. The engine never reads either flag.
 */
/**
 * `watched`: how Auto's decisions were seen, by decision number, so a reload counts them as they were played (decision
 * 268): `speeds` for those watched faster than 1x, `unwatched` for those finished with nobody watching. Absent: 1x, watched.
 */
type SavedWatch = { speeds?: Record<string, number>; unwatched?: number[] };
export type SavedSession = { format: 1; setup: SessionSetup; decisions: Decision[]; control?: ControlEntry[]; watched?: SavedWatch; unattended?: true; reel?: true };
/** `pace: "decision"` stops after every decision an Auto seat makes, so the mat can show each Auto choice. */
type StepOptions = { maxSteps?: number; pace?: "beat" | "decision" };
export type BotPolicy = { chooseAction(game: EngineGame, legal: EngineAction[]): EngineAction; chooseChoice(game: EngineGame, pending: EnginePending): { optionId: string } };

const VISIBLE_BEATS = new Set(["attack", "knockout", "elimination", "promotion", "victory", "scene-change", "combo-completed", "purchase"]);
const defaultPolicy: BotPolicy = { chooseAction: (game, legal) => game.defaultAction(legal), chooseChoice: (game) => game.defaultChoice() };

function characterFor(catalogId: string, extra: EngineCard[] = []) {
  const custom = extra.find((card) => card.catalogId === catalogId);
  if (custom) return custom;
  const cards = clashData().cards as EngineCard[];
  const card = cards.find((entry) => entry.cardType === "Character" && (entry.catalogId === catalogId || entry.id === catalogId));
  if (!card) throw new Error(`Unknown fighter ${catalogId}`);
  return card;
}

/** A Second Printing table in a mode its engine plays: the redesigned cards that run, on their own engine (app/play/editions.ts). */
export const playsSecondPrinting = (setup: SessionSetup) => playsSecondPrintingPack(setup);

/**
 * The meaning of a table's options, newest last. 1 (Dec 2026): item wear became the optional Durability house rule; a
 * Second Printing table made before it always wore its Weapons and Armor. 2 (Dec 2026): Second Printing Locations
 * follow the table's Locations switch; a Second Printing table made before it never had a Location. 3 (Dec 2026): a
 * balanced opening Market widens each guarantee's price cap until enough different cards qualify (engine/
 * market-guarantees.mjs); a balanced table of either printing made before it kept the caps fixed. 4 (Dec 2026): Second
 * Printing players learn Learned Combos at Belt promotions and by Breakthrough, and fill Momentum with Hits and Blocks
 * (engine/combos/learned-combos.mjs); a Second Printing table made before it had none of that. 5 (Dec 2026): Combo offers
 * calm down (one draft sheet per promotion, a Combo offered to a player once a match, at most one quiet Breakthrough a
 * match); a Second Printing table made at revision 4 keeps the first learning rules ("v1"). 6 (Dec 2026): the Second
 * Printing deals its rewritten starter deck (Basic Jab draws on a Hit, High Guard counters on a Block; engine/
 * second-printing-game.mjs starterOverlay); a Second Printing table made before it keeps the canonical starters.
 */
export const TABLE_REVISION = 6;

type TableUpgrade = { revision: number; applies: (setup: SessionSetup) => boolean; upgrade: (table: TableOptions) => TableOptions };

/** What a table set up before each revision must keep to rebuild the game it was played in. */
const TABLE_UPGRADES: TableUpgrade[] = [
  { revision: 1, applies: playsSecondPrinting, upgrade: (table) => ({ ...table, houseRules: [...new Set([...(table.houseRules ?? []), DURABILITY])] }) },
  { revision: 2, applies: playsSecondPrinting, upgrade: (table) => ({ ...table, locations: false }) },
  { revision: 3, applies: (setup) => setup.table?.balancedMarket === true, upgrade: (table) => ({ ...table, balancedMarketCaps: "fixed" }) },
  { revision: 4, applies: playsSecondPrinting, upgrade: (table) => ({ ...table, learnedCombos: "off" }) },
  { revision: 5, applies: playsSecondPrinting, upgrade: (table) => table.learnedCombos === "off" ? table : { ...table, learnedCombos: "v1" } },
  { revision: 6, applies: playsSecondPrinting, upgrade: (table) => ({ ...table, starters: CANONICAL_STARTERS }) },
];

/**
 * A saved setup brought up to the current table revision, so it rebuilds the game it was played in: an older Second
 * Printing setup plays with Durability, without Locations and without Combo learning (or with the first learning
 * rules), and an older balanced Market
 * keeps its fixed price caps.
 * A setup already at the current revision is returned as it is.
 */
export function currentSetup(setup: SessionSetup): SessionSetup {
  const revision = setup.tableRevision ?? 0;
  if (revision >= TABLE_REVISION) return setup;
  const upgrades = TABLE_UPGRADES.filter((step) => step.revision > revision && step.applies(setup));
  if (!upgrades.length) return { ...setup, tableRevision: TABLE_REVISION };
  return { ...setup, tableRevision: TABLE_REVISION, table: upgrades.reduce((table, step) => step.upgrade(table), { ...setup.table }) };
}

/**
 * A save's `watched` record, kept only where it is usable (a save is data from storage): decision numbers inside the
 * save, speeds the auto-speed setting offers. Anything else replays as watched at 1x.
 */
function savedWatch(raw: SavedWatch | undefined, decisions: number) {
  const index = (key: string | number) => { const value = Number(key); return Number.isInteger(value) && value >= 0 && value < decisions ? value : null; };
  const speeds = new Map<number, number>();
  for (const [key, speed] of Object.entries(raw?.speeds ?? {})) { const at = index(key); if (at !== null && (AUTO_SPEEDS as readonly number[]).includes(speed) && speed > 1) speeds.set(at, speed); }
  const unwatched = new Set((Array.isArray(raw?.unwatched) ? raw!.unwatched : []).map(index).filter((at): at is number => at !== null));
  return { speeds, unwatched };
}

/** The setup with its card pool decided once, so saves and replays reproduce the same table. */
function withCardPool(setup: SessionSetup, source: () => string[] | null): SessionSetup {
  // Second Printing is a preview the collection does not cover yet: its Market is every card that runs.
  if (playsSecondPrinting(setup)) return { ...setup, table: { ...setup.table, cardPool: null } };
  if (setup.table && "cardPool" in setup.table) return setup;
  const cardPool = source();
  return cardPool ? { ...setup, table: { ...setup.table, cardPool } } : setup;
}

type StarterRule = "second-printing" | typeof CANONICAL_STARTERS;
const spData = new Map<StarterRule, unknown>();
/** The Second Printing game data, built once per starter rule from the runtime pack (an older table's canonical starters). */
function secondPrintingData(starters: StarterRule = "second-printing") {
  if (!spData.has(starters)) spData.set(starters, createSecondPrintingData(clashData(), { cards: (secondPrintingPack as unknown as { cards: unknown[] }).cards, programs: (secondPrintingPack as unknown as { programs: Record<string, unknown> }).programs, statuses: secondPrintingStatuses, learnedCombos: (secondPrintingPack as unknown as { learnedCombos: unknown }).learnedCombos, tempo: (secondPrintingPack as unknown as { tempo?: unknown }).tempo }, { starters }));
  return spData.get(starters);
}

/** Who sits at the table, as the engine reads it: each seat's roster, or one fighter per seat. */
function seatsConfig(setup: SessionSetup) {
  const seats = setup.rosters?.length ?? setup.fighters.length;
  return {
    seed: setup.seed,
    mode: setup.mode,
    players: seats,
    ...(setup.rosters ? { rosters: setup.rosters } : { characters: setup.fighters.map((id) => characterFor(id, setup.characterCards)) }),
    ...(setup.teams ? { teams: setup.teams } : {}),
    strategies: Array.from({ length: seats }, () => "balanced"),
  };
}

/** A Boss fight's planned Profiles, stages and encounters, when the setup names them. */
const bossConfig = (setup: SessionSetup) => ({
  ...(setup.bossProfiles ? { bossProfiles: setup.bossProfiles } : {}),
  ...(setup.bossStages ? { stagePlan: setup.bossStages } : {}),
  ...(setup.encounters ? { encounters: setup.encounters } : {}),
});

/** The Second Printing game for a setup, in any mode its engine plays (engine/table-modes.mjs). */
function secondPrintingGame(setup: SessionSetup) {
  const { experiments: _modules, printing: _printing, starters, ...table } = setup.table ?? {};
  return createSecondPrintingModeGame(EngineSession.secondPrintingData(starters ?? "second-printing"), { ...seatsConfig(setup), table, ...bossConfig(setup) });
}

/**
 * A NEW table that names no printing deals the Second Printing (the First Printing is retired, cut-over M12). Only a
 * setup that says nothing about its printing is filled in: no edition stamp, no card pack, no Test Arena variant, no
 * v1.7 modules. A setup that does ask for the First Printing (its stamp, the Test Arena variant, v1.7 modules) is
 * refused by the constructor: no First Printing game can be built. Saved setups never come through here unchecked:
 * `EngineSession.restore` and the replay-code decoder refuse a retired (First Printing) setup first, because an
 * unstamped OLD save means the First Printing.
 */
function withDefaultPrinting(setup: SessionSetup): SessionSetup {
  const table = setup.table;
  if (setup.edition || setup.variant || table?.printing || table?.experiments?.modules?.length) return setup;
  return { ...setup, table: { ...table, printing: SECOND_PRINTING_PACK } };
}

/** What a new setup that asks for the retired First Printing is told (EngineSession's constructor). */
const FIRST_PRINTING_REFUSED = "The First Printing is retired: a new match deals the Second Printing (no First Printing edition, Test Arena variant or v1.7 experiment modules).";

/**
 * Whether a match's player may hand their seat to Auto (docs/auto-battle-plan.md §3.9): exactly one seat belongs to a
 * person (never a match between friends) and the event kind does not need the player (a puzzle, an exam, a lesson).
 * `offer: false` (a launch request) can only narrow this, never widen it.
 */
export function autoAllowedFor(setup: Pick<SessionSetup, "humanSeats" | "event">, { offer = true }: { offer?: boolean } = {}) {
  return offer && setup.humanSeats.length === 1 && eventAllowsAuto(setup.event?.kind);
}

export function newSeed() {
  return Math.floor(Math.random() * 2 ** 31) || 1;
}

export class EngineSession {
  readonly game: EngineGame;
  readonly setup: SessionSetup;
  readonly decisions: Decision[] = [];
  /** Changes of hands, in order (engine/seat-control.mjs). Empty while every owned seat is a person's. */
  readonly control: ControlEntry[] = [];
  /** Who made each decision, one per decision. */
  readonly marks: DecisionMark[] = [];
  /** The policy the caller handed in for computer seats (a Ladder or coaching wrapper), kept for a restart. */
  private readonly customPolicy: BotPolicy | undefined;
  private readonly policyFor: (controller: Controller) => BotPolicy;

  /**
   * Where a new table's card pool comes from when its setup does not name one: the player's
   * collection (app/career/career.ts), or null for the full catalog (Open Dojo, or no career).
   */
  static cardPoolSource: () => string[] | null = () => tableCardPool();
  /** Whether a new table is a career table (the player keeps records and is not in Open Dojo). */
  static careerSource: () => boolean = () => collectionActive();
  /** The Second Printing game data (the runtime pack). Node tests may hand in other Second Printing data. */
  static secondPrintingData: (starters?: StarterRule) => unknown = secondPrintingData;

  constructor(requested: SessionSetup, policy?: BotPolicy) {
    const setup = withDefaultPrinting(requested);
    if (isRetiredSetup(setup)) throw new Error(FIRST_PRINTING_REFUSED);
    // A setup without a revision is a new table; one stamped with an older revision plays the game it was set up for.
    const { tableRevision, ...revised } = currentSetup({ ...setup, tableRevision: setup.tableRevision ?? TABLE_REVISION });
    // An assist (the Care Package) never joins a shared or friend match, whatever table asked for it, nor one where a
    // seat it would deal a pack to is not the player's.
    const { definition } = clashData();
    const assisted = withAllowedAssists(withCardPool(revised, EngineSession.cardPoolSource), assistHouseRules(definition), openingPackSeats(definition));
    this.setup = { ...assisted, edition: editionOf(setup), tableRevision, career: setup.career ?? (setup.table && "cardPool" in setup.table ? Boolean(setup.table.cardPool) : EngineSession.careerSource()) };
    this.customPolicy = policy;
    const computer = policy ?? (setup.difficulty ? difficultyPolicy(setup.difficulty) as BotPolicy : defaultPolicy);
    this.policyFor = controllerPolicies({ computer, styles: AUTO_STYLES }) as (controller: Controller) => BotPolicy;
    this.game = secondPrintingGame(this.setup) as unknown as EngineGame;
    if (setup.position) applyPosition(this.game, setup.position);
    this.game.advanceAutomaticEvents();
  }

  /**
   * Rebuild a saved game by replaying its decisions; null if the save no longer replays. A First Printing save is
   * retired (app/play/retired-match.ts) and never rebuilds: callers tell it apart from a broken one with `isRetiredSave`.
   */
  static restore(saved: SavedSession, policy?: BotPolicy): EngineSession | null {
    if (saved?.format !== 1 || !saved.setup || isRetiredSave(saved)) return null;
    try {
      // A save records its pool; an older save without one was played with the full catalog.
      const setup = currentSetup(saved.setup);
      const session = new EngineSession({ ...setup, table: { cardPool: null, ...setup.table } }, policy);
      // The log is keyed by decision number, so replaying under it gives every decision its maker back.
      session.control.push(...session.savedControl(saved));
      // Each Auto decision is replayed as it was seen then, never at the speed set now.
      const watched = savedWatch(saved.watched, saved.decisions.length);
      try {
        for (const [index, decision] of saved.decisions.entries()) {
          session.replaying = { speed: watched.speeds.get(index) ?? 1, unwatched: watched.unwatched.has(index) };
          if (!session.apply(decision)) return null;
        }
      } finally { session.replaying = null; }
      return session;
    } catch (error) { softFailure("session-restore", error);
      return null;
    }
  }

  save(): SavedSession {
    const speeds: Record<string, number> = {};
    const unwatched: number[] = [];
    this.marks.forEach((mark, index) => { if (mark.unwatched) unwatched.push(index); else if ((mark.speed ?? 1) > 1) speeds[index] = mark.speed!; });
    const watched: SavedWatch = { ...(Object.keys(speeds).length ? { speeds } : {}), ...(unwatched.length ? { unwatched } : {}) };
    return { format: 1, setup: this.setup, decisions: [...this.decisions], ...(this.control.length ? { control: this.control.map((entry) => ({ ...entry })) } : {}), ...(Object.keys(watched).length ? { watched } : {}) };
  }

  /**
   * The same match from the first bell (Take over: "Start this bout over"): the same setup (seed, fighters, table,
   * position, encounters), no decisions, every owned seat back with its person.
   */
  restart(): EngineSession {
    return new EngineSession(this.setup, this.customPolicy);
  }

  get over() { return this.game.winner !== null; }

  isHuman(seat: number) { return this.setup.humanSeats.includes(seat); }

  // ---- Seat controllers (docs/auto-battle-plan.md §3.1) ----

  /** Who is making `seat`'s decisions now. */
  controllerOf(seat: number): Controller {
    return controllerAt(this.control, seat, this.decisions.length, this.isHuman(seat)) as Controller;
  }

  /** Whether `seat` may be handed to Auto: its person's seat, in a match that allows Auto, still being played. */
  canAuto(seat: number) {
    if (this.over || !this.isHuman(seat)) return false;
    const allowed = this.setup.auto ? this.setup.auto.allowed : true;
    return allowed && autoAllowedFor(this.setup);
  }

  /**
   * Hand `seat` to a controller: a person, or Auto in a style (an unknown style plays the default). Only the seat's
   * owner changes hands, never a computer seat. Nothing in the game changes, the RNG included: the next decision is
   * simply made by the new controller. Returns whether the seat is now played by it.
   */
  setController(seat: number, controller: Controller): boolean {
    if (this.over || !this.isHuman(seat) || controller.kind === "computer") return false;
    const next: Controller = isAuto(controller) ? autoController(autoStyleById((controller as { style: string }).style).id) as Controller : PERSON as Controller;
    if (isAuto(next) && !this.canAuto(seat)) return false;
    if (sameController(this.controllerOf(seat), next)) return true;
    const at = this.decisions.length;
    const last = this.control.at(-1);
    // Two changes with no decision between them: only the last one ever decided anything.
    if (last && last.at === at && last.seat === seat) this.control.pop();
    if (!sameController(this.controllerOf(seat), next)) this.control.push({ at, seat, controller: next });
    return true;
  }

  /** Every owned seat still in the match is on Auto (the match can finish without its person). */
  allOnAuto() {
    return this.setup.humanSeats.length > 0 && this.setup.humanSeats.every((seat) => this.game.players[seat]?.eliminated || isAuto(this.controllerOf(seat)));
  }

  /**
   * How many of an owned seat's turns it played, in how many Auto made a decision (the Merit split, §3.8), and in how
   * many Auto finished unattended (`unwatchedTurns`, only when there are any: their Merit goes on the Timesheet).
   */
  turnSplit(seat = this.setup.humanSeats[0] ?? 0): { turns: number; autoTurns: number; unwatchedTurns?: number; watchedSpeeds?: Record<string, number> } {
    return turnSplit(this.marks, seat);
  }

  /** Whether decision number `index` was made by a person (or the computer), not by Auto. */
  decidedByAuto(index: number) { return Boolean(this.marks[index]?.auto); }

  /** The seat whose input the game is waiting on, or null when it can advance by itself. */
  waitingOn(): number | null {
    const { game } = this;
    if (game.winner !== null) return null;
    if (game.pendingChoice) return game.pendingChoice.playerId;
    if (game.phase === "Honor") return null;
    return game.activePlayer;
  }

  /** The game waits on a seat a person is playing now (not one handed to Auto). */
  personToAct() {
    const seat = this.waitingOn();
    return seat !== null && isPerson(this.controllerOf(seat)) && !this.game.players[seat].eliminated;
  }

  /** Kept for the mat: the same as personToAct. */
  humanToAct() { return this.personToAct(); }

  legalFor(seat: number): EngineAction[] {
    const { game } = this;
    if (game.winner !== null || game.pendingChoice || game.activePlayer !== seat || game.phase === "Honor") return [];
    return game.getLegalActions(seat);
  }

  act(action: EngineAction) { return this.apply({ kind: "action", action }); }

  choose(optionId: string) { return this.apply({ kind: "choice", optionId }); }

  /**
   * Let every seat a person is not playing (computer seats, seats on Auto, and automatic Honor) move until a person
   * must act, the game ends, or something worth watching happens. Each seat plays with its own controller's policy.
   * With `pace: "decision"` it also stops after each Auto decision. Returns the events produced.
   */
  stepBots(options: number | StepOptions = {}): EngineEvent[] {
    const { maxSteps = 40, pace = "beat" } = typeof options === "number" ? { maxSteps: options } : options;
    const { game } = this;
    const before = game.events.length;
    for (let step = 0; step < maxSteps && game.winner === null; step += 1) {
      game.advanceAutomaticEvents();
      const seat = this.waitingOn();
      if (seat === null) break;
      const controller = this.controllerOf(seat);
      if (isPerson(controller) && !game.players[seat].eliminated) break;
      if (!this.botMove(seat, this.policyFor(controller))) break;
      if (pace === "decision" && isAuto(controller)) break;
      if (game.events.slice(before).some((event) => VISIBLE_BEATS.has(event.type))) break;
    }
    return game.events.slice(before);
  }

  /**
   * Play on at once until the match ends or a person must act (Skip to result, and a match finished while its player
   * is away). Bounded like the Corporate Ladder's auto-battle. Returns whether the match is over.
   */
  runToEnd(limit = 3000): boolean {
    // Nobody watches these decisions: Auto's turns played here are charged to the Timesheet (§3.4 of the progression plan).
    this.unwatched = true;
    try {
      for (let guard = 0; guard < limit && !this.over && !this.personToAct(); guard += 1) {
        const decisions = this.decisions.length;
        const events = this.game.events.length;
        this.stepBots(200);
        if (this.stuck || (this.decisions.length === decisions && this.game.events.length === events)) break;
      }
    } finally { this.unwatched = false; }
    return this.over;
  }

  /** Set while runToEnd plays on with nobody watching. */
  private unwatched = false;

  /**
   * The speed Auto's turns are being watched at: the mat and the floating pop-up share the device's auto-speed setting
   * (app/mat/auto-battle-controls.ts), so it is read as each Auto decision is made. Replaceable for tests.
   */
  watchSpeed: () => number = () => readAutoSpeed();

  /** While restore replays a save: how the decision being replayed was seen when it was made. */
  private replaying: { speed: number; unwatched: boolean } | null = null;

  /** One decision by a seat's policy. If the policy picks something the engine refuses, try the other options. */
  private botMove(seat: number, policy: BotPolicy) {
    const { game } = this;
    const pending = game.pendingChoice;
    if (pending) {
      const preferred = policy.chooseChoice(game, pending).optionId;
      const ordered = [preferred, ...pending.options.map((option) => option.id).filter((id) => id !== preferred)];
      if (ordered.some((optionId) => this.apply({ kind: "choice", optionId }))) return true;
      this.stuck = { kind: pending.kind, playerId: pending.playerId, options: pending.options.map((option) => option.id) };
      return false;
    }
    const legal = game.getLegalActions(seat);
    const preferred = policy.chooseAction(game, legal);
    return [preferred, ...legal.filter((action) => action !== preferred)].some((action) => this.apply({ kind: "action", action }));
  }

  /** Set when the engine offered a decision none of whose options it would accept (an engine bug). */
  stuck: { kind: string; playerId: number; options: string[] } | null = null;

  private apply(decision: Decision) {
    const { game } = this;
    game.advanceAutomaticEvents();
    const mark = this.markFor(decision);
    const applied = decision.kind === "choice" ? game.resolveChoice({ optionId: decision.optionId }) : game.applyAction(decision.action);
    if (!applied) return false;
    this.decisions.push(decision);
    this.marks.push(mark);
    game.advanceAutomaticEvents();
    return true;
  }

  /**
   * A save's control log, keeping only the hand-offs setController could have made (a save is data from storage): in
   * decision order, no later than the save's last decision, on a seat its person owns, to that person or to Auto where
   * this match allows Auto. A style no longer on file plays the default, as setController does. Anything else would
   * let a save seat a person in the computer's chair, or pay a person's rate for the computer's play.
   */
  private savedControl(saved: SavedSession): ControlEntry[] {
    const entries = Array.isArray(saved.control) ? saved.control.filter(validEntry) as ControlEntry[] : [];
    const ordered = entries.every((entry, index) => index === 0 || entries[index - 1].at <= entry.at);
    const fits = (entry: ControlEntry) => entry.at <= saved.decisions.length && this.isHuman(entry.seat)
      && (isPerson(entry.controller) || (isAuto(entry.controller) && this.canAuto(entry.seat)));
    if (!ordered || !entries.every(fits)) return [];
    return entries.map(({ at, seat, controller }) => ({ at, seat, controller: (isAuto(controller) ? autoController(autoStyleById((controller as { style: string }).style).id) : PERSON) as Controller }));
  }

  /** Who is about to make `decision`, read before it is applied. */
  private markFor(decision: Decision): DecisionMark {
    const { game } = this;
    const pending = game.pendingChoice;
    const seat = decision.kind === "choice" ? pending?.playerId ?? game.activePlayer : decision.action.playerId;
    const auto = isAuto(this.controllerOf(seat));
    const unwatched = auto && (this.replaying ? this.replaying.unwatched : this.unwatched);
    const speed = auto && !unwatched ? (this.replaying ? this.replaying.speed : this.watchSpeed()) : 1;
    return { seat, own: !pending && game.activePlayer === seat, turn: (game as unknown as { turns?: number }).turns ?? 0, window: pending?.kind ?? null, auto, ...(unwatched ? { unwatched: true } : {}), ...(speed > 1 ? { speed } : {}) };
  }
}

