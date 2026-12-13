// Types for engine/ladder/pay-grades.mjs (read by the app's TypeScript; the engine itself is plain JavaScript).
import type { FieldRun, Twist } from "./run.mjs";
export type PayGrade = {
    grade: number;
    title: string;
    burden: string;
    them?: { hp?: number; focus?: number; equipment?: number };
    difficultyStep?: number;
    houseRules?: string[];
    table?: { locations?: boolean; tempo?: boolean };
    run?: { spares?: number; rerolls?: number };
};
export declare const PAY_GRADES: readonly PayGrade[];
export declare const TOP_GRADE: number;
export declare const UNLOCK_SEAL: string;
export declare const gradeOf: (value: unknown) => number;
export declare const gradeTwist: (grade: number | undefined) => Twist;
export declare const gradeDifficultySteps: (grade: number | undefined) => number;
export declare function gradeTable<T extends { houseRules?: string[] }>(table: T, grade: number | undefined): T;
export declare const gradeRunPatch: (grade: number) => Partial<FieldRun>;
export declare const clearedGrade: (run: Pick<FieldRun, "status" | "payGrade"> | null | undefined) => number;
export declare const openGrades: (highestCleared: number) => PayGrade[];
export declare const gradePay: (earnRules: unknown, grade: number, options?: { highestCleared?: number; practice?: boolean }) => Record<string, number>;
