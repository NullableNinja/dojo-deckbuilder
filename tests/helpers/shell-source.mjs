// The app shell's source after the clean-code split: app/shell/companion-app.tsx plus its hooks (companion-hooks.ts) and
// parts (companion-parts.tsx). Source-text assertions read the whole family, so moving code between its files never
// breaks them. Prefer behaviour tests for new checks; this keeps the older text assertions honest.
import { readFileSync } from "node:fs";

const SHELL = new URL("../../app/shell/", import.meta.url);
export const SHELL_APP_FILES = ["companion-app.tsx", "companion-hooks.ts", "companion-parts.tsx"];

/** companion-app.tsx first, then its hooks and parts. */
export const shellAppSource = () => SHELL_APP_FILES.map((name) => readFileSync(new URL(name, SHELL), "utf8")).join("\n");
