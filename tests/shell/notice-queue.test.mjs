// Cosmetic notices wait their turn (ChatGPT U1, docs/decisions/mobile-notice-queue.md): "New card faces" covered the top of
// Ladder, Forge, Story and the Manual on a veteran's first visit. News that can wait is now told on a quiet Home: not over
// another page, an overlay, a live match, a tour or a first-visit introduction. Results and warnings keep their own rules.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test, { beforeEach } from "node:test";
import { holdShell, isOverlayReason, KEPT_ASIDE_NOTE, keepNewestToasts, resetShellBusyForTests, shellCosmeticHeld, toastWaits } from "../../app/shell/shell-busy.ts";

beforeEach(() => resetShellBusyForTests());
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const quiet = { overlay: false, match: false, cosmeticHeld: false, home: true };

test("an introduction holds cosmetic news but not the page, results or warnings", () => {
  assert.equal(isOverlayReason("intro"), false, "an intro is part of the page, not an overlay");
  assert.equal(shellCosmeticHeld(), false);
  const release = holdShell("intro");
  assert.equal(shellCosmeticHeld(), true);
  release();
  assert.equal(shellCosmeticHeld(), false);
  for (const reason of ["tour", "match", "autopilot"]) { const let_go = holdShell(reason); assert.equal(shellCosmeticHeld(), true, reason); let_go(); }
  assert.equal(holdShell("pack") && shellCosmeticHeld(), false, "an overlay is handled by its own rule");
});

test("which toasts wait: cosmetic news for a quiet Home; others only behind overlays; warnings never", () => {
  const cosmetic = { title: "New card faces", cosmetic: true }, note = { title: "Saved" }, warning = { title: "Save failed", kind: "warning" };
  assert.equal(toastWaits(cosmetic, quiet), false);
  assert.equal(toastWaits(cosmetic, { ...quiet, cosmeticHeld: true }), true);
  assert.equal(toastWaits(cosmetic, { ...quiet, match: true }), true);
  assert.equal(toastWaits(cosmetic, { ...quiet, overlay: true }), true);
  assert.equal(toastWaits(cosmetic, { ...quiet, home: false }), true, "never over a page opened for something else");
  assert.equal(toastWaits(note, { ...quiet, home: false }), false, "a result shows where it happened");
  assert.equal(toastWaits(note, { ...quiet, cosmeticHeld: true, match: true }), false);
  assert.equal(toastWaits(note, { ...quiet, overlay: true }), true);
  assert.equal(toastWaits(warning, { ...quiet, overlay: true, match: true, cosmeticHeld: true }), false);
});

test("the kept-aside note waits out a live match and an overlay, and shows anywhere else", () => {
  assert.equal(toastWaits(KEPT_ASIDE_NOTE, { ...quiet, match: true }), true);
  assert.equal(toastWaits(KEPT_ASIDE_NOTE, { ...quiet, overlay: true }), true);
  assert.equal(toastWaits(KEPT_ASIDE_NOTE, { ...quiet, home: false }), false);
  const stack = readFileSync(new URL("../../app/shell/companion-app.tsx", import.meta.url), "utf8");
  assert.match(stack, /\{shown\.map\([^\n]*\)\}<KeptAsideNotices held=\{keptHeld\} \/><\/aside>/, "ordered last, so the phone stack's newest-two cap never hides it");
});

test("every first-visit introduction holds the shell while it is on screen", () => {
  assert.match(read("app/ui/hero-card.tsx"), /useShellHold\("intro"\)/);
  assert.match(read("app/story/story-hero-card.tsx"), /<HeroCard id="story-hero"/, "Story's card is the shared HeroCard, which holds the shell");
  assert.match(read("app/ladder/ladder-floor-ui.tsx"), /useShellHold\("intro", /);
  assert.match(read("app/shell/companion-app.tsx"), /\{lead\.intro && <ShellHold reason="intro" \/>\}/, "Orientation Day as Home's lead, on the wide stage");
  assert.match(read("app/home/mobile-dojo-home.tsx"), /\{lead\.intro && <ShellHold reason="intro" \/>\}/, "and on the phone card");
  assert.match(read("app/shell/companion-app.tsx"), /const now = \{ overlay, match, cosmeticHeld, home \}, shown = toasts\.filter\(\(toast\) => !toastWaits\(toast, now\)\)/);
  assert.match(read("app/shell/companion-app.tsx"), /<PaperToastStack toasts=\{toasts\} home=\{view === "home"\}/);
});

test("waiting cosmetic news is never pushed out by newer results", () => {
  const news = { id: 0, cosmetic: true };
  const results = [1, 2, 3, 4, 5].map((id) => ({ id }));
  assert.deepEqual(keepNewestToasts([news, ...results]).map((toast) => toast.id), [0, 2, 3, 4, 5]);
  assert.deepEqual(keepNewestToasts(results).map((toast) => toast.id), [2, 3, 4, 5], "results keep the newest four");
  assert.match(read("app/shell/companion-app.tsx"), /setToasts\(\(current\) => keepNewestToasts\(/);
});
