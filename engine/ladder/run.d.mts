// Types for engine/ladder/run.mjs (read by the app's TypeScript; the engine itself is plain JavaScript).
import type { ForgeFiveHand, ForgeSpec } from "../../app/forge/forge-five.ts";
import { type Boon, type Offer } from "./kit.mjs";
import type { OrderLogEntry, StandingOrders } from "./orders.mjs";
import type { Edition } from "../../app/play/editions.ts";
export type { Boon, Offer } from "./kit.mjs";
export { cardName } from "./kit.mjs";
/** A seat-only change: HP, Focus and an Equipment count (engine/run/twists.mjs). */
type SeatChange = {
    hp?: number;
    focus?: number;
    equipment?: number;
};
export type Twist = {
    you?: SeatChange;
    them?: SeatChange;
};
/** A run effect in Story v2's `{ kind, ... }` form (engine/run/effects.mjs); `cardId` once dealt. */
type RunEffect = {
    kind: string;
    amount?: number;
    from?: string;
    cardId?: string;
    flag?: string;
    you?: SeatChange;
    them?: SeatChange;
    chance?: number;
    win?: RunEffect[];
    lose?: RunEffect[];
};
type Floor = {
    id: string;
    name: string;
    intro?: string;
    stops: StopKind[];
    difficulty: string;
    opponentHp: number;
    bossHpBonus: number;
    band?: string;
    boss?: {
        title?: string;
    };
};
export type StopKind = "bout" | "elite" | "boss" | "boon" | "supply" | "vending" | "event" | "infirmary" | "rival" | "shop" | "fork" | "corridor";
/**
 * One stop on the walk (engine/run/ladder-path.mjs buildStops). `step` keys the stop's seeded draws: a floor stop keeps
 * its plan-2 number (the n-th floor stop), so the floors deal what they dealt before half floors existed.
 */
export type Stop = {
    kind: StopKind;
    floor: number;
    segment: "floor" | "half";
    index?: number;
    half?: number;
    part?: "head" | "fork" | "lane" | "tail";
    lane?: "a" | "b";
    deck?: string;
    slot?: number;
    twist?: string;
    payoffs?: string;
    layout?: string;
    trade?: string;
    step: number;
};
/** Stops fought as a bout (a grudge match too). */
export declare const isFight: (kind: StopKind | string | undefined) => kind is "rival" | "bout" | "boss" | "elite";
/** The resolver a stop kind uses (content/field-test.json stopKinds): fight, offers, route, choice or incident. */
export declare const resolverOf: (kind: StopKind | string | undefined) => string;
/** Whether a stop spends Petty Cash (the merchant). */
export declare const spendsCash: (kind: StopKind | string | undefined) => boolean;
/** A fight that is off the clock (stopKinds offTheClock): it never pays Merit and is never charged to the Timesheet. */
export declare const offTheClockStop: (kind: StopKind | string | undefined) => boolean;
/** The view a stop's auto-battle always plays in, when its stop kind names one ("reel"), else null. */
export declare const stopDefaultView: (kind: StopKind | string | undefined) => string | null;
/** `opponentHpAfter`: the opponent's HP when the bout ended; a Spare Uniform retry starts them there (absent on older runs). */
type BoutRecord = {
    stop: number;
    opponentId: string;
    won: boolean;
    hpAfter: number;
    auto: boolean;
    watched?: boolean;
    pace?: number;
    /** An auto bout Standing Orders played (auto-continue), not a one-tap auto-battle. */
    chain?: boolean;
    attempt?: number;
    opponentHpAfter?: number;
};
export type FieldRun = {
    version: 1;
    id: string;
    seed: number;
    fighterId: string;
    startedAt: string;
    stop: number;
    hp: number;
    maxHp: number;
    added: string[];
    removed: string[];
    focus: number;
    equipment: string[];
    bouts: BoutRecord[];
    picks: string[];
    /** Between-stop decisions committed by the player. Older saves start without directed credit. */
    directedStops?: number[];
    directedChoiceTimes?: Record<number, number>;
    /** Repeat awards earned at the moment a qualifying floor cleared with a full Timesheet. */
    directedRepeatAwards?: { id: string; floor: number; merit: number }[];
    /** The last repeat award missed, shown beside the checkpoint receipt. */
    directedRepeatMiss?: {
        atStop: number;
        endFloor: number;
        reason: "directed-floors" | "choices" | "time" | "receipts" | "bout-pay";
        decisionsMade: number;
        typesUsed: number;
        seconds: number;
    };
    status: "active" | "won" | "lost";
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
    notice?: {
        at: number;
        title: string;
        text: string;
        /** The die a corridor kept or a corridor gamble rolled (engine/ladder/corridor.mjs), shown beside the notice. */
        die?: number;
    };
    /**
     * The Forge Five this run brings to every bout's Market (app/forge/forge-five.ts), copied when the run starts, so editing
     * the binder mid-run changes nothing. Null or missing: none (the switch was off, nothing was starred, or an older run).
     */
    forge?: {
        specs: ForgeSpec[];
    } | null;
    /** Standing Orders copied onto the run when auto-continue first runs on it (engine/ladder/orders.mjs). */
    orders?: StandingOrders;
    /** Former Employees: the plain bouts a ghost takes this run, picked when it starts (engine/ladder/ghost-staffing.mjs). */
    staff?: import("./ghost-staffing.mjs").StaffEntry[];
    /** Every automatic step taken on orders, with its stop index: the Brief view and the Run Report read it. */
    orderLog?: OrderLogEntry[];
    /** Auto-continue is running on this run (it resumes on the next open); `unpaid`: Keep going unpaid once the Timesheet is full. */
    autoContinue?: {
        on: boolean;
        unpaid?: boolean;
    };
    /** The Pay Grade this run is climbed at (engine/ladder/pay-grades.mjs); absent or 0: no grade. */
    payGrade?: number;
    /** Petty Cash: won fights pay it, the merchant spends it; it never leaves the run. */
    cash?: number;
    /** Errand flags set this run (engine/run/events.mjs duePayoff reads them). */
    flags?: string[];
    /** Errands waiting on a payoff (kept for the Run Report; the flags are what deals the payoff). */
    pending?: string[];
    /** One-bout twists an incident left: `next` (the next bout) and `boss` (the next floor boss). */
    edges?: {
        next?: Twist;
        boss?: Twist;
    };
    /** The route taken on each half floor, by half index. */
    lanes?: Record<string, "a" | "b">;
    /** The fork layout dealt for each half floor, by id (engine/run/ladder-path.mjs dealLayouts). */
    layouts?: string[];
    /** The day's Building Notice, copied on at start (the existing `notice` stays the after-stop message). */
    buildingNotice?: {
        id: string;
        title: string;
        line: string;
    };
    /** Events this player had never met when the run began (copied from the career, so dealing never reads live state). */
    fresh?: string[];
    /** Runs this player had finished when the run began: held-back events open with them. */
    runsFinished?: number;
    /** Max HP at the start (Reputation reads the Max HP gained since). */
    startMaxHp?: number;
    /** A corridor event in progress (engine/ladder/corridor.mjs): the face kept and the gamble dealt, at stop `stop`. */
    corridor?: {
        stop: number;
        kept: number;
        gamble: string;
    };
    /** The corridor gambles met this run (never dealt twice while others are left). */
    gambles?: string[];
    /** A second beat in progress: the event and the option that led to it, at stop `stop`. */
    beat?: {
        stop: number;
        event: string;
        option: number;
    };
    /** The merchant's dealt offers at stop `stop`, and which are sold. */
    stall?: {
        stop: number;
        shop: number;
        offers: {
            label: string;
            price: number;
            effects: RunEffect[];
        }[];
        sold: number[];
    };
};
export declare const BOONS: Boon[];
export declare const FLOORS: Floor[];
/**
 * The skeleton every plan-3 run shares: the same length and the same floor stops. Lane stops are shown with the first
 * layout; a run's own lanes come from stopsFor(run).
 */
export declare const STOPS: Stop[];
/** This run's stops, its lanes filled from the layouts it was dealt. */
export declare const stopsFor: (run: Pick<FieldRun, "layouts" | "seed">) => Stop[];
/** The stop a run stands on, or null past the end. */
export declare const currentStop: (run: FieldRun) => Stop | null;
/** Today's Building Notice: the same for everyone on a local date. */
export declare function todaysNotice(date?: Date): {
    id: string;
    title: string;
    line: string;
};
/** What a run copies from the career at its start: events never met, and runs finished (held-back events). */
type CareerFacts = {
    fresh: string[];
    runsFinished: number;
};
/** The career facts a new run copies (unseen-first dealing and held-back pacing). */
export declare function careerFacts(best: Pick<FieldBest, "eventsSeen" | "runsFinished"> | null | undefined): CareerFacts;
/**
 * `bonusHp`: Max HP from Department references (referenceHp), granted at the start of the run. `forge`: the Forge Five
 * that join this run's Markets (app/forge/forge-five.ts), or null; the run keeps its own copy. `career`: careerFacts(best),
 * for unseen-first dealing (optional: without it every event deals at its plain weight).
 */
export declare function newRun(fighterId: string, seed: number, now?: string, bonusHp?: number, forge?: ForgeFiveHand | null, worldFlags?: string[], career?: CareerFacts | null): FieldRun;
/** The Forge Five every bout of this run brings: the copy taken when it started. */
export declare const runForgeFive: (run: FieldRun) => ForgeFiveHand;
/** Floors fully cleared: all of them for a passed run, otherwise every floor before the one the run stands on. */
export declare const floorsCleared: (run: FieldRun) => number;
/** The floor a run reached (1-based), for records. A half floor counts as the floor above it. */
export declare const floorReached: (run: FieldRun) => number;
/** Where the run stands on its walk: its stop's number among the stops this run visits, and how many it visits in all. */
export declare function walkPlace(run: Pick<FieldRun, "layouts" | "seed" | "stop" | "lanes">): {
    at: number;
    of: number;
};
/**
 * Where the run stands on the floor (or half floor) it is on, counting only the lane taken: its floor's number ("3",
 * or "2½" on a half floor) and its stop among that stretch's stops. The stage, the orders log and the ticker all say it
 * the same way (placeWords).
 */
export declare function floorPlace(run: Pick<FieldRun, "layouts" | "seed" | "stop" | "lanes">): {
    floor: string;
    at: number;
    of: number;
    half: boolean;
};
/** "Floor 3 · Stop 3 of 7" (or "Floor 2½ · Stop 2 of 7" on a half floor). */
export declare const placeWords: (run: Pick<FieldRun, "layouts" | "seed" | "stop" | "lanes">) => string;
/** The closing line of a finished run, stable for that run. */
export declare const endingFor: (run: FieldRun) => string;
/** A line for this stop: the floor's own lines for its kind when the data has them, else the shared list. */
export declare const flavorFor: (run: FieldRun) => string;
/** The floor boss's title (content/field-test.json floors[].boss.title). */
export declare const bossTitle: (floorIndex: number) => string | undefined;
/** Petty Cash on hand. */
export declare const pettyCash: (run: Pick<FieldRun, "cash">) => number;
/** The half floor a stop belongs to (the current stop by default), or null on a floor. */
export declare function halfFloorFor(run: FieldRun, stopIndex?: number): {
    id: string;
    name: string;
    number: string;
    intro: string;
} | null;
/** The opponent at this bout: a grudge match's rival, else the stop's own draw. */
export declare function opponentFor(run: FieldRun): string;
/** Starter cards still in the deck that a Shredder may remove. */
export declare const shreddable: (run: FieldRun) => string[];
/** The three choices at a find, the Supply Closet or a vending machine. The closet and the machine offer cards only; the machine charges HP. */
export declare function offersFor(run: FieldRun): Offer[];
/** Rerolls this run can still spend. */
export declare const rerollsLeft: (run: FieldRun) => number;
/** Spend a reroll: this stop deals three new offers. Unchanged when there is none left or nothing to reroll. */
export declare function rerollOffers(run: FieldRun): FieldRun;
/**
 * Give the run one more reroll from somewhere other than the free one (a rewarded ad, later). Never past
 * maxRerollsPerRun, counting the ones already spent.
 */
export declare function grantReroll(run: FieldRun): FieldRun;
/** Whether the run can pay for an offer (a vending machine never takes your last HP). */
export declare const canAfford: (run: FieldRun, offer: Offer) => boolean;
/** Take one of the offers at this stop. */
export declare function takeOffer(run: FieldRun, offer: Offer): FieldRun;
/**
 * Skip a stop's offers, leave the merchant, rest at an Infirmary (its first choice) or walk past an event stop whose
 * deck has nothing left. A bout, a fork and a dealt incident need their own call.
 */
export declare function passStop(run: FieldRun): FieldRun;
/** Dealt effects in words. */
export declare const effectWords: (effects: RunEffect[] | undefined) => string;
/** Every outcome of a dealt effect list, with its chance: one for plain effects, a win and a loss for a gamble. */
export declare function outcomesOf(run: FieldRun, effects: RunEffect[]): {
    chance: number;
    after: FieldRun;
}[];
/** What an elite drops when beaten: a Locker Key for a piece of Equipment, the same for the same run and stop. */
export declare const eliteReward: (run: FieldRun) => string;
/** The twist chip for a stop: an elite's twist or a floor boss's Case, or null. */
export declare function twistFor(run: FieldRun, stopIndex: number): {
    name: string;
    text: string;
    kind: "twist" | "case";
    noReward?: true;
} | null;
/** What the elite at a stop drops, as card names (empty: no Locker Key). */
export declare const eliteDrops: (run: FieldRun, stopIndex: number) => string[];
/** The grudge match at this stop: its variant's words, the rival and the stakes. Null elsewhere. */
export declare function rivalFor(run: FieldRun): {
    title: string;
    text: string;
    opponentId: string;
    stakes: string;
} | null;
/** The match event kind for a grudge match: off the clock (app/result/match-events.ts: no Merit, no Timesheet). */
export declare const GRUDGE_EVENT_KIND = "ladder-grudge";
/** Whether a bout's setup event is off the clock (pays no Merit and is never charged to the Timesheet). */
export declare const offTheClock: (event: {
    kind?: string;
} | undefined | null) => boolean;
/** The Quick Duel setup for this bout: the run's state as an engine position. */
export declare function boutSetup(run: FieldRun): {
    fighterId: string;
    opponentId: string;
    seed: number;
    difficulty: string;
    /** A step up was asked for (an elite, a grudge match, a Pay Grade) on a floor already at the top level. */
    topLevel?: true;
    position: {
        seats: (import("./kit.mjs").SeatPosition | {
            maxHp: number;
            hp: number;
            focus?: number;
            equipment?: string[];
        })[];
    };
    event: {
        kind: string;
        id: string;
        /** The run the bout belongs to: its receipt carries it. */
        runId: string;
    };
    /** Set only when floor staffing seated someone else at the stop (a former employee or a Temp Agency temp). */
    staffedBy?: {
        source: string;
        handle: string;
        floor: number;
    };
};
/**
 * File a bout's result once. A win heals a little, pays Petty Cash and any prize, and moves on; a loss spends a Spare
 * Uniform, or ends the run. A grudge match is off the clock: a loss limps on at lossHpShare of Max HP (no Spare
 * Uniform spent, the run goes on).
 */
export declare function recordBout(run: FieldRun, { stop, won, hpAfter, opponentId, auto, watched, chain, attempt: filedAttempt, opponentHpAfter }: {
    stop: number;
    won: boolean;
    hpAfter: number;
    opponentId: string;
    auto: boolean;
    watched?: boolean;
    pace?: number;
    chain?: boolean;
    attempt?: number;
    opponentHpAfter?: number;
}): FieldRun;
export type Incident = {
    id: string;
    title: string;
    text: string;
    deck: string;
    beat?: 2;
    choices: {
        label: string;
        summary: string;
        effects: RunEffect[];
        disabled?: true;
        then?: true;
    }[];
};
/**
 * How the errand at an errand stop went, read from the run record only: `paid` (its payoff was dealt), `waiting` (taken,
 * payoff not yet due), `open` (taken, and the run ended before it paid), `declined`, or null (no errand met there).
 * Errands are matched to errand stops in walk order, the order the run met them.
 */
export declare function errandOutcome(run: FieldRun, stopIndex: number): "paid" | "waiting" | "open" | "declined" | null;
/** The incident at this event stop (any deck), with its choices dealt: never one already met this run. A second beat in progress comes back as that beat. */
export declare function incidentFor(run: FieldRun): Incident | null;
/**
 * Make a choice at an incident: its effects apply (a gamble rolls from the run's seed). A choice with a second beat
 * stays on the stop (run.beat), and incidentFor then deals that beat; otherwise the run moves on.
 */
export declare function chooseIncident(run: FieldRun, index: number): FieldRun;
export type RouteCardData = {
    id: "a" | "b";
    name: string;
    stamp: "fight" | "quiet" | "risk";
    tags: string[];
    prize: string;
    stops: {
        kind: string;
        label: string;
        chip?: string;
        text?: string;
    }[];
};
/** The fork at this stop: its half floor, what it trades and both route cards. Null elsewhere. */
export declare function forkFor(run: FieldRun): {
    half: number;
    trade: string;
    lanes: RouteCardData[];
} | null;
/** Take a route at the fork: the walk then skips the other one. */
export declare function chooseLane(run: FieldRun, lane: "a" | "b"): FieldRun;
/** The merchant at this stop: who keeps it, the Petty Cash on hand and the offers (sold or affordable). Null elsewhere. */
export declare function shopFor(run: FieldRun): {
    name: string;
    keeper: string;
    text: string;
    cash: number;
    offers: {
        label: string;
        text: string;
        price: number;
        sold: boolean;
        affordable: boolean;
    }[];
} | null;
/** The run as if an offer at this merchant were bought (no checks): for valuing it. */
export declare function afterBuying(run: FieldRun, index: number): FieldRun | null;
/** Buy an offer: its price in Petty Cash, its effects filed. The run stays at the merchant. */
export declare function buyOffer(run: FieldRun, index: number): FieldRun;
/** Leave the merchant and move on. */
export declare function leaveShop(run: FieldRun): FieldRun;
/** The Infirmary's choices at this stop (Rest, Stretch, Tidy: content/field-test.json infirmary). Null elsewhere. */
export declare function infirmaryFor(run: FieldRun): {
    title: string;
    text: string;
    choices: {
        label: string;
        summary: string;
        effects: RunEffect[];
    }[];
} | null;
/** Make the Infirmary's choice and move on. */
export declare function chooseInfirmary(run: FieldRun, index: number): FieldRun;
export { chooseCorridor, corridorFor, gambleDie } from "./corridor.mjs";
/**
 * One fighter's Field Test record: runs finished, the furthest floor reached, runs passed, bouts won, and `handFloor`:
 * the furthest floor reached in a run they fought at least handShare of by hand, the floors auto-continue may climb.
 */
type FighterRuns = {
    runs: number;
    bestFloor: number;
    passed: number;
    wins: number;
    handFloor?: number;
};
/**
 * The career's Ladder record. `eventsSeen`: how many finished runs met each event (unseen-first dealing reads it);
 * `runsFinished`: runs finished on any fighter (held-back events open with it). Both optional: older records still read.
 */
export type FieldBest = {
    floors: number;
    wins: number;
    runsWon: number;
    byFighter: Record<string, FighterRuns>;
    eventsSeen?: Record<string, number>;
    runsFinished?: number;
};
/** The share of the run's bouts fought by hand (0 before the first bout). */
export declare const handShare: (run: Pick<FieldRun, "bouts">) => number;
/** The furthest floor this fighter has reached by hand: auto-continue climbs no higher (content/field-test.json autoContinue). */
export declare const handFloorOf: (best: FieldBest, fighterId: string) => number;
export declare const autoContinueFloor: (best: FieldBest, fighterId: string) => number;
/** The records after this save of `run`: a run counts as finished once, when it turns won or lost. Pure. */
export declare function nextBest(best: FieldBest, previous: FieldRun | null, run: FieldRun | null): FieldBest;
/** A run and the career record, as the save holds them. */
export type SavedLadder = { run: FieldRun | null; best: FieldBest };
/** The Ladder record as storage held it (already parsed), read back as a run and a career record. Pure. */
export declare function readSavedRecord(saved: unknown): SavedLadder;
/** A run as the save reads it back, for comparing two copies. */
export declare const savedForm: (run: FieldRun | null) => string;
/** Department references: fighters whose record reaches the references floor, and the Max HP they add to a new run. */
export declare function references(best: FieldBest): {
    fighters: string[];
    bonusHp: number;
    floor: number;
    cap: number;
    each: number;
};
