import type { FieldRun } from "./run.mjs";

export type DirectedAward = { id: string; kind: "floor"; floor: number; merit: number } | { id: string; kind: "pass"; merit: number };
export type DirectedRepeatProgress = {
  firstFloor: number;
  lastFloor: number;
  merit: number;
  choices: number;
  types: number;
  firstClearsReady: boolean;
  minimumSeconds: number;
  maximumGap: number;
  decisionsMade: number;
  typesUsed: number;
  seconds: number;
};

export function fileDirectedChoice(before: FieldRun, after: FieldRun, at?: number): FieldRun;
export function directedFloors(run: FieldRun): number[];
export function directedFirstAwards(run: FieldRun, claimedGrants?: string[]): DirectedAward[];

export function currentDirectedFloor(run: FieldRun, claimedGrants?: string[]): {
  floor: number;
  choices: number;
  requiredChoices: number;
  wonBout: boolean;
  claimed: boolean;
  merit: number;
  passMerit: number;
  passClaimed: boolean;
  qualified: number;
  totalFloors: number;
  repeat?: DirectedRepeatProgress;
} | null;

export type DirectedRepeatAward = { id: string; floor: number; merit: number };

export function prepareDirectedRepeat(before: FieldRun | null, after: FieldRun, context: {
  timesheet: { full: boolean; day: string | null } | null;
  claimedGrants?: string[];
  receipts: { matchId: string; merit: number; tickets: number; stubs: number }[];
  now: number;
  ticketMerit: number;
}): FieldRun;

export function directedRepeatAwards(run: FieldRun, claimedGrants?: string[]): DirectedRepeatAward[];
