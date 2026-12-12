// Types for engine/run/policy.mjs.
export type PolicyRow<Then> = { when?: Record<string, boolean | string | number>; then: Then };
export declare const rowApplies: (row: PolicyRow<unknown>, facts: Record<string, unknown>) => boolean;
export declare function runPolicy<Then>(rows: readonly PolicyRow<Then>[], facts: Record<string, unknown>, fallback?: Then | null): Then | null;
