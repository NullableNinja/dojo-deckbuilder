// Types for engine/index.mjs, the engine's one public entry for the app (docs/cleanup/clean-code-plan.md §3.3 P2).
//
// Maintained by hand next to engine/index.mjs: when you add a name there, add its declaration here. The first pass was
// seeded from TypeScript's reading of the engine's own JSDoc, then curated:
//   - parameters are `unknown` where the engine checks what it is given, so a caller can pass any value it holds;
//   - a long return shape is left `any` (marked `// shape: engine/<module>.mjs`) rather than copied, so it cannot drift
//     from the module; tighten it when that module's app folder switches to this entry (the Clean Code sweep lanes);
//   - Story's generic chapter-run names and Saga's V1 names carry a qualified alias (see engine/index.mjs).
// TypeScript resolves `engine/index.mjs` to engine/index.d.mts, which re-exports this file. Every other `*.mjs` import
// still falls back to `declare module "*.mjs"` (app/platform/engine-modules.d.ts) until its folder switches.

// ---------- The game ----------

// engine/game.mjs
/** The starter rule of an older table: the canonical starter cards and their canonical effects. */
export declare const CANONICAL_STARTERS: "canonical";
/**
 * Game data for Second Printing: the canonical rules, fighters and starter deck, plus every Second Printing card whose
 * whole program runs. `pack` is { cards, programs, statuses, learnedCombos? } from content/editions/second-printing/
 * (learnedCombos: how Combos are learned and paid for; without it nothing is drafted or discovered).
 */
export declare function createSecondPrintingData(base: unknown, pack: unknown, { starters: starterRule }?: {
    starters?: string;
}): any;
// engine/game-factory.mjs
/**
 * Build the Second Printing engine for a session mode (Quick Duel when the config names none): the Boss seat for
 * dojo-drama, the plain Second Printing game otherwise. `data` comes from createSecondPrintingData.
 */
export declare function createSecondPrintingModeGame(data: unknown, config?: {}): any;
// engine/game-clone.mjs
export declare function cloneGame(game: unknown, options?: { keepEventCount?: boolean }): any;
// engine/rng.mjs
/**
 * The engine's seeded random-number generator. It lives in its own module so a consumer that only
 * needs dice (the career economy's pack opening) does not pull the whole rules runtime in with it.
 */
export declare class Rng {
    constructor(seed?: number);
    seed: number;
    state: number;
    next(): number;
    pick(array: any): any;
    shuffle(array: any): any;
}
// engine/positions.mjs
/** Applies a position to a game that has just been dealt (before the first decision). */
export declare function applyPosition(game: unknown, position?: {}): any;
// engine/preview.mjs
/** What an Attack from `seat` would do to `targetId` if they play no Defense card. */
export declare function previewAttack(game: unknown, seat: unknown, cardInstanceId: unknown, options?: { targetId?: unknown; zone?: unknown }): any;
/** Each option of a pending Reaction or Defense window, resolved on its own copy of the table. */
export declare function previewDefense(game: unknown, seat: unknown): {
    hp: any;
    takeTheHit: any;
    options: any[];
    byOption: any;
    attackerId: any;
    cardId: any;
    zone: any;
    kind: string;
    seat: any;
    window: any;
};
// engine/why-not.mjs
/** The pending choices a seat answers with a card from hand. */
export declare const HAND_WINDOWS: readonly string[];
/**
 * Why each card in this seat's hand cannot be played now, by instance ID: a reason, or null for a playable card.
 * The legal actions are read once for the whole hand.
 */
export declare function whyNotPlayableHand(game: unknown, seatId: unknown): Map<any, any>;
// engine/durability.mjs
export declare function analyzeDurability(quality: unknown): {
    quality: any;
    wear: any;
    maxUses: number;
    meanUses: number;
    variance: number;
    quantiles: {
        [k: string]: any;
    };
    distribution: {
        use: number;
        conditionAfterWear: number;
        conditionalBreakProbability: number;
        reachesUseProbability: number;
        survivesUseProbability: number;
        breaksOnUseProbability: number;
        cumulativeBreakProbability: number;
    }[];
};
// engine/table-modes.mjs
export declare function secondPrintingEngineRuns(mode: unknown): boolean;
// engine/table-options.mjs
/**
 * House rules that are assists (a variant marked `assist`, e.g. the Care Package): they help one player, so a host
 * keeps them out of matches everyone plays alike (a shared daily or weekly match, a friend match). The engine plays
 * them like any other house rule.
 */
export declare function assistHouseRules(definition: unknown): any[];
// engine/world-flags.mjs
/**
 * Whether a piece of content gated on the world may show: no `requires`, or every `worldFlag` it names is set and no
 * `notWorldFlag` is. A list of flags (`worldFlag: ["a", "b"]`) needs all of them.
 */
export declare function worldAllows(requires: unknown, flags: unknown): boolean;
export declare function worldFlags(save: unknown): Set<any>;
/** The world part of a Saga save, from the save object or its stored JSON text; an unreadable save is an empty world. */
export declare function worldState(save: unknown): Readonly<{
    flags: readonly any[];
    variants: Readonly<{}>;
    pinned: readonly any[];
    bulletins: readonly any[];
}> | {
    flags: string[];
    pinned: string[];
    variants: any;
    bulletins: any;
};
export declare function worldVariant(save: unknown, location: unknown): any;

// ---------- Seats and bots ----------

// engine/seat-control.mjs
export declare const PERSON: Readonly<{
    kind: "person";
}>;
export declare function autoController(style: unknown): Readonly<{
    kind: "auto";
    style: string;
}>;
export declare function autoStyle(data: unknown, id: unknown): any;
/**
 * The controller of `seat` when decision number `at` is taken: the last log entry for the seat at or before it, else
 * the seat's starting controller (a person for an owned seat, the computer otherwise).
 */
export declare function controllerAt(log: unknown, seat: unknown, at: unknown, owned: unknown): Readonly<{
    kind: "person";
}> | Readonly<{
    kind: "computer";
}>;
/**
 * Policies for controllers, built once each so switching back and forth rebuilds nothing. `computer` is the match's
 * own computer policy; Auto styles play with the styles file's base judgement and peeking rule.
 */
export declare function controllerPolicies({ computer, styles }: {
    computer: any;
    styles: any;
}): (controller: unknown) => any;
export declare function isAuto(controller: unknown): boolean;
export declare function isPerson(controller: unknown): boolean;
export declare function sameController(left: unknown, right: unknown): boolean;
/**
 * Group one seat's decisions into its turns and say who decided in each (docs/auto-battle-plan.md §3.8). A seat's
 * turn is its own turn plus every window it answers before its next one; windows before its first turn join the first.
 * A choice the seat answers as its own turn opens, before its first action (an upkeep program), belongs to that turn:
 * the engine's turn counter (`turn`) has already moved on to it. `marks`: one `{ seat, own, turn, auto }` per decision,
 * in order. Returns `{ turns, autoTurns }`: turns with any decision, and those in which Auto made at least one; plus
 * `unwatchedTurns` when Auto finished any of them with nobody watching (a mark with `unwatched`: Skip to result, a
 * bout finished while its player was away). Their Merit is charged to the Timesheet (engine/economy/timesheet.mjs). Plus
 * `watchedSpeeds` when Auto turns were watched faster than 1x (a mark with `speed`): { [speed]: turns }, each turn at the
 * fastest speed any of its Auto decisions was watched at. They count less toward the level (packs.json earnRules.clearance).
 */
export declare function turnSplit(marks: unknown, seat: unknown): {
    watchedSpeeds?: {};
    unwatchedTurns?: number;
    turns: number;
    autoTurns: number;
};
export declare function validEntry(entry: unknown): boolean;
/** Every reason a styles file cannot be used (empty when it can). Habits are checked by coachedPolicy's validator. */
export declare function validateAutoStyles(data: unknown): string[];
// engine/bots/difficulty.mjs
/**
 * A difficulty policy following a game plan's habits. `peeksAtHand: false` plays the level blind to the opponent's
 * hidden hand (an Auto style sees only what its player sees).
 */
export declare function coachedPolicy(level: unknown, habits?: {}, options?: { peeksAtHand?: boolean; rollKey?: string }): Readonly<{
    level: any;
    chooseAction(game: unknown, legalActions: unknown): any;
    chooseChoice(game: unknown, pendingChoice?: unknown): any;
}>;
/** A policy for one difficulty level: `{ chooseAction(game, legalActions), chooseChoice(game, pendingChoice) }`. */
export declare function difficultyPolicy(level: unknown, options?: { rollKey?: string }): Readonly<{
    level: any;
    chooseAction(game: unknown, legalActions: unknown): any;
    chooseChoice(game: unknown, pendingChoice?: unknown): any;
}>;
// engine/bots/difficulty-levels.mjs
export declare const DIFFICULTIES: string[];
// engine/bots/bots.mjs
export declare function cardScore(card: unknown, strategy?: string): number;
// engine/bout/policy.mjs
type SeatPolicy = Readonly<{
    chooseAction(game: unknown, legalActions: unknown): any;
    chooseChoice(game: unknown, pendingChoice?: unknown): any;
}>;
/** The policy for a spec (`{ level, habits?, peeksAtHand? }` or a bare level), built once and cached. */
export declare function policyFor(spec: unknown): SeatPolicy;
/** One policy that asks `bySeat(seat)` for the policy of whichever seat is choosing. */
export declare function seatedPolicy(bySeat: (seat: number) => unknown): SeatPolicy;

// ---------- Cards and content ----------

// engine/custom-cards.mjs
/**
 * A spec as a Second Printing card and its program. The card is the printed-card record buildCustomCard makes, in the
 * Second Printing's shape (its family as designType, its trigger label). Throws when the spec is outside the menu or
 * its program would not run.
 */
export declare function buildCustomProgramCard(menu: unknown, spec: unknown): any; // shape: engine/custom-cards.mjs
/** The Focus cost the menu sets for a spec: its priced parts summed, rounded up to a whole number, at most maxCost. */
export declare function customCardCost(menu: unknown, spec: unknown): number;
/**
 * The Focus cost of a spec, part by part: the priced parts, then what rounding up adds and what the cap takes off, so
 * the parts add up to customCardCost (to the thousandth).
 * [{ label: "Attack Power 4", value: 4 }, { label: "Attack", value: 1 }, { label: "Weaken their next Attack ×1", value: 0.5 }, { label: "Rounded up", value: 0.5 }]
 */
export declare function customCardCostParts(menu: unknown, spec: unknown): {
    label: any;
    value: any;
}[];
/** Why a spec cannot be built, or [] when it can. */
export declare function customCardProblems(menu: unknown, spec: unknown): string[];
/** What one chosen effect adds to a spec's Focus cost, before rounding: its weight for the kind times its amount. */
export declare function customEffectCost(menu: unknown, kindName: unknown, entry: unknown): number;
export declare function marketRules(menu: unknown): any;
/**
 * The printed cards a spec is "priced like": printed Techniques of the same kind, nearest in Focus cost, then in power
 * (Attack Power or Guard), then sharing the most effects (by program operation); ties go by catalog ID, so the answer
 * is always the same. `data` is { forge (the menu), cards, programs (by catalog ID: a Map or a plain object) }: the
 * Second Printing's printed cards and their effect programs.
 */
export declare function nearestPrintedCards(data: unknown, spec: unknown, count?: number): any;
// engine/content/drop-ins.mjs
export declare function isDropInData(path: unknown): boolean;
/** The Forms a Kata set lists: its own, then any a dropped-in problem opens (`form: { title, blurb }`), else a plain
 * "Form N" for a problem numbered past the last Form. */
export declare function kataFormsWith(forms: unknown, problems: unknown, formSize: unknown): any[];
/**
 * The base list followed by every dropped-in entry that has an id the list does not hold yet. Entries without an id,
 * and repeats of an id already present, are left out (content:check reports both).
 */
export declare function mergeById(base: unknown, files: unknown, idField?: string): any;
/** A fighter's voice with every dropped-in line for that fighter added (content/additions/voice-lines). Lines whose id
 * the voice already has are skipped. */
export declare function withVoiceLines(voice: unknown, files: unknown): any;

// ---------- Economy ----------

// engine/economy/collection.mjs
/**
 * The career's schema. 3: the wallet ledger. A build from before it (schema 2) reads a ledger career as newer, so its
 * guard stops it from storing or syncing a copy without the ledger. A schema-2 career opens its ledger on the way in
 * (what it holds is the baseline), so nothing about reading older careers changes.
 */
export declare const CAREER_SCHEMA: 5;
/**
 * Bind the economy to one packs.json, one card catalog and the booster series. Everything is precomputed once, so the
 * returned functions are cheap enough to call on every render.
 *
 * `cards` is every card the economy can name: the collectible cards (keys "SP:" + catalog ID, content/editions/
 * second-printing/collectible.json) and the unlockable fighters and Boss Profiles (packs.json unlockables decks). No
 * other card is needed. Options:
 *   - `secondPrintingSeries` (content/editions/second-printing/series.json): the booster series, each with its own card
 *     list and the Clearance Level it opens at (`unlockLevel`), and optionally its own `boosterRules` (cardsPerPack,
 *     foil.chance) over packs.json's and a `look` (its bag's colours) for the app.
 *   - `migration` (content/editions/second-printing/migration.json): the retired Starter Kits' and First Printing
 *     boosters' plain catalog IDs, for careers saved before the switch (the one-collection migration, and what a retired
 *     booster a career completed still earns); `reprints` (…/reprints.json): the renamed cards' names, for the
 *     migration's summary.
 */
export declare function createEconomy(packs: unknown, cards: unknown, stamps?: unknown, options?: unknown): any; // shape: engine/economy/collection.mjs
/**
 * The card catalog createEconomy needs, from the shared fighters and the Second Printing: the fighters (cards in
 * packs.json's Character deck, kept from content/cards.json), the Boss Profiles (the printing's cards of subtype "Boss
 * Profile", filed under packs.json's Boss Profile deck) and the collectible cards. Any other card passed is ignored.
 */
export declare function economyCards(packs: unknown, { fighters, printed, collectible }: {
    fighters?: any[];
    printed?: any[];
    collectible?: any[];
}): any[];
// engine/economy/card-stamps.mjs
/** The next rung and how far along it is. */
export declare function nextStamp(entry: unknown, ladder: unknown): {
    rung: any;
    plays: any;
    wins: any;
};
export declare function stampOf(entry: unknown, ladder: unknown): any;
/** The rungs a card has reached (empty before its first play). */
export declare function stampsOf(entry: unknown, ladder: unknown): any;
export declare function usageKey(catalogId: unknown, edition: unknown): any;
// engine/economy/away.mjs
/**
 * Accrue time away up to `now`. `ptoHours` is the longest absence Paid Time Off can still use (engine/economy/paid-time-off.mjs
 * fillHours). Returns { record, hours, reports, ptoHours }: the record with its new clock and pending reports, the
 * whole hours away, the reports they earned (one per hoursPerReport, up to maxReports waiting) and the hours of Paid
 * Time Off to bank.
 */
export declare function accrueAway(record: unknown, rules: unknown, now: unknown, { ptoHours }?: {
    ptoHours?: number;
}): {
    record: {
        clock: any;
        spare: number;
        pending: number;
        version: number;
        drill: any;
        seq: number;
        sheet: any;
        slip: any;
    };
    hours: any;
    reports: number;
    ptoHours: number;
};
export declare function collectSlip(record: unknown): {
    slip: any;
    version: number;
    clock: any;
    spare: number;
    drill: any;
    pending: number;
    seq: number;
    sheet: any;
};
/** The sheet filed: it leaves the record and its slip waits to be read. */
export declare function fileSheet(record: unknown, slip: unknown): {
    version: number;
    clock: any;
    spare: number;
    drill: any;
    pending: number;
    seq: number;
    sheet: any;
    slip: any;
};
/**
 * The player is here now: time from here on is not time away. The clock never moves back (a clock set back is waited
 * out, see hoursAway), and the part-hour already away is kept.
 */
export declare function markPresent(record: unknown, now: unknown): {
    version: number;
    clock: any;
    spare: number;
    drill: any;
    pending: number;
    seq: number;
    sheet: any;
    slip: any;
};
/**
 * A record read from storage (a save is data, so every field is checked). `maxReports` caps the reports waiting and a
 * sheet's size, so an edited save cannot ask for thousands of bouts.
 */
export declare function readAway(raw: unknown, maxReports?: number): {
    version: number;
    clock: any;
    spare: number;
    drill: any;
    pending: number;
    seq: number;
    sheet: any;
    slip: any;
};
export declare function reportSeed(sheetId: unknown, n: unknown): number;
export declare function sheetReports(sheet: unknown, roster: unknown): {
    n: number;
    seed: number;
    fighterId: any;
    opponentId: any;
    style: any;
    edition: any;
}[];
/**
 * Start a sheet from the reports waiting: the fighter, their Auto style and the printing are fixed on it, so every
 * report replays the same however the player's settings change later. Null when nothing waits or a sheet is already
 * being played. Returns { record, sheet }.
 */
export declare function startSheet(record: unknown, options: unknown): any; // shape: engine/economy/away.mjs
/** Every reason an away rules block cannot be used (empty when it can). */
export declare function validateAwayRules(rules: unknown): string[];
// engine/economy/paid-time-off.mjs
export declare function readPaidTimeOff(raw: unknown): {
    bank: number;
};
// engine/economy/timesheet.mjs
/**
 * A ledger read from storage (a save is data, so every field is checked). A career saved before the Timesheet has
 * only the old per-table cap (`capped["auto-battle"]`): its Merit counts as today's Ladder auto-battle use, and
 * nothing is banked ("no carry").
 */
export declare function readTimesheet(raw: unknown, legacyCapped?: unknown): {
    day: any;
    used: number;
    carried: number;
    bySource: any;
};
// engine/economy/shop.mjs
/** Bind the shop to one shop.json and one economy (engine/economy/collection.mjs createEconomy). */
export declare function createShop(shop: unknown, economy: unknown): any; // shape: engine/economy/shop.mjs
// engine/economy/earn-rules.mjs
/** The idea's pay rule (content/packs.json earnRules.ideas), or null when it is missing or switched off. */
export declare function ideaRule(earnRules: unknown, id: string): any;
// engine/ladder/pay-grades.mjs
/** The highest Pay Grade there is. */
export declare const TOP_GRADE: number;
/** The Personnel seal that opens a fighter's Grade 1. */
export declare const UNLOCK_SEAL: string;

// ---------- Runs (shared by Story and the Ladder) ----------

// engine/run/effects.mjs
/**
 * The kit after a plain, dealt effect list (gambles already settled). Reads and writes only the kit's own fields:
 * hp, maxHp, focus, spares, rerolls, cash, added, equipment, removed, flags and edges ({ next, boss }).
 */
export declare function applyRunEffects(kit: unknown, effects: unknown): any;
export declare function cashCost(effects: unknown): number;
/**
 * Deals the cards an effect list names (seeded). `pools` holds catalog ids for the run's printing: `market` (cards a
 * run may add), `equipment` (Locker Key cards) and `starter` (starter cards still shreddable). A copy is of a card the
 * kit added this run; with none added yet, it prints a fresh Market card. A shred with nothing left to shred deals none.
 */
export declare function dealRunEffects(kit: unknown, effects: unknown, rng: unknown, pools: unknown): any;
/** What an effect list does, in words. `names` maps a dealt card id to its printed name (a function, Map or object). */
export declare function describeEffects(effects: unknown, names: unknown): any;
/** Two seat-only twists added together. */
export declare function mergeTwists(a: unknown, b: unknown): {
    you: {
        [k: string]: any;
    };
    them: {
        [k: string]: any;
    };
};
/**
 * Rolls a gamble: the list without its gamble(s), plus the outcome's effects, with every numeric kind summed (a cash
 * stake plus a cash prize, an HP cost plus an HP prize). Returns the plain effects and the words for what happened.
 */
export declare function settleGamble(effects: unknown, lucky: unknown, names: unknown): {
    effects: any[];
    outcome: any;
};
/**
 * The edge waiting for this bout and the kit without it: a floor boss takes `edges.boss` and `edges.next` together;
 * any other bout takes `edges.next`. Returns `{ twist, kit }` (twist `{}` when none was waiting).
 */
export declare function takeEdge(kit: unknown, { boss }?: {
    boss?: boolean;
}): {
    twist: {
        you: {
            [k: string]: any;
        };
        them: {
            [k: string]: any;
        };
    };
    kit: any;
};
// engine/run/events.mjs
/**
 * Deals one event for a stop, or null when the deck has nothing left that fits. Weight = rarity weight × unseenWeight
 * for an event in `fresh` (never met by this player). Held-back events wait for `runsFinished`; if every fitting event
 * is still held back, the deal falls back to them rather than leave the stop empty.
 */
export declare function dealEvent({ events, deck, band, place, flags, worldFlags, seen, fresh, runsFinished, rarityWeights, unseenWeight, pacing }: {
    events: any;
    deck: any;
    band: any;
    place: any;
    flags?: any[];
    worldFlags?: any[];
    seen?: any[];
    fresh?: any[];
    runsFinished?: number;
    rarityWeights?: Readonly<{
        C: 3;
        U: 2;
        R: 1;
    }>;
    unseenWeight?: number;
    pacing?: any;
}, rng: unknown): any;
/**
 * The payoff due at this stop (`at`: "door" or "next-landing"): an unseen payoff event whose required flag is held and
 * was set by an errand that pays off here. Null when none is due; the stop then deals from its own deck.
 */
export declare function duePayoff({ events, flags, seen, at }: {
    events: any;
    flags?: any[];
    seen?: any[];
    at: any;
}): any;
export declare function secondBeat(event: unknown, optionIndex: unknown): any;
// engine/run/ladder-path.mjs
/** The step `dealLayouts` keys half floor `half`'s generator on (app: stepRng(seed, LAYOUT_STEP + half)). */
export declare const LAYOUT_STEP: 9000;
/**
 * Every stop of a run in order: floor stops `{ kind, floor, index, segment: "floor" }` and half-floor stops
 * `{ kind, floor, segment: "half", half, part: "head" | "fork" | "lane" | "tail", lane?, deck?, slot, ... }` (plus the
 * shape's own fields, e.g. `payoffs` on a stop that deals a due errand payoff, `twist` on a rival). `layouts[half]` is the layout dealt for each half
 * floor (dealLayouts); without one, a half floor shows only its head, fork and tail.
 */
export declare function buildStops(config: unknown, layouts?: any[]): any[];
/**
 * One fork layout per half floor, deterministically. `seedOrRngFor` is the run's seed (each half floor then draws from
 * stepRng(seed, LAYOUT_STEP + half)) or a function `half => rng` (the app passes its own stepRng).
 */
export declare function dealLayouts(config: unknown, seedOrRngFor: unknown, { maxPerTrade }?: {
    maxPerTrade?: number;
}): any[];
/** The index after `index` on the walk, skipping the lane not taken (`lanes[half]` is "a" or "b"); stops.length at the end. */
export declare function nextStopIndex(stops: unknown, index: unknown, lanes?: {}): any;
// engine/run/seeds.mjs
/** Draws one item by weight (`weightOf`), or null from an empty list. */
export declare function pickByWeight(rng: unknown, items: unknown, weightOf: unknown): any;
// engine/run/twists.mjs
/**
 * The seats `[you, them]` after a seat-only twist. HP never drops below 1 and a seat's Max HP rises to fit added HP;
 * Focus never drops below 0. Equipment is dealt by `options.dealEquipment(seatIndex)` (the run's printing, seeded).
 */
export declare function applyTwist(seats: unknown, twist: unknown, options?: { dealEquipment?: unknown }): any[];
export declare function bandOf(config: unknown, floor: unknown): any;
/** The Case a floor boss carries from `bossCasesFrom` up (seeded, by band), or null below it. */
export declare function bossCaseFor(config: unknown, floor: unknown, rng: unknown): any;
/** The twist an elite carries on a floor, from the floor's `eliteTwists` pool (seeded), or null. */
export declare function eliteTwistFor(config: unknown, floor: unknown, rng: unknown): any;
/** A local date key for `noticeFor` ("YYYY-MM-DD" in the viewer's own time zone); the caller passes the date. */
export declare function localDateKey(date: unknown): string;
export declare function noticeFor(dateKey: unknown, notices: unknown): any;
/** Extra opponent HP from Reputation: from `reputation.fromFloor`, a share of the Max HP gained this run (rounded down). */
export declare function reputationHp(config: unknown, floor: unknown, maxHpGained: unknown): number;

// ---------- Story ----------

// engine/story/chapter-run.mjs
/**
 * The chapter's boss bout as it would be dealt if the peg reached the gate now (the run's HP, deck, level and lap): what
 * the boss odds on a level-up are measured against.
 */
export declare function bossPreview(env: unknown, state: unknown): {
    kind: any;
    chapterId: any;
    chapterWon: any;
    attempt: any;
    tile: any;
    protagonistId: any;
    opponentId: any;
    difficulty: any;
    opponentHp: number;
    opponentMaxHp: number;
    lap: any;
    level: any;
    seed: number;
    scene: any;
    onWin: any;
    onLoss: any;
    barks: any;
    pinned: boolean;
    quickFile: {
        minOdds: any;
    };
    storyLoan: boolean;
    prizes: {
        xp: any;
        quickXp: number;
        receipts: any;
        deskItems: number;
        rarePerk: boolean;
        cards: number;
    };
    seats: ({
        hp: any;
        maxHp: any;
        focus: number;
    } | {
        hp: number;
        maxHp: number;
    })[];
    bossFight: {
        bossProfileId: any;
        stage: any;
        encounter: any;
        corner: any;
    };
    decks: any[][];
};
/**
 * A new chapter run. `carry` is what the arc and the saga bring in: arc flags, the arc's drawn events, world flags,
 * chapters won and arcs complete (for conditions), the Keepsake Desk Item and the kept card (dropped when the catalog no
 * longer deals it: a card kept in an older save), and `retry`: what a lost
 * try of this chapter left for the next one (an XP head start and extra Spare Uniforms, consolation.mjs). `introScene` is
 * a scene of this chapter that plays before the first roll: the perspective switch when an arc hands over to the next
 * lead (saga.mjs arcHandoff).
 */
export declare function createChapterRun(env: unknown, options: unknown): any; // shape: engine/story/chapter-run.mjs
/** The printed receipt for a chapter run (framework §6.4), win or loss. */
export declare function runReceipt(env: unknown, state: unknown): {
    caseNumber: string;
    chapterId: any;
    protagonistId: any;
    status: any;
    rolls: any;
    laps: any;
    spacesVisited: number;
    route: string[];
    bouts: any;
    level: any;
    levelUps: any;
    perks: any[];
    events: any[];
    choices: any;
    deskItems: any[];
    cardsAdded: any[];
    cardsRemoved: any[];
    objective: any;
    headStart: any;
    consolation: any;
};
/** Everything the app shows, computed by the rules: the run strip, the board's spaces as they stand, the decision waiting. */
export declare function describeChapterRun(env: unknown, state: unknown): any; // shape: engine/story/chapter-run.mjs
/**
 * What the player may do now. Bout results and scene picks are templates (the app fills `won`/`hpAfter` and the
 * picks); every other action is listed exactly. An empty list means the chapter is over.
 */
export declare function chapterLegalActions(env: unknown, state: unknown): any;
/** Replays a run from its start and its action log; the result is the same state every time. */
export declare function replayChapterRun(env: unknown, start: unknown, actions: unknown): any;
/** Plays one action. Throws on an action that is not legal now; the state passed in is never changed. */
export declare function stepChapterRun(env: unknown, state: unknown, action: unknown): {
    state: any;
    log: any[];
};
// engine/story/saga.mjs
/**
 * A package that replaced or renamed chapters (§2.9, SM2-244): the Saga's arc and chapter keys, its run and the arc run
 * parked behind a Night Shift are moved to the new ids in the package's `renamed` map ({ oldId: newId }). Grants are
 * keyed by canon, so nothing pays twice.
 */
export declare function applyRenames(pkg: unknown, saga: unknown): any;
export declare function arcGrantKey(pkg: unknown, arcId: unknown): string;
/**
 * Where a complete arc hands the player next: the first `next` entry whose `when` holds and whose arc is open, with the
 * chapter it starts on (the entry's `chapterId`, or the arc's first playable chapter), the tease, and the perspective
 * switch (`scene`, played before that chapter's first roll, and the `stamp` it is filed under). Null when none is open.
 */
export declare function arcHandoff(pkg: unknown, saga: unknown, arcId: unknown): {
    arcId: any;
    chapterId: any;
    protagonistId: any;
    title: any;
    tease: any;
    scene: any;
    stamp: any;
};
/**
 * Marks won every chapter whose Living Dojo node is in `wonNodes` (a chapter won on the retired Classic boards, or in
 * the Campaigns before them), keeping everything else the chapter holds. Idempotent: run on every load, it returns the
 * same save when there is nothing new. No Gold Stars retroactively (owner question Q3).
 */
export declare function carryChapterWins(pkg: unknown, saga: unknown, wonNodes: unknown): any;
/**
 * What a chapter run brings in from the Saga: arc flags, the arc's drawn events, the Keepsake and kept card, wins, and
 * (given the chapter) what a lost try of it left for this one.
 */
export declare function carryFor(pkg: unknown, saga: unknown, arcId: unknown, worldFlags?: string[], chapterId?: unknown): {
    arcFlags: any;
    arcDrawn: any;
    keepsake: any;
    card: any;
    worldFlags: string[];
    chaptersWon: string[];
    arcsComplete: string[];
    seenScenes?: any;
    retry: any;
};
export declare function chapterStamp(saga: unknown, chapterId: unknown): any;
/** The player's pick from the last won chapter's offer: the Keepsake and the card the arc's next chapter starts with. */
export declare function chooseKeepsake(saga: unknown, arcId: unknown, { keepsake, card }: {
    keepsake?: any;
    card?: any;
}): any;
export declare function emptyArchive(): {
    corkboard: any[];
    recordAdded: any[];
    rulingsFiled: any[];
    witnessesHelped: any[];
    gratitude: any[];
    pagesFiled: any[];
    actsFiled: any[];
    nightBook: {
        flags: any[];
        seenScenes: any[];
        outtakes: any[];
        tally: {};
    };
    finale: {
        presented: {};
        bossWon: boolean;
        codaSeen: boolean;
    };
};
export declare function emptySaga(pkg?: unknown): any; // shape: engine/story/saga.mjs
/** Union-merges the permanent collections from the v1 save into the archive (run on every load; never loses a find). */
export declare function mergeArchive(archive: unknown, v1: unknown): {
    corkboard: (string | number)[];
    recordAdded: (string | number)[];
    rulingsFiled: (string | number)[];
    witnessesHelped: (string | number)[];
    gratitude: (string | number)[];
    pagesFiled: (string | number)[];
    actsFiled: (string | number)[];
    nightBook: {
        flags: (string | number)[];
        seenScenes: (string | number)[];
        outtakes: (string | number)[];
        tally: any;
    };
    finale: {
        kit?: any;
        presented: any;
        bossWon: boolean;
        codaSeen: boolean;
    };
};
/**
 * "Next on the docket" (framework §6.5, SM2-160): what the Saga would have the player do next, the same line wherever it
 * is shown (Home, the receipt). The run in progress (with its snapshot, so nothing is replayed); else the first open
 * chapter not yet won, in the Saga's order; else, with every live chapter won, `caught-up`, with the first act still
 * coming soon (`comingSoon`, or null).
 */
export declare function nextOnDocket(pkg: unknown, saga: unknown): {
    kind: string;
    arcId: any;
    chapterId: any;
    snapshot: any;
    comingSoon?: string | null;
};
/** Reads a Saga save, field by field; anything unreadable becomes empty. A different version gives an empty save. */
export declare function parseSaga(raw: unknown): any; // shape: engine/story/saga.mjs
/**
 * The complete arc whose hand-off leads to this chapter and has not been taken yet (not filed), or null.
 * Starting the chapter any other way (the Saga spine after leaving or reloading the arc complete screen) still takes
 * the hand-off, so the perspective switch plays once and the stamp is filed whichever door the player used.
 */
export declare function pendingHandoff(pkg: unknown, saga: unknown, arcId: unknown, chapterId: unknown): string;
/**
 * A run the package no longer fits (its chapter is gone, or its action log no longer replays after a package change,
 * SM2-252) is closed with a "Case reassigned" receipt. Grants already made are kept; the chapter can be started again.
 */
export declare function reassignRun(saga: unknown): any;
/**
 * Files a finished chapter run into the Saga. Returns the new save and the grants to hand to the career pipeline: the
 * chapter's first-clear rewards and, when the arc is now complete, the arc's; on a loss, a full set of shards. Each
 * grant key pays once, ever. `consolation` is the lost run's (state.consolation or the receipt's).
 */
export declare function recordChapterResult(pkg: unknown, saga: unknown, { arcId, chapterId, won, receipt, carry, consolation }: {
    arcId: any;
    chapterId: any;
    won: any;
    receipt?: any;
    carry?: {};
    consolation?: any;
}): {
    saga: any;
    grants: any[];
    worldChanges: {
        id: any;
        chapterId: any;
        headline: any;
        body: any;
        effects: any;
    }[];
};
/**
 * The Saga's arcs in order, as the spine and the arc screen show them: whether each is open (its `opensAfter` holds) and
 * complete, and its chapters: won, playable (written, with a board) and open (playable, and the chapter before it won).
 */
export declare function sagaSpine(pkg: unknown, saga: unknown, options?: { staged?: boolean }): any;
/**
 * Takes the hand-off a complete arc offers (S14, SM2-097, SM2-218): files it once on the Saga (with its stamp, if any) and returns the run
 * to start (the next lead's arc and chapter) with the perspective-switch scene as the run's intro. Null when the arc
 * hands off to nothing yet.
 */
export declare function takeHandoff(pkg: unknown, saga: unknown, arcId: unknown): {
    saga: any;
    handoff: {
        arcId: any;
        chapterId: any;
        protagonistId: any;
        title: any;
        tease: any;
        scene: any;
        stamp: any;
    };
    introScene: any;
};
export declare const SAGA_ARCHIVE_KEY: "paper-fu:paper-fu-story-archive-v1";
export declare const SAGA_KEY: "paper-fu:paper-fu-story-saga-v1";
/** A copy of the v1 record, taken once before it is first carried in (the record itself is kept, and still read). */
export declare const SAGA_V1_BACKUP_KEY: "paper-fu:paper-fu-story-mode-v1-backup";
export declare const SAGA_V1_KEY: "paper-fu:paper-fu-story-mode-v1";
/**
 * Carries a v1 save into the Saga (run once, on the first v2 load). `wonNodes` are the Living Dojo nodes won (v1's
 * chapter record); `campaigns` lists v1's campaigns as data ({ id, act, nodes }, from story-mode.json). Chapters won with the
 * same Living Dojo node are marked won (no Gold Stars retroactively: owner question Q3); acts and pages beyond the package
 * go on the Archive shelf; a run in progress is closed with a "Case closed early" receipt and its Desk Items become the
 * next chapter's Keepsake offer.
 */
export declare function migrateSagaV1(pkg: unknown, v1: unknown, options?: unknown): any; // shape: engine/story/saga.mjs
// engine/story/conditions.mjs
/** Whether a condition holds. A missing or empty condition always holds; every key present must hold. */
export declare function conditionMet(condition: unknown, facts: unknown): boolean;
// engine/story/dice.mjs
export declare function companionsOf(env: unknown, state: unknown): any;
// engine/story/event-sets.mjs
/** The ids of the sets on at a date: switched on (`enabled`, default true) and inside their window. `switches` overrides. */
export declare function activeEventSets(pkg: unknown, options?: { date?: unknown; switches?: Record<string, boolean> }): any[];
// engine/story/events.mjs
/**
 * A gamble's odds as the wheel draws them (SM2-073): each outcome's share of the total weight, so the wheel's segments
 * are exactly the odds the engine draws with (pickWeighted on the gamble stream).
 */
export declare function gambleShares(gamble?: any[]): {
    label: any;
    share: number;
}[];
// engine/story/ledger.mjs
/**
 * The Ledger. `acts` is the Saga's acts in order (`{ id, title }`, from the story data: the package's own acts come
 * first if the list is empty) and `finale` an optional `{ title }`. Each act lists the package's arcs filed under it
 * (`arc.act`) and, for an act with no arcs yet, its Archive shelf entry from v1. Totals count Gold Stars paid and to be
 * paid, and chapters won of playable.
 */
export declare function arcLedger(pkg: unknown, saga: unknown, { acts, finale }?: {
    acts?: any[];
    finale?: any;
}): {
    acts: {
        id: any;
        title: any;
        written: boolean;
        arcs: any;
        archive: any;
    }[];
    finale: {
        title: any;
        written: boolean;
    };
    totals: {
        starsPaid: any;
        starsPossible: any;
        chaptersWon: number;
        chaptersPlayable: number;
        arcsComplete: number;
        arcs: number;
    };
};
// engine/story/night-shift.mjs
/**
 * Files a finished night: the first result for a day is kept (a replay of the same night changes nothing), the count
 * goes up once per day. The entry is small on purpose (the archive never expires).
 */
export declare function fileNight(saga: unknown, { day, chapterId, won, rolls, level }: {
    day: any;
    chapterId: any;
    won: any;
    rolls: any;
    level: any;
}): any;
/** The night's chapter and seed for a day: the same for every player, drawn from the day alone. */
export declare function nightShiftFor(pkg: unknown, day: unknown): any;
/** The Night Shift record: nights worked (never reset) and the archive, one entry per day, oldest first. */
export declare function nightsOf(saga: unknown): {
    worked: any;
    archive: any;
};
// engine/story/odds.mjs
/**
 * Plays a setup from each seed and tallies it: the share won, and the HP the protagonist loses on average in the bouts
 * won (what a win costs). `play` receives the setup with the seed replaced.
 */
export declare function boutOdds(setup: unknown, play: unknown, seeds?: readonly number[]): {
    win: number;
    hpLost: any;
    runs: number;
};
/** "boss 48% → 55%": how a choice moves the boss odds (null until both are known). */
export declare function oddsChange(before: unknown, after: unknown): string;
/** The parts of a bout setup that change its odds (not its seed, scene or prizes): the cache key. */
export declare function oddsKey(setup: unknown): string;
// engine/story/package.mjs
/** The indexed, frozen package a chapter run reads. Throws on a duplicate arc, chapter or event id. */
export declare function indexPackage(raw: unknown): any;
export declare function resolveSpeaker(pkg: unknown, speaker: unknown): any;
// engine/story/run-state.mjs
/** The facts a condition reads (conditions.mjs), from a run and the package it plays. */
export declare function runFacts(env: unknown, state: unknown): {
    flags: Set<any>;
    worldFlags: Set<any>;
    protagonistTags: Set<any>;
    arcsComplete: Set<any>;
    chaptersWon: Set<any>;
    lapsDone: any;
    storyStopsSeen: any;
    storyStopsTotal: any;
    level: any;
    hp: any;
    maxHp: any;
    receipts: any;
    objectiveDone: any;
};
// engine/story/scenes.mjs
/** The scenes a stop can play: the resolved scene and every scene its choices `goto`, in order, each once. */
export declare function sceneTree(env: unknown, state: unknown, sceneId: unknown): any[];
// engine/story/sim.mjs
/** What Auto-continue decides besides rolling and steering: a gameplay choice, a crossroads, the pair to throw. */
export declare function autoChoreStep(env: unknown, state: unknown, options?: { events?: boolean; decides?: readonly string[] }): {
    action: any;
    chore: { kind: "choice"; source: string | null; option: number } | { kind: "branch"; to: string } | { kind: "pair"; pair: number[] };
} | null;
/** An event Auto may answer on the opt-in: every option carries only known-harmless effects and no gamble (follow-ups included). */
export declare function routineEvent(env: unknown, pending: unknown): boolean;
/** The option the published policy would pick in the choice waiting now, or null. */
export declare function recommendedOption(env: unknown, state: unknown): number | null;
/**
 * What Auto-roll may do now (framework §7, SM2-147, SM2-148), or null where the rules keep the decision for the player:
 * story scenes, event options, level-ups, shops, rewards, Keepsakes, crossroads, bouts, the pre-roll pick when the tray
 * holds build dice, pocketing, nudges and rerolls are never auto-played. It rolls when the tray has one pair to throw;
 * it keeps a die when the throw leaves one move, or, with `steer`, by the published policy (keepScore: the objective,
 * then a story stop, a rest when HP is low, an event, treasure, a fight). Returns the action and, for a steered keep,
 * the steps and the kind of space it lands on, so the board can say "Auto-steer kept 4 (Rest stop)".
 */
export declare function autoPlayStep(env: unknown, state: unknown, { steer }?: {
    steer?: boolean;
}): {
    action: any;
    steered: {
        steps: any;
        kind: any;
    };
};
/** The simulator's stand-in bout: a seeded win chance from HP, level and the opponent's HP. */
export declare function simBout(env: unknown, state: unknown): {
    opponentHpAfter?: number;
    type: string;
    won: boolean;
    hpAfter: number;
    how: string;
};
// engine/story/spaces.mjs
/**
 * What a space does, without touching the run: its kind, what landing on it does now (an effect list, a choice with
 * its options, a bout, an event, a story scene), what passing it does, an exact-landing bonus, its own extras and
 * whether it is a goal space. The board's info sheet prints this (SM2-046, SM2-124); the rules stay here.
 */
export declare function spaceInfo(env: unknown, state: unknown, id: unknown): {
    id: any;
    kind: any;
    label: any;
    wing: any;
    land: any;
    extra: any;
    pass: any[];
    passDeals: boolean;
    exact: any;
    objective: boolean;
    visited: any;
    passed: any;
    here: boolean;
    lap: boolean;
};
