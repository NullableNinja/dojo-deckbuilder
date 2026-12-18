// Types for engine/ladder/temp-contract.mjs (read by the app's TypeScript; the engine itself is plain JavaScript).
/** engine/run/draft.mjs DraftRun (that module has no declarations of its own). */
export type DraftRun = { version: number; seed: number; filter: Record<string, unknown>; rules: { picks: number; offerSize: number; winsNeeded: number; strikesAllowed: number }; picks: string[]; offer: string[]; wins: number; strikes: number; status: "drafting" | "fighting" | "won" | "lost" };

export declare const TEMP_CONTRACT_VERSION: 1;
export declare const TEMP_CONTRACT_EVENT_KIND: "temp-contract";
export declare const DIFFICULTY_BY_HIRES: readonly string[];

export type TempBout = { at: number; opponentId: string; won: boolean; auto: boolean };
export type TempContract = { version: number; id: string; fighterId: string; seed: number; day: number; fullPay: boolean; draft: DraftRun; bouts: TempBout[]; kept?: string };
export type PoolCard = { catalogId: string; cardType?: string; deck?: string; edition?: string; fpCost?: number; rarity?: string; [key: string]: unknown };
export type TempData = { cards: PoolCard[]; definition: unknown };
export type TempStatus = "drafting" | "fighting" | "won" | "lost";
export type TempBoutSetup = {
  fighterId: string; opponentId: string; seed: number; difficulty: string;
  position: { seats: { deck: string[] }[] };
  event: { kind: "temp-contract"; id: string };
};
export type TempPayRule = { perHireMerit: number; fullPayContractsPerDay: number; overCapShare: number };
export type TempContractSave = { version: number; contract: TempContract | null; signed: { day: number; count: number }; record: { contracts: number; cleared: number; hires: number } };

export declare function tempContractFilter(definition: unknown): Record<string, unknown>;
export declare function contractFighters(cards: PoolCard[]): string[];
export declare function newTempContract(data: TempData, options: { id: string; fighterId: string; seed: number; day?: number; fullPay?: boolean }): TempContract;
export declare function draftPick(contract: TempContract, data: Pick<TempData, "cards">, catalogId: string): TempContract;
export declare function hiresOf(contract: TempContract): number;
export declare function slipsOf(contract: TempContract): number;
export declare function contractStatus(contract: TempContract): TempStatus;
export declare function contractOver(contract: TempContract): boolean;
export type TempKeepRule = { afterWins: number };
export declare function keepRule(earnRules: unknown): TempKeepRule;
export declare function canKeepCard(contract: TempContract, rule: TempKeepRule): boolean;
export declare function keepCard(contract: TempContract, catalogId: string): TempContract;
export declare function boutDifficulty(contract: TempContract): string;
export declare function opponentAt(contract: TempContract, data: Pick<TempData, "cards">, at?: number): string;
export declare function opponentDraft(contract: TempContract, data: Pick<TempData, "cards">, at?: number, difficulty?: string): string[];
export declare function boutEvent(contract: TempContract, at?: number): { kind: "temp-contract"; id: string };
export declare function parseBoutId(id: unknown): { contractId: string; at: number } | null;
export declare function tempBoutSetup(contract: TempContract, data: Pick<TempData, "cards">): TempBoutSetup;
export declare function fileTempBout(contract: TempContract, result: { at: number; won: boolean; opponentId: string; auto?: boolean }): TempContract;
export declare function abandonTempContract(contract: TempContract): TempContract;
export declare const NO_TEMP_PAY: Readonly<TempPayRule>;
export declare function tempPayRule(earnRules: unknown): TempPayRule;
export declare function signsAtFullPay(rule: TempPayRule, contractsSignedToday: number): boolean;
export declare const HIRING_ROUND_RULE: "hiring-round";
export declare function hireMerit(earnRules: unknown, contract: Pick<TempContract, "fullPay">): number;
export declare function hireReceiptId(contract: TempContract, at: number): string;
export declare function fullPaidContractsToday(receipts: readonly { matchId?: unknown; mode?: unknown; at?: string | null }[] | null | undefined, contractId: string, day: string, dayOf: (at: string | null) => string | null): number;
export declare const EMPTY_TEMP_SAVE: Readonly<TempContractSave>;
export declare function tempContractProblems(contract: unknown): string[];
export declare function readTempSave(saved: unknown): TempContractSave;
export declare function signedOn(save: TempContractSave, day: number): number;
export declare function withSigned(save: TempContractSave, contract: TempContract): TempContractSave;
export declare function withContract(save: TempContractSave, next: TempContract | null): TempContractSave;
