// Types for engine/ladder/corridor.mjs: the corridor between a half floor and the floor above (content/ladder-dice.json).
import type { FieldRun } from "./run.mjs";

export type RunEffect = { kind: string; amount?: number; [key: string]: unknown };
export type CorridorChoice = { label: string; text: string; effects: RunEffect[]; disabled?: boolean; face?: number; outcome?: string; title?: string };
/** A corridor event's gamble in words: `cost` the cost line, `odds` the odds-and-payout line, `payout` the payout. */
export type CorridorGamble = { id: string; title: string; body: string; target: number; price: { hp?: number; cash?: number }; chance: number; cost: string; odds: string; payout: string };
export type Corridor =
  | { phase: "keep"; dice: number[]; choices: CorridorChoice[] }
  | { phase: "gamble"; kept: number; gamble: CorridorGamble; choices: CorridorChoice[] };

export declare const CORRIDOR: { dice: number; faces: number; outcomes: { id: string; faces: number[]; label: string; text: string; effects?: RunEffect[]; draws?: "gamble" }[] };
export declare const GAMBLE_RULES: { die: number; targetRange: [number, number]; maxCost: number; payoutKinds: string[]; costFirstCash: string };
export declare const GAMBLES: { id: string; title: string; target: number; cost: { hp?: number; cash?: number }; payout: RunEffect[] }[];
export declare function validateLadderDice(data?: unknown): string[];
export declare function corridorDice(run: FieldRun): number[];
export declare const outcomeOf: (face: number) => (typeof CORRIDOR)["outcomes"][number] | undefined;
export declare function corridorFor(run: FieldRun): Corridor | null;
export declare const gambleDie: (run: FieldRun) => number;
export declare function chooseCorridor(run: FieldRun, index: number): FieldRun;
export declare function corridorStepWords(run: FieldRun, index: number): string;
