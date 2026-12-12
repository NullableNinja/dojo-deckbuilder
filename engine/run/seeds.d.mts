// Types for engine/run/seeds.mjs (read by the app's TypeScript; the engine itself is plain JavaScript).
export type SeededRng = { next(): number; pick<T>(array: T[]): T | undefined; shuffle<T>(array: T[]): T[] };
export declare function hashText(text: string): number;
export declare function textRng(text: string): SeededRng;
export declare const seedFromText: (text: string) => number;
export declare const hashShare: (text: string) => number;
export declare function stepRng(seed: number, step: number, salt?: number): SeededRng;
export declare const keyedRng: (seed: number, key: string, salt?: number) => SeededRng;
export declare function pickByWeight<T>(rng: { next(): number }, items: T[], weightOf: (item: T) => number): T | null;
