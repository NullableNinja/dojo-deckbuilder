// The mat's source after the lane-07 split (docs/cleanup/lanes/lane-07.md): the table mat is app/mat/match-table.tsx plus
// its panels (mat-*.tsx/ts) and hooks (use-*.ts); the phone mat is app/mat/phone-mat.tsx plus its panels (phone-*.tsx);
// the Ladder's auto-continue is app/mat/use-auto-continue.ts plus its steps and effects (auto-continue-*.ts).
// Source-text assertions read a whole family, so moving code between the family's files never breaks them.
// Prefer behaviour tests for new checks; this keeps the older text assertions honest until each is converted.
import { readdirSync, readFileSync } from "node:fs";

const MAT = new URL("../../app/mat/", import.meta.url);
const read = (name) => readFileSync(new URL(name, MAT), "utf8");
const family = (pattern) => readdirSync(MAT).filter((name) => pattern.test(name)).sort();

/** The table mat: match-table.tsx first, then its panels and hooks. */
export const tableMatFiles = () => ["match-table.tsx", ...family(/^(mat-[\w-]+\.tsx?|use-(match-session|mat-timers)\.ts)$/)];
/** The phone mat: phone-mat.tsx first, then its panels. */
export const phoneMatFiles = () => ["phone-mat.tsx", ...family(/^phone-(?!mat\.)[\w-]+\.tsx$/)];

/** The Ladder's auto-continue hook: use-auto-continue.ts first, then its steps and effects. */
export const autoContinueFiles = () => ["use-auto-continue.ts", ...family(/^auto-continue-[\w-]+\.ts$/)];

export const tableMatSource = () => tableMatFiles().map(read).join("\n");
export const phoneMatSource = () => phoneMatFiles().map(read).join("\n");
export const autoContinueSource = () => autoContinueFiles().map(read).join("\n");
