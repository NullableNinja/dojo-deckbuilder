// The unlock reveal (app/play/mode-reveal.ts, app/play/mode-reveal-stage.tsx; the owner, Dec 12): a mode opened by a level-up
// is revealed once on Home, never during a match, tour, pack opening or dialog; several queue in level order; reduced
// motion gets a calm card; an existing player is never flooded on the first load.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { holdShell, resetShellBusyForTests, shellBusyReason } from "../../app/shell/shell-busy.ts";
import { MODES, modeAccess } from "../../app/play/mode-unlocks.ts";
import { SHELL_TABS } from "../../app/shell/site-navigation.ts";
import {
  REVEAL_RECORD, awaitingReveal, markGreeted, markRevealed, parseRevealRecord, pendingReveals, revealAnnouncement, revealHome,
  revealMayStart, revealStore, settleRecord, welcomeWords,
} from "../../app/play/mode-reveal.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const packs = JSON.parse(read("content/packs.json"));
const UNLOCK = {};
for (const level of packs.levelTrack.levels) for (const reward of level.rewards ?? []) if (reward.kind === "unlock-mode") UNLOCK[reward.mode] = level.level;
/** Every mode's access for a player at `level`, having played `used` early, or with everything open. */
const accessAt = (level, { used = [], everything = false } = {}) =>
  MODES.map((mode) => modeAccess(mode, { level, used: new Set(used), everything, unlockLevel: (id) => UNLOCK[id] ?? null }));
const ids = (list) => list.map((entry) => entry.mode.id);
const START = ["quick-duel", "story-mode", "corporate-ladder", "fundamentals"];

test("a brand-new player's first run is seeded with the modes open from the start, and owes nothing", () => {
  const record = settleRecord(accessAt(1), null);
  assert.deepEqual(record.revealed.sort(), [...START].sort());
  assert.deepEqual(record.greet, []);
  assert.deepEqual(pendingReveals(accessAt(1), record), []);
});

test("an existing player is never flooded: the first load after this ships counts every open mode as revealed", () => {
  const record = settleRecord(accessAt(9), null);
  assert.deepEqual(pendingReveals(accessAt(9), record), [], "a Level 9 player sees no reveals on the first load");
  assert.ok(record.revealed.includes("forge") && record.revealed.includes("job-board") && record.revealed.includes("today"));
  assert.deepEqual(ids(pendingReveals(accessAt(10), record)).sort(), ["boss-blitz", "friend-duels"], "the next level-up still reveals");
});

test("Level 1 to 2 reveals the Card Library and the Collection; Level 1 to 7 queues seven, lowest level first", () => {
  const seed = settleRecord(accessAt(1), null);
  assert.deepEqual(ids(pendingReveals(accessAt(2), seed)), ["card-library", "collection"]);
  const seven = pendingReveals(accessAt(7), seed);
  assert.equal(seven.length, 7);
  assert.deepEqual(seven.map((entry) => entry.level), [...seven.map((entry) => entry.level)].sort((a, b) => a - b), "level order");
  assert.equal(seven[0].mode.id, "card-library");
  assert.equal(seven.at(-1).mode.id, "forge");
});

test("each reveal plays once: filed modes never come back, and Skip all files the rest at once", () => {
  const seed = settleRecord(accessAt(1), null);
  const one = markRevealed(seed, ["card-library"]);
  assert.deepEqual(ids(pendingReveals(accessAt(2), one)), ["collection"]);
  const all = markRevealed(one, ids(pendingReveals(accessAt(7), one)));
  assert.deepEqual(pendingReveals(accessAt(7), all), []);
  assert.deepEqual(markRevealed(all, ["card-library"]).revealed, all.revealed, "filing twice changes nothing");
  assert.deepEqual(settleRecord(accessAt(7), all), all, "a settled record stays as it is");
});

test("a mode opened another way counts as revealed: played before the locks, or everything open", () => {
  const seed = settleRecord(accessAt(1), null);
  const played = settleRecord(accessAt(3, { used: ["forge"] }), seed);
  assert.ok(played.revealed.includes("forge"), "a grandfathered mode is filed quietly");
  assert.ok(!ids(pendingReveals(accessAt(7, { used: ["forge"] }), played)).includes("forge"), "and never revealed later");
  const open = settleRecord(accessAt(1, { everything: true }), seed);
  assert.deepEqual(pendingReveals(accessAt(1, { everything: true }), open), []);
  assert.equal(open.revealed.length, MODES.length);
});

test("a revealed mode's first visit says hello once; a seeded mode never does", () => {
  const seed = settleRecord(accessAt(1), null);
  const revealed = markRevealed(seed, ["card-library", "quick-duel"]);
  assert.deepEqual(revealed.greet, ["card-library"], "Quick Duel was already open: no welcome");
  assert.deepEqual(markGreeted(revealed, "card-library").greet, []);
  assert.deepEqual(welcomeWords("Card Library"), { eyebrow: "Newly cleared", title: "Welcome to Card Library" });
});

test("a mode waiting for its reveal stays out of view until the tile lands", () => {
  const seed = settleRecord(accessAt(1), null);
  const library = accessAt(2).find((entry) => entry.mode.id === "card-library");
  assert.equal(awaitingReveal(seed, library), true);
  assert.equal(awaitingReveal(markRevealed(seed, ["card-library"]), library), false);
  assert.equal(awaitingReveal(null, library), false, "before the record is read, nothing is held back");
  assert.equal(awaitingReveal(seed, accessAt(1).find((entry) => entry.mode.id === "quick-duel")), false);
});

test("the reveal waits for Home, a visible tab, and a quiet shell (busy registry)", () => {
  resetShellBusyForTests();
  const now = () => revealMayStart({ onHome: true, visible: true, busy: shellBusyReason() });
  assert.equal(now(), true);
  for (const reason of ["match", "tour", "pack", "modal", "desk", "reveal"]) {
    const release = holdShell(reason);
    assert.equal(now(), false, `held by ${reason}`);
    release();
  }
  assert.equal(now(), true);
  assert.equal(revealMayStart({ onHome: false, visible: true, busy: null }), false, "not away from Home");
  assert.equal(revealMayStart({ onHome: true, visible: false, busy: null }), false, "not in a hidden tab");
  assert.equal(shellBusyReason({ querySelector: (selector) => (selector.includes("dialog[open]") ? {} : null) }), "modal", "any open dialog counts");
  resetShellBusyForTests();
});

test("the tile flies to the Cards tab for the Card Library, to the Desk for the rest", () => {
  assert.equal(revealHome(SHELL_TABS, ["cards"]), "cards");
  assert.equal(revealHome(SHELL_TABS, ["collection"]), "desk");
  assert.equal(revealHome(SHELL_TABS, ["daily"]), "desk");
  assert.equal(revealAnnouncement("Kata Problems"), "New mode open: Kata Problems.");
});

test("the record parses defensively and is shared through one store", () => {
  assert.equal(parseRevealRecord(null), null);
  assert.equal(parseRevealRecord("{oops"), null);
  assert.equal(parseRevealRecord("{\"greet\":[]}"), null);
  assert.deepEqual(parseRevealRecord("{\"revealed\":[\"a\",\"a\",3],\"greet\":\"x\"}"), { revealed: ["a"], greet: [] });
  revealStore.reset();
  let heard = 0;
  const stop = revealStore.subscribe(() => { heard += 1; });
  revealStore.set({ revealed: ["a"], greet: [] });
  assert.equal(heard, 1);
  assert.deepEqual(revealStore.get(), { revealed: ["a"], greet: [] });
  stop();
  revealStore.reset();
});

test("the record is a listed, shipped progress record", () => {
  assert.equal(REVEAL_RECORD, "paper-fu-mode-reveals-v1");
  assert.match(read("app/platform/save-manifest.ts"), /\.\.\.local\("progress", \["paper-fu-mode-reveals-v1"\]\)/);
  assert.ok(JSON.parse(read("tests/fixtures/shipped-save-records.json")).local.includes(REVEAL_RECORD));
});

test("the stage: a held, labelled modal; reduced motion draws the calm card; foley and haptics are guarded extras", () => {
  const mount = read("app/play/mode-reveal-stage.tsx");
  assert.match(mount, /lazyWithRetry\(\(\) => import\("\.\/mode-reveal-animation"\)\)/);
  const stage = read("app/play/mode-reveal-animation.tsx");
  assert.match(stage, /useShellHold\("reveal"\)/, "it holds the shell while it shows");
  assert.match(stage, /role="dialog" aria-modal="true" aria-labelledby="mode-reveal-title"/);
  assert.match(stage, /aria-live="polite"/);
  assert.match(stage, /const still = cardMotionDisabled\(\);/);
  assert.match(stage, /\{still \? `New: \$\{entry\.mode\.name\}`/, "the calm card says New: <mode>");
  assert.match(stage, /\{!still && <div ref=\{tileRef\}/, "no tile, tape, shake or flight under reduced motion");
  assert.match(stage, /if \(event\.key === "Escape"\) \{ event\.preventDefault\(\); event\.stopPropagation\(\); void later\(\); \}/, "Escape is Later");
  assert.match(stage, /if \(event\.key === "Tab"\) trapTab\(event, paperRef\.current\);/);
  assert.match(stage, /Skip all \(\{left \+ 1\}\)/);
  // Haptics go through the one guarded helper (offered, motion and intensity allowed: tests/ui/haptics.test.mjs).
  assert.match(stage, /import \{ haptic \} from "\.\.\/ui\/haptics\.ts";/, "haptics only through the guarded helper");
  assert.doesNotMatch(stage, /navigator\.vibrate\(/, "never a bare vibrate");
  assert.match(stage, /playFoley\("rip"\); playFoley\("stamp"/);
  const css = read("app/play/mode-reveal.css");
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgb\(/i, "tokens only");
  const app = read("app/shell/companion-app.tsx");
  assert.match(app, /<ModeRevealMount route=\{route\} onNavigate=\{goRoute\} onToast=\{pushToast\} \/>/);
});
