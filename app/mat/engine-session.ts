// A browser session around the canonical engine: who sits where, which seats are human, and
// the full list of decisions taken. Setup + decisions is the whole game, so the same record
// drives save/resume, rematches and (later) peer-to-peer play. Framework-free on purpose.
import { createSecondPrintingModeGame } from "../../engine/game-factory.mjs";
import { clashData, type EngineCard } from "./clash-engine.ts";
import { difficultyPolicy } from "../../engine/bots/difficulty.mjs";
import { CANONICAL_STARTERS, createSecondPrintingData } from "../../engine/game.mjs";
// The play copy of the Second Printing runtime (scripts/lib/shell-slices.mjs): every card and program, without the design
// notes no mat shows, so the mat downloads about a third less.
import secondPrintingPack from "../data/second-printing-play.json" with { type: "json" };
import secondPrintingStatuses from "../../content/editions/second-printing/statuses.json" with { type: "json" };
import { applyPosition } from "../../engine/positions.mjs";
import { collectionActive, tableCardPool } from "../career/career.ts";
import { editionOf, playsSecondPrintingPack, SECOND_PRINTING_PACK, type Edition } from "../play/editions.ts";
import { isRetiredSave, isRetiredSetup } from "../play/retired-match.ts";
import { DURABILITY } from "./durability.ts";
import { openingPackSeats, withAllowedAssists } from "../play/care-package.ts";
import { assistHouseRules } from "../../engine/table-options.mjs";
import { BoutSession, READABLE_FORMATS } from "../../engine/bout/session.mjs";
import { AUTO_STYLES, autoStyleById } from "./auto-styles.ts";
import { coachingPlanSpec } from "../today/quarterly-plans.ts";
import { eventAllowsAuto } from "../result/match-events.ts";
import { AUTO_SPEEDS, readAutoSpeed } from "./auto-battle-controls.ts";
import { softFailure } from "../platform/soft-failure.ts";
import type { ArenaSeatState } from "./arena-moment.ts";

/** `cardId` and `forgetId`: the card an option uses (a Combo draft names the Combo learned and the one it replaces). */
/** `recommended`/`why`: the option a coach recommends, with its one-line reason (the coach's call between Boss stages). */
type EngineOption = { id: string; label: string; cardId?: string; forgetId?: string; recommended?: boolean; why?: string };
export type EnginePending = { kind: string; playerId: number; attackerId?: number; targetPlayerId?: number; cardId?: string; zone?: string; options: EngineOption[]; [key: string]: unknown };
/** `forgetId` and `decline`: answering a standing Combo offer (Second Printing Breakthrough). */
export type EngineAction = { type: string; playerId: number; cardId?: string; targetId?: number; zone?: string; part?: string; fighterIndex?: number; replaceCardIds?: string[]; forgetId?: string; decline?: boolean };
export type EngineEvent = { type: string; [key: string]: unknown };
export type EngineStatus = { id?: string; action: string; amount?: number; value?: unknown; duration?: string; sourceId?: string };
export type EngineSeat = {
  id: number; character: EngineCard; hp: number; maxHp: number; xp: number; beltIndex: number; focus: number; tempo: boolean;
  atk: number; def: number; speed: number; tempSpeed: number; eliminated?: boolean;
  hand: EngineCard[]; deck: EngineCard[]; discard: EngineCard[]; played: EngineCard[]; equipment: EngineCard[]; destroyed: EngineCard[];
  exhaustedEquipment: string[]; statuses: EngineStatus[]; learnedCombos: EngineCard[];
  arena?: ArenaSeatState;
  comboAttemptedThisTurn?: boolean; practiceUsed?: boolean; badHabitFocusUsed?: boolean; attackCount?: number;
  completedTasks: number[]; trainingStripes?: unknown; purchases?: number; plays?: number;
  roster?: { character: EngineCard; hp?: number; maxHp?: number; knockedOut: boolean; statuses?: EngineStatus[] }[] | null; activeIndex?: number; isBoss?: boolean;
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
  benchedStatusNames?(player: EngineSeat, index: number): string[];
  /** Second Printing Learned Combos (engine/combos/learned-combos.mjs): the Combos a player knows, their Momentum meter, a
   * known or offered Combo by instance, and the learning rules (null at a table without Combo learning). */
  knownCombos?(player: EngineSeat): EngineCard[]; momentum?(player: EngineSeat): number; comboCard?(instanceId: string): EngineCard | null;
  /** A card's effect program (Second Printing), read for what it prints, never run. */
  program?(card: EngineCard): unknown;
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

/** engine/positions.mjs's Position: where a game starts (a Kata Problem, a Field Test bout, a Daily Bout challenge). */
export type SeatPosition = { hp?: number; maxHp?: number; hpBonus?: number; focus?: number; xp?: number; hand?: string[]; addHand?: string[]; equipment?: string[]; deckTop?: string[]; discard?: string[]; deck?: string[]; remove?: string[]; redeal?: boolean; combos?: string[]; momentum?: number };
export type SeatedPosition = { round?: number; scene?: string[]; seats?: SeatPosition[] };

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
  /**
   * Each seat's controller from decision 0 (engine/seat-control.mjs; docs/auto-play.md): `computer {spec}` for a named
   * judgement (the Ladder, Story, the Quarterly Review), `auto {style}`, or null for the default (a person on an owned
   * seat, the match's computer otherwise). The seat's owner (who is paid) stays `humanSeats`. Left out, every seat
   * starts with its default, as in every save made before it.
   */
  controllers?: (Controller | null)[];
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
  /**
   * Boss Blitz: the Boss rules revision this fight is dealt under. 2 plays the readable Boss Turn
   * (docs/boss-encounter-v2.md); 3 plays Bosses V3 (docs/bosses-v3.md) and needs `bossEncounters`. Left out, the
   * original rules: every save made before it.
   */
  bossRevision?: 2 | 3;
  /** Bosses V3: one encounter per planned stage (engine/bosses/v3/content.mjs builds them), and the setting it is played at. */
  bossEncounters?: Record<string, unknown>[];
  bossTier?: "standard" | "master";
  /** Start mid-fight (engine/positions.mjs): HP, hands, Equipment, Focus, XP, round, the opening scene. Applied before the first decision. */
  position?: SeatedPosition;
  /**
   * A goal an Auto seat plays to (engine/bout/session.mjs seatPolicy): a Daily Bout's challenge goal and card, for the
   * player's seat, so Auto plays for the day's card as the challenge's proof does (lead, Dec 22).
   */
  autoGoal?: { seat: number; goal: Record<string, unknown>; card: string };
  /**
   * A special match (the Daily Bout, Orientation Day, a puzzle, a Case File, a Field Test bout). The engine never reads
   * it. `carbon`: a Story Mode Carbon bout, where the copied fighter never speaks (app/result/match-events.ts matchBanterMode).
   * `context`: what the mode wants kept in view during the bout (a Story Mode run's strip), shown as plain text.
   */
  /** `chapter`: the story chapter a bout belongs to, and `finishes` when winning it finishes that chapter (earnRules.storyReplay). */
  event?: { kind: string; id?: string; /** The Ladder run the bout belongs to (its receipt carries it). */ runId?: string; attemptId?: string; day?: number; carbon?: boolean; context?: EventContext; chapter?: string; finishes?: boolean; finishedBefore?: number; slot?: string; /** The chapter's act: its Story pay scale (earnRules.storyActs). */ act?: string; practice?: true; from?: string;
    /** A bout started from a position that still counts toward the fighter's Personnel File (app/career/personnel-filing.ts). */
    filesPersonnel?: true };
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
/** A judgement a seat can play with (engine/bout/policy.mjs): a difficulty, optionally with habits and a peeking rule. */
export type PolicySpec = { level: string; habits?: Record<string, unknown>; peeksAtHand?: boolean };
/**
 * Who is making a seat's decisions (engine/seat-control.mjs): a person, an Auto style (optionally following a coaching
 * call), or the computer (the match's own, or on a named judgement).
 */
export type Controller = { kind: "person" } | { kind: "auto"; style: string; plan?: string } | { kind: "computer"; spec?: PolicySpec };
/** A change of hands: from decision number `at` on, `seat` is played by `controller`. */
export type ControlEntry = { at: number; seat: number; controller: Controller };
/** Who made one decision, kept beside it: the seat, whether it was the seat's own turn (`turn`: the engine's turn
 * counter), the window it answered, and whether Auto made it. Rebuilt on restore from the decisions and the control log. */
/** `unwatched`: Auto made it while nobody watched (Skip to result, or a bout finished while its player was away). */
/** `speed`: Auto made it while watched faster than 1x (the shared auto-speed setting of the mat and the pop-up). */
export type DecisionMark = { seat: number; own: boolean; turn: number; window: string | null; auto: boolean; unwatched?: boolean; speed?: number };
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
export type SavedWatch = { speeds?: Record<string, number>; unwatched?: number[] };
/** Format 1 is read forever; format 2 is written only when a save carries setup controllers or a computer hand-back. */
export type SavedSession = { format: 1 | 2; setup: SessionSetup; decisions: Decision[]; control?: ControlEntry[]; watched?: SavedWatch; unattended?: true; reel?: true };
/** `pace: "decision"` stops after every decision an Auto seat makes, so the mat can show each Auto choice. */
type StepOptions = { maxSteps?: number; pace?: "beat" | "decision" };
export type BotPolicy = { chooseAction(game: EngineGame, legal: EngineAction[]): EngineAction; chooseChoice(game: EngineGame, pending: EnginePending): { optionId: string } };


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
  ...(setup.bossRevision ? { bossRevision: setup.bossRevision } : {}),
  ...(setup.bossEncounters ? { bossEncounters: setup.bossEncounters } : {}),
  ...(setup.bossTier ? { bossTier: setup.bossTier } : {}),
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

type BoutSessionBase = new (setup: SessionSetup, options: Record<string, unknown>) => object;
/** The engine's bout session (engine/bout/session.mjs), typed for the app by EngineSession below. */
const BoutSessionClass = BoutSession as unknown as BoutSessionBase;

/**
 * The app's bout session: the setup normaliser (card pool, career, printing, Care Package, table revision) around the
 * engine's BoutSession (engine/bout/session.mjs), which holds the decisions, the control log, the marks and the
 * stepping. The public API is the one the mat, the pop-up and every mode use.
 */
export class EngineSession extends BoutSessionClass {
  declare readonly game: EngineGame;
  declare readonly setup: SessionSetup;
  declare readonly decisions: Decision[];
  /** Changes of hands, in order (engine/seat-control.mjs). Empty while every seat keeps its starting controller. */
  declare readonly control: ControlEntry[];
  /** Who made each decision, one per decision. */
  declare readonly marks: DecisionMark[];
  /** Set when the engine offered a decision none of whose options it would accept (an engine bug). */
  declare stuck: { kind: string; playerId: number; options: string[] } | null;
  /**
   * The speed Auto's turns are being watched at: the mat and the floating pop-up share the device's auto-speed setting
   * (app/mat/auto-battle-controls.ts), so it is read as each Auto decision is made. Replaceable for tests.
   */
  declare watchSpeed: () => number;
  /** Whether anyone can see the bout now; Auto decisions made while nobody can are unwatched. Replaceable for tests. */
  declare watching: () => boolean;
  /** Called after every decision with (mark, index): the recorder (engine/bout/tape.mjs) listens here. */
  declare readonly listeners: ((mark: DecisionMark, index: number) => void)[];
  declare readonly over: boolean;
  declare isHuman: (seat: number) => boolean;
  /** Who is making `seat`'s decisions now. */
  declare controllerOf: (seat: number) => Controller;
  /** Whether `seat` may be handed to Auto: its person's seat, in a match that allows Auto, still being played. */
  declare canAuto: (seat: number) => boolean;
  /** Hand an owned seat to a person or an Auto style; returns whether the seat is now played by it. */
  declare setController: (seat: number, controller: Controller) => boolean;
  /** Hand any seat to any controller (a coaching call, a hand back to its starting computer). */
  declare steer: (seat: number, controller: Controller) => boolean;
  /** Every owned seat still in the match is on Auto (the match can finish without its person). */
  declare allOnAuto: () => boolean;
  /** How many of an owned seat's turns it played, in how many Auto decided, and how they were watched (§3.8). */
  declare turnSplit: (seat?: number) => { turns: number; autoTurns: number; unwatchedTurns?: number; watchedSpeeds?: Record<string, number> };
  /** Whether decision number `index` was made by Auto. */
  declare decidedByAuto: (index: number) => boolean;
  /** The seat whose input the game is waiting on, or null when it can advance by itself. */
  declare waitingOn: () => number | null;
  /** The game waits on a seat a person is playing now (not one handed to Auto). */
  declare personToAct: () => boolean;
  declare humanToAct: () => boolean;
  declare legalFor: (seat: number) => EngineAction[];
  declare act: (action: EngineAction) => boolean;
  declare choose: (optionId: string) => boolean;
  /** Let every seat a person is not playing move until a person must act, the game ends, or a visible beat. */
  declare stepBots: (options?: number | StepOptions) => EngineEvent[];
  /** Play on at once until the match ends or a person must act; returns whether the match is over. */
  declare runToEnd: (limit?: number) => boolean;
  declare save: () => SavedSession;
  declare private replay: (saved: SavedSession, speedOk: (speed: number) => boolean) => boolean;

  /** The policy the caller handed in for computer seats without a spec, kept for a restart. */
  private readonly customPolicy: BotPolicy | undefined;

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
    const setup = normaliseSetup(requested);
    super(setup, {
      createGame: (normalised: SessionSetup) => {
        const game = secondPrintingGame(normalised) as unknown as EngineGame;
        if (requested.position) applyPosition(game, requested.position);
        return game;
      },
      computer: policy ?? (requested.difficulty ? difficultyPolicy(requested.difficulty) as BotPolicy : undefined),
      styles: AUTO_STYLES,
      plans: coachingPlanSpec,
      styleId: (id: string) => autoStyleById(id).id,
      autoAllowed: (normalised: SessionSetup) => autoAllowedFor(normalised),
      watchSpeed: () => readAutoSpeed(),
      // A hidden page shows nobody the bout: Auto's decisions there are unwatched, on the mat and in the pop-up alike.
      watching: () => typeof document === "undefined" || document.visibilityState !== "hidden",
    });
    this.customPolicy = policy;
  }

  /**
   * Rebuild a saved game by replaying its decisions; null if the save no longer replays. Reads format 1 (forever) and
   * format 2. A First Printing save is retired (app/play/retired-match.ts) and never rebuilds: callers tell it apart
   * from a broken one with `isRetiredSave`.
   */
  static restore(saved: SavedSession, policy?: BotPolicy): EngineSession | null {
    if (!(READABLE_FORMATS as readonly number[]).includes(saved?.format) || !saved.setup || isRetiredSave(saved)) return null;
    try {
      // A save records its pool; an older save without one was played with the full catalog.
      const setup = currentSetup(saved.setup);
      const session = new EngineSession({ ...setup, table: { cardPool: null, ...setup.table } }, policy);
      // The log is keyed by decision number, so replaying under it gives every decision its maker back.
      return session.replay(saved, (speed) => (AUTO_SPEEDS as readonly number[]).includes(speed)) ? session : null;
    } catch (error) { softFailure("session-restore", error);
      return null;
    }
  }

  /**
   * The same match from the first bell (Take over: "Start this bout over"): the same setup (seed, fighters, table,
   * position, encounters), no decisions, every owned seat back with its person.
   */
  restart(): EngineSession {
    return new EngineSession(this.setup, this.customPolicy);
  }

  /**
   * "Start over" mid-match: the same fighters and table, reshuffled. The new seed is derived from the old one and how
   * many times this bout was started over (seeded, never random), so starting over is never a way to replay a known deal.
   */
  startOver(restarts: number): EngineSession {
    return new EngineSession({ ...this.setup, seed: restartSeed(this.setup.seed, restarts) }, this.customPolicy);
  }
}

/** A requested setup made ready to play: its printing, revision, card pool, assists and career decided once. */
function normaliseSetup(requested: SessionSetup): SessionSetup {
  const setup = withDefaultPrinting(requested);
  if (isRetiredSetup(setup)) throw new Error(FIRST_PRINTING_REFUSED);
  // A setup without a revision is a new table; one stamped with an older revision plays the game it was set up for.
  const { tableRevision, ...revised } = currentSetup({ ...setup, tableRevision: setup.tableRevision ?? TABLE_REVISION });
  // An assist (the Care Package) never joins a shared or friend match, whatever table asked for it, nor one where a
  // seat it would deal a pack to is not the player's.
  const { definition } = clashData();
  const assisted = withAllowedAssists(withCardPool(revised, EngineSession.cardPoolSource), assistHouseRules(definition), openingPackSeats(definition));
  return { ...assisted, edition: editionOf(setup), tableRevision, career: setup.career ?? (setup.table && "cardPool" in setup.table ? Boolean(setup.table.cardPool) : EngineSession.careerSource()) };
}

/** The seed of a bout started over for the `restarts`th time: FNV-1a of the old seed and the count, never 0. */
export function restartSeed(seed: number, restarts: number): number {
  let hash = 0x811c9dc5;
  for (const char of `${seed}:start-over:${restarts}`) hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193) >>> 0;
  return (hash & 0x7fffffff) || 1;
}
