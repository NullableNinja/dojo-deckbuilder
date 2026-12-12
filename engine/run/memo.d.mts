// Types for engine/run/memo.mjs (read by the app's TypeScript; the engine itself is plain JavaScript).
export type Memo = { id: string; title: string; line: string };
export declare const MEMOS: { id: string; title: string; line?: string; text: string; deck: string }[];
export declare const memoEventOn: (date?: Date, memos?: typeof MEMOS) => (typeof MEMOS)[number] | null;
export declare function memoOfTheDay(date?: Date, memos?: typeof MEMOS): Memo;
