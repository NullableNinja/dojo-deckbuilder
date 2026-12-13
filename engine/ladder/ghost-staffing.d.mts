/** A ghost (engine/run/ghosts.mjs, F4): a fighter and the cards a run added, filed with the floor it reached. */
export type Ghost = { handle: string; fighter: string; deck: string[]; floor: number; seed: number };
export declare const STAFF_SOURCES: Readonly<{ own: "former-employee"; temp: "temp-agency" }>;
export type StaffSource = (typeof STAFF_SOURCES)[keyof typeof STAFF_SOURCES];
/** One staffed stop: the plain bout `stop` (index in the walk) on `floor` (0-based), who staffs it and the ghost. */
export type StaffEntry = { stop: number; floor: number; source: StaffSource; ghost: Ghost };
export type StaffRules = { firstFloor: number; floorsPerRun: number };
export declare const TEMP_AGENCY: { version: number; rules: StaffRules; staff: Ghost[] };
export declare const LADDER_GHOST_POOL: { cards: { catalogId: string; cardType: string; deck?: string }[]; definition: { economy: { market: { decks: string[] } } } };
export declare const ghostKey: (ghost: Ghost) => string;
export declare const legalGhosts: (ghosts: unknown) => Ghost[];
export declare function staffRun(input: { seed: number; fighterId: string; stops: readonly { kind: string; floor: number; segment?: string }[]; own?: readonly unknown[]; temps?: readonly unknown[]; rules?: StaffRules }): StaffEntry[];
export declare function formerEmployeeStaffing(context: { run: { stop: number; fighterId: string; staff?: unknown }; stop: { kind: string } | null }): { opponentId: string; seat: { deck: string[] }; source: StaffSource; handle: string; floor: number } | null;
export declare const staffAt: (run: { stop: number; staff?: StaffEntry[] }, stopIndex?: number) => StaffEntry | null;
export declare function beatenFiles(previous: { id: string; bouts?: { stop: number; won: boolean }[]; staff?: StaffEntry[] } | null | undefined, next: { id: string; bouts?: { stop: number; won: boolean }[]; staff?: StaffEntry[] } | null | undefined): string[];
