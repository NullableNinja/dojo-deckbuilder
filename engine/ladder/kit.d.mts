// Types for engine/ladder/kit.mjs (read by the app's TypeScript; the engine itself is plain JavaScript).
import { type SeededRng } from "../run/seeds.mjs";
export { keyedRng, seedFromText, stepRng } from "../run/seeds.mjs";
/** What a run carries. `rerolled` counts rerolls spent per offer key (a Ladder stop, a Story Mode space). */
export type RunKit = {
    hp: number;
    maxHp: number;
    added: string[];
    removed: string[];
    focus: number;
    equipment: string[];
    spares?: number;
    rerolls?: number;
    rerolled?: Record<string, number>;
    picks: string[];
};
export type Boon = {
    id: string;
    name: string;
    text: string;
    weight: number;
    max?: number;
};
export type Offer = {
    boon: string;
    catalogId?: string;
    label: string;
    text: string;
    cost?: number;
};
export type Card = {
    catalogId: string;
    name: string;
    cardType: string;
    subtype: string;
    deck?: string;
    fpCost?: number | string | null;
    rulesText?: string;
};
/** The cards a run may add (finds, the Supply Closet, vending, loaners). */
export declare const RUN_MARKET: Card[];
/** The Equipment a Locker Key may hand out. */
export declare const RUN_EQUIPMENT: Card[];
export declare const cardName: (catalogId: string) => string;
/** A run card by catalog ID, as the Second Printing prints it (undefined for a card it does not deal). */
export declare const runCard: (catalogId: string) => Card | undefined;
/** The Character cards (every fighter). */
export declare const FIGHTERS: string[];
/**
 * A kit as the Second Printing deals it: a card kept by catalog ID is the Second Printing card of that ID, and an ID it
 * would not deal there (not in its Market, or a Locker Key that is not its Equipment) is dropped. A run started on the
 * First Printing continues this way (the same rule as the one-collection migration). Unchanged when nothing drops.
 */
export declare function secondPrintingKit<K extends Pick<RunKit, "added" | "equipment">>(kit: K): K;
/** Starter cards still in the deck that a Shredder may remove. */
export declare function shreddable(kit: Pick<RunKit, "removed">): string[];
/** Draws `count` distinct items, each by weight, from what is left after the earlier draws. */
export declare function pickWeighted<T extends {
    weight: number;
}>(rng: SeededRng, items: T[], count: number): T[];
/**
 * Lucky finds: `count` boons by weight (the ones in `avoid` left out while enough others remain, so a reroll does not
 * deal the same fixed find again), each dealt as an offer.
 */
export declare function dealFinds(kit: Pick<RunKit, "picks" | "removed" | "hp" | "maxHp">, rng: SeededRng, boons: Boon[], count: number, avoid?: Set<string>): Offer[];
/** `count` different cards to add (the Supply Closet); with `vendingCost`, a vending machine's cards at that HP each. */
export declare function dealCardOffers(rng: SeededRng, count: number, { vendingCost }?: {
    vendingCost?: number;
}): Offer[];
/** Up to `count` different starter cards to shred (never more than the deck still holds). */
export declare const dealShredOffers: (kit: Pick<RunKit, "removed">, rng: SeededRng, count: number) => Offer[];
/** The generator for the offers at `key` (a Ladder stop number, a Story Mode space key) after `times` rerolls. */
export declare const offerRng: (seed: number, key: string | number, times: number, salt?: number) => SeededRng;
/** Whether the kit can pay for an offer (a vending machine never takes your last HP). */
export declare const canAfford: (kit: Pick<RunKit, "hp">, offer: Offer) => boolean;
/** The kit after taking an offer (its HP cost paid first). The caller checks canAfford. */
export declare function takeOfferInto<K extends RunKit>(kit: K, offer: Offer): K;
/** Rerolls the kit can still spend (`fallback` for kits saved before rerolls existed). */
export declare const rerollsLeft: (kit: Pick<RunKit, "rerolls">, fallback?: number) => number;
/** Times the offers at `key` were rerolled. */
export declare const rerollsAt: (kit: Pick<RunKit, "rerolled">, key: string | number) => number;
/** Spend one reroll on the offers at `key`. Unchanged when none is left. */
export declare function spendReroll<K extends RunKit>(kit: K, key: string | number, fallback?: number): K;
/** One more reroll, never past `max` counting the ones already spent. */
export declare function grantReroll<K extends RunKit>(kit: K, max: number, fallback?: number): K;
export type Effects = {
    hp?: number;
    maxHp?: number;
    focus?: number;
    spare?: number;
    card?: "market";
    equipment?: "random";
    shred?: "starter";
    copy?: "added";
    gamble?: {
        chance: number;
        win: Effects;
        lose: Effects;
    };
};
/** An effect with its cards dealt: what a choice will do, exactly. */
export type Dealt = Omit<Effects, "card" | "equipment" | "shred" | "copy" | "gamble"> & {
    card?: string;
    equipment?: string;
    shred?: string;
    gamble?: {
        chance: number;
        win: Dealt;
        lose: Dealt;
    };
};
/** What dealt effects do, in words. */
export declare function describeEffects(effects: Dealt): string;
/** The kit after dealt effects (a gamble already rolled). An incident can hurt but never knocks you out. */
export declare function applyEffects<K extends RunKit>(kit: K, effects: Dealt): K;
/**
 * A gamble's roll: its dealt effects merged with the outcome's, every numeric key summed (an HP stake and an HP prize,
 * a Max HP cost and a Max HP prize), and the words for what happened.
 */
export declare function settleGamble(effects: Dealt, lucky: boolean): {
    effects: Dealt;
    outcome: string;
};
/**
 * File a bout's result into the kit. A win keeps the HP you ended on (at least 1) and patches up a share of what the
 * bout cost; a loss spends a Spare Uniform (back in at half HP, against an opponent who keeps the damage:
 * app/career/spare-uniform.ts) or knocks the run out.
 */
export declare function afterBout<K extends RunKit>(kit: K, { won, hpAfter }: {
    won: boolean;
    hpAfter: number;
}, rules: {
    winHealShareOfLost: number;
}): {
    kit: K;
    outcome: "won" | "spare" | "out";
};
export type SeatPosition = {
    maxHp: number;
    hp: number;
    focus: number;
    equipment: string[];
    deck: string[];
    remove: string[];
    redeal: true;
};
/** The kit as an engine position for seat 0, plus one bout's extras (a Witness's Focus, a loaner card). */
export declare function seatPosition(kit: Pick<RunKit, "hp" | "maxHp" | "focus" | "equipment" | "added" | "removed">, extra?: {
    focus?: number;
    deck?: string[];
    equipment?: string[];
}): SeatPosition;
/** One difficulty above `difficulty`, capped at the top. */
export declare const stepUp: (difficulty: string, steps?: number) => string;
