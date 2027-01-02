// Types for engine/ladder/orders.mjs (read by the app's TypeScript; the engine itself is plain JavaScript).
import { type FieldRun } from "./run.mjs";
type Option = {
    id: string;
    label: string;
};
type OrderRow = {
    id: string;
    label: string;
    default: string;
    options: Option[];
};
type StopRow = {
    id: string;
    label: string;
    default: boolean;
    /** A "Your call" stop: the kind of stop it holds the chain at, every time. */
    askAt?: string;
    /** A big moment of the run: on by default, so it hands back even on orders. */
    bigMoment?: boolean;
    /** The free offer stop whose offers this stop's hand-back card holds. */
    offersAt?: string;
};
type FindValue = {
    heal: number;
    maxHp: number;
    focus: number;
    shred: number;
    card: number;
    equipment: number;
    spare?: number;
    cash?: number;
    flag?: number;
    edgeFocus?: number;
    edgeOpponentHp?: number;
};
export declare const AUTO_CONTINUE: {
    handShare: number;
    hpLine: number;
    vendingAbove: number;
    rareWeight: number;
    findValue: FindValue;
    orders: OrderRow[];
    stops: StopRow[];
    /** The one switch that skips every optional stop. */
    decideAll: { id: string; label: string; text: string; default: boolean };
    fixedStops: string[];
    infirmary: string;
    incidentRule?: string;
    infirmaryRestBelow?: number;
};
/** Choices for each kind of stop, and which stops are on. Copied onto a run when auto-continue first runs on it. */
export type StandingOrders = {
    style: string;
    choices: Record<string, string>;
    stops: Record<string, boolean>;
    /** Let orders decide everything: no optional stop hands the run back. */
    decideAll?: boolean;
    /** The preset the handoffs came from (engine/ladder/order-presets.mjs): it carries the HP line the "hp-line" stop checks. */
    preset?: string;
};
/** Why auto-continue handed the run back. */
export type StopReason = "run-over" | "new-ground" | "timesheet-full" | "ask" | "hp-line" | "spare-used" | "before-boss" | "before-elite" | "rare-find" | "ask-boon" | "you" | "fork" | "before-rival";
/**
 * One automatic step: fight the bout, take an offer, pass, answer an incident, reroll, take a route at a fork, buy at
 * the merchant or leave it, make the Infirmary's choice, or stop.
 */
export type OrderStep = {
    kind: "fight";
} | {
    kind: "take";
    index: number;
} | {
    kind: "pass";
} | {
    kind: "incident";
    index: number;
} | {
    kind: "reroll";
} | {
    kind: "lane";
    lane: "a" | "b";
} | {
    kind: "buy";
    index: number;
} | {
    kind: "leave";
} | {
    kind: "infirmary";
    index: number;
} | {
    kind: "corridor";
    index: number;
} | {
    kind: "stop";
    reason: StopReason;
};
/**
 * One line of the orders log: the stop it happened at (`stop`, the walk index; `place`, its number among the stops the
 * run visits, as the stage counts them), what was done (with the choice's index) and a bout's Merit.
 */
export type OrderLogEntry = {
    stop: number;
    place?: number;
    where?: string;
    kind: OrderStep["kind"];
    text: string;
    index?: number;
    lane?: "a" | "b";
    won?: boolean;
    merit?: number | null;
    unpaid?: boolean;
};
/** The stop number a log line shows: the stage's "Stop N" (a line logged before `place` keeps its walk number). */
export declare const logStopNumber: (entry: OrderLogEntry) => number;
/**
 * Where a log line happened, as the stage says it: "Floor 3 · Stop 3 of 7" (`where`, engine/ladder/run.mjs placeWords). A
 * line logged before `where` keeps its old text ("Stop 23").
 */
export declare const logStopLabel: (entry: OrderLogEntry) => string;
/**
 * What a decision needs besides the run: the floors this fighter reached by hand, whether the Timesheet is full and the
 * player chose to keep going unpaid, and `ack`: the stop the player told auto-continue to carry on through (pressing
 * Auto-continue again after a stop), so a stop that asks before a bout does not ask twice.
 */
export type OrderContext = {
    handFloor: number;
    timesheetFull: boolean;
    unpaid: boolean;
    ack: number | null;
};
/** Every reason the orders data cannot be used (empty when it can). */
export declare function validateAutoContinue(data?: typeof AUTO_CONTINUE): string[];
/** The orders a player starts with: each row's default, and their Auto style. */
export declare function defaultOrders(style?: string): StandingOrders;
/** Orders read from storage or a run: unknown rows and options fall back to their defaults. */
export declare function readOrders(raw: unknown): StandingOrders;
/** What a card is worth to a style: its printed balance score, tilted by the style's Market weights on the Ladder. */
export declare function styleCardScore(catalogId: string, styleId: string): any;
/** The next automatic step on these orders. Pure: the same run, orders and context always give the same step. */
export declare function decide(run: FieldRun, orders: StandingOrders, context: OrderContext): OrderStep;
/** A bout's result as recordBout files it. */
export type BoutResult = {
    won: boolean;
    hpAfter: number;
    opponentId: string;
    opponentHpAfter?: number;
};
/**
 * Make a step on the run through the same calls a person's taps make. A fight needs its bout's result (filed as an auto
 * bout). A stop changes nothing.
 */
export declare function applyStep(run: FieldRun, step: OrderStep, bout?: BoutResult): FieldRun;
/** The kind of stop a "Your call" reason holds at (the boon for "ask-boon"), or null for any other reason. */
export declare function askStopKind(reason: StopReason | null): string | null;
export declare function offersHandedBackAt(reason: StopReason | null): string | null;
export declare function stopOn(orders: StandingOrders, id: string): boolean;
/** The stop card's heading and line, for each reason auto-continue handed the run back. */
export declare const STOP_WORDS: Record<StopReason, {
    title: string;
    text: string;
    why: string;
}>;
/** The one line a stop shows for why it stopped: "Stopped: an elite ahead", or the HP line in the preset's words. */
export declare function whyStopped(reason: StopReason, orders: StandingOrders | null | undefined): string;
/** Stops that hand the player one choice: once they make it by hand, auto-continue picks up again on its own. */
export declare const RESUMES_AFTER_ANSWER: ReadonlySet<StopReason>;
/**
 * What becomes of a stop card once the run has changed: "keep" while the run still stands on the stop it was handed back
 * at; once the player has moved it on by hand, "resume" for a stop that only asked them one choice, else "clear" (the
 * card spoke of a stop that has gone).
 */
export declare function afterHandBack(reason: StopReason, at: {
    id: string;
    stop: number;
}, run: Pick<FieldRun, "id" | "stop" | "status"> | null): "keep" | "resume" | "clear";
/** The orders log's line for a choice step (a fight's line is written by the page, which knows the bout). */
export declare function stepWords(before: FieldRun, step: OrderStep): string;
export {};
