// The guard behind row 16 of docs/qa/new-player-30min.md: a link into a mode a player may not have opened goes through
// the mode-access check (app/play/mode-link.tsx), or it leads a new player into a locked mode's gate. This reads every
// module under app/ for a route into a gated page and fails when the module neither checks access nor is listed below.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { MODES, modeOpensAt } from "../../app/play/mode-unlocks.ts";
import { economy } from "../../app/career/career.ts";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const openingLevel = new Map(MODES.flatMap((mode) => mode.pages.map((page) => [page, { level: modeOpensAt(mode, economy.modeUnlockLevel), invite: Boolean(mode.invite) }])));
const levelOf = (page) => openingLevel.get(page)?.level ?? 1;

/** Any of these in a module means it asks the career's mode access before it draws a way in. */
const ACCESS_CHECK = /\b(?:useOpensAt|useModeAccess|modeAccessFor|modeIsOpen|ModeLink|ModeButton|LockedEntry|ModeGate)\b/;
/** A route literal handed to the router: `navigate({ page: "forge", … })`, `serializeRoute(…)`, `replaceRoute(…)`. */
const ROUTE_CALL = /\b(?:navigate|serializeRoute|replaceRoute)\(\{ page: "([a-z]+)"([^}]*)\}/g;

/**
 * Modules drawn only inside a page's own mode: a link from there into a mode that opens no later is safe, since a player
 * who can see the host can open it. A link into a mode that opens later still fails.
 */
const HOSTED_IN = {
  "app/cards/": "cards", "app/collection/": "collection", "app/forge/": "forge", "app/replay/": "replay",
  "app/career/career-record.tsx": "collection", "app/career/personnel-file-parts.tsx": "personnel", "app/career/personnel-page.tsx": "personnel",
  "app/learn/kata-mat.tsx": "kata", "app/learn/kata-page.tsx": "kata",
  "app/play/friend-table.tsx": "duel", "app/play/friends-page.tsx": "duel", "app/play/office-memos/memo-builder.tsx": "duel",
  "app/result/case-verdict.tsx": "cases",
  "app/today/job-board-page.tsx": "jobs", "app/today/job-verdict.tsx": "jobs", "app/today/quarterly-review-panel.tsx": "review", "app/today/quarterly-verdict.tsx": "review", "app/today/today-schedule.tsx": "today",
};

/** Modules whose way in is checked somewhere else, and where. */
const CHECKED_ELSEWHERE = {
  "app/learn/tour/tour-starters.ts": "Guided Tours start only from a tour card; a locked mode's tour shows its requirement instead (guided-tours.tsx).",
  "app/play/play-setup-specials.ts": "The desk and the phone's Elsewhere rail drop a special whose mode is closed (forPlayCard).",
  "app/story/story-home.tsx": "The arc-complete screen draws its Forge way in only when the Forge is open (story-arc-complete.tsx).",
};

const walk = (directory) => readdirSync(directory).flatMap((name) => {
  const path = join(directory, name);
  return statSync(path).isDirectory() ? walk(path) : /\.tsx?$/.test(name) ? [path] : [];
});
const hostOf = (file) => Object.entries(HOSTED_IN).find(([prefix]) => file === prefix || (prefix.endsWith("/") && file.startsWith(prefix)))?.[1];

/** The gated pages a module routes into without checking access, less what its host or its listing covers. */
function uncheckedWaysIn(file, source) {
  if (ACCESS_CHECK.test(source) || file in CHECKED_ELSEWHERE) return [];
  const host = hostOf(file);
  return [...source.matchAll(ROUTE_CALL)].map(([, page, rest]) => ({ page, rest }))
    .filter(({ page }) => levelOf(page) > 1)
    .filter(({ page, rest }) => !(openingLevel.get(page).invite && /\bcode\b/.test(rest)))
    .filter(({ page }) => !host || levelOf(page) > levelOf(host))
    .map(({ page }) => page);
}

test("every route into a gated mode checks access first, or is listed with where it is checked", () => {
  const unchecked = walk(join(ROOT, "app")).flatMap((path) => {
    const file = relative(ROOT, path);
    const pages = uncheckedWaysIn(file, readFileSync(path, "utf8"));
    return pages.length ? [`${file} → ${[...new Set(pages)].join(", ")}`] : [];
  });
  assert.deepEqual(unchecked, [], "Use ModeLink / ModeButton / useOpensAt (app/play/mode-link.tsx), or list the module above with where it is checked.");
});

test("the guard catches an unchecked way in, and lets a hosted or invited one through", () => {
  assert.deepEqual(uncheckedWaysIn("app/home/x.tsx", 'onClick={() => navigate({ page: "forge" })}'), ["forge"]);
  assert.deepEqual(uncheckedWaysIn("app/home/x.tsx", 'const go = useOpensAt({ page: "forge" }); navigate({ page: "forge" })'), []);
  assert.deepEqual(uncheckedWaysIn("app/forge/x.tsx", 'navigate({ page: "cards" })'), [], "the Forge opens after the Library");
  assert.deepEqual(uncheckedWaysIn("app/cards/x.tsx", 'navigate({ page: "forge" })'), ["forge"], "the Library opens before the Forge");
  assert.deepEqual(uncheckedWaysIn("app/story/x.tsx", 'serializeRoute({ page: "replay", code: entry.code })'), [], "a shared replay is an invite");
  for (const file of [...Object.keys(HOSTED_IN), ...Object.keys(CHECKED_ELSEWHERE)]) {
    assert.ok(statSync(join(ROOT, file), { throwIfNoEntry: false }), `${file} is listed but gone: drop it from the list`);
  }
});
