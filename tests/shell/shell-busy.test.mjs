// The shell busy registry (app/shell/shell-busy.ts, docs/design/nav-shell/plan.md M1): one shared signal that a match, a
// tour, a pack opening or any modal has the player's attention, with a DOM safety net for dialogs that forgot to hold.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test, { beforeEach } from "node:test";
import { domModalOpen, holdShell, isOverlayReason, resetShellBusyForTests, shellBusyReason, shellBusyVersion, shellHolds, shellOverlayHeld, shellQuiet, subscribeShellBusy } from "../../app/shell/shell-busy.ts";
import { tableMatSource } from "../helpers/mat-source.mjs";

beforeEach(() => resetShellBusyForTests());

const stubDocument = (matches) => ({ querySelector: (selector) => (matches(selector) ? {} : null) });

test("a hold makes the shell busy until it is released", () => {
  assert.equal(shellQuiet(), true);
  const release = holdShell("pack");
  assert.equal(shellQuiet(), false);
  assert.equal(shellBusyReason(), "pack");
  release();
  assert.equal(shellQuiet(), true);
});

test("holds count: nested and overlapping holds keep the shell busy until the last one lets go", () => {
  const modal = holdShell("modal");
  const tour = holdShell("tour");
  const second = holdShell("modal");
  assert.deepEqual(shellHolds(), ["modal", "tour", "modal"]);
  modal();
  assert.equal(shellQuiet(), false);
  second();
  assert.deepEqual(shellHolds(), ["tour"]);
  tour();
  assert.equal(shellQuiet(), true);
});

test("releasing twice is harmless and does not drop someone else's hold", () => {
  const first = holdShell("modal");
  const other = holdShell("modal");
  first();
  first();
  assert.deepEqual(shellHolds(), ["modal"]);
  other();
  assert.equal(shellQuiet(), true);
});

test("listeners hear every hold and release, and the version changes each time", () => {
  let heard = 0;
  const stop = subscribeShellBusy(() => { heard += 1; });
  const before = shellBusyVersion();
  const release = holdShell("desk");
  release();
  release();
  assert.equal(heard, 2);
  assert.equal(shellBusyVersion(), before + 2);
  stop();
  holdShell("desk")();
  assert.equal(heard, 2, "an unsubscribed listener hears nothing");
});

test("a broken listener never stops the others", () => {
  let heard = false;
  subscribeShellBusy(() => { throw new Error("boom"); });
  subscribeShellBusy(() => { heard = true; });
  holdShell("search")();
  assert.equal(heard, true);
});

test("overlays hold back toasts; a match or a tour does not", () => {
  assert.equal(isOverlayReason("match"), false);
  assert.equal(isOverlayReason("tour"), false);
  assert.equal(isOverlayReason("builder"), false, "the Forge builder fills the page and leaves room for toasts");
  for (const reason of ["modal", "desk", "agent-card", "search", "sealed", "pack", "reveal"]) assert.equal(isOverlayReason(reason), true, reason);
  const match = holdShell("match");
  assert.equal(shellOverlayHeld(), false);
  const modal = holdShell("modal");
  assert.equal(shellOverlayHeld(), true);
  modal();
  match();
});

test("the DOM safety net: an open dialog or an aria-modal element makes the shell busy", () => {
  assert.equal(domModalOpen(null), false);
  assert.equal(domModalOpen(stubDocument(() => false)), false);
  const open = stubDocument((selector) => selector.includes("dialog[open]") && selector.includes("[aria-modal='true']"));
  assert.equal(domModalOpen(open), true);
  assert.equal(shellBusyReason(open), "modal");
  assert.equal(shellQuiet(open), false);
  assert.equal(domModalOpen({ querySelector: () => { throw new Error("detached"); } }), false, "a broken document reads as quiet");
});

test("registry holds are reported before the DOM safety net", () => {
  const release = holdShell("tour");
  assert.equal(shellBusyReason(stubDocument(() => true)), "tour");
  release();
});

// Every component that draws an aria-modal surface either goes through app/ui/modal-dialog.ts or holds the shell itself;
// the live mats hold "match". The DOM safety net still covers anything added later.
test("modal surfaces and live mats adopt the registry", () => {
  const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
  assert.match(read("app/ui/modal-dialog.ts"), /holdShell\("modal"\)/);
  const holders = {
    "app/collection/pack-ceremony.tsx": "pack", "app/shell/unlock-reveal.tsx": "reveal", "app/story/scene-reveal.tsx": "reveal", "app/replay/ko-comic.tsx": "reveal",
    "app/mat/face-off.tsx": "reveal", "app/collection/series-celebration-host.tsx": "reveal", "app/ui/detail-modal.tsx": "modal", "app/mat/fight-log-dialog.tsx": "modal",
    "app/play/loadout-panel.tsx": "modal", "app/mat/combo-offer-sheet.tsx": "modal", "app/career/personnel-page.tsx": "modal",
    "app/cards/inspector-dialog.ts": "modal", "app/learn/tour/spotlight-overlay.tsx": "tour", "app/forge/forge-builder.tsx": "builder",
  };
  for (const [path, reason] of Object.entries(holders)) assert.match(read(path), new RegExp(`useShellHold\\("${reason}"`), path);
  assert.match(read("app/learn/tour/spotlight-overlay.tsx"), /useShellHold\("tour", view\.status !== "ended"\)/, "a finished tour lets go");
  assert.match(read("app/forge/forge-how-to.tsx"), /<SpotlightTour /, "the Forge how-to tour is a spotlight tour, so it holds too");
  // Every match on Play is the shared-engine mat (Quick Duel, Tag Team, Free-for-All, Boss, a friend's duel), so it holds;
  // Play's own setup is a page, not a match, and holds nothing.
  assert.match(tableMatSource(), /<ShellHold reason="match" \/>/);
  assert.doesNotMatch(read("app/play/play-setup.tsx"), /ShellHold/, "the setup is not a match");
});

test("every spotlight tour holds the shell while it is under way, and the Forge page alone does not", () => {
  const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
  // One overlay draws the first match (either printing's tour file) and the Forge's how-to, so one hold covers all three.
  assert.match(read("app/learn/tour/spotlight-overlay.tsx"), /useShellHold\("tour", view\.status !== "ended"\)/);
  assert.match(read("app/forge/forge-how-to.tsx"), /<SpotlightTour /);
  assert.match(tableMatSource(), /<SpotlightTour /);
});

// A bout playing out, or an Auto-continue chain running, has the player's attention wherever it is shown: the sign-in
// memo once popped up over a Ladder bout mid-chain, because the inline reel and the chain held nothing (smoke, Dec 23).
test("a bout reel, inline or in its dialog, and the Ladder's Auto-continue chain hold the shell while they run", () => {
  const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
  assert.match(read("app/mat/bout-reel-dialog.tsx"), /useShellHold\("reel"\);/, "any reel, any host");
  // A reel is an activity, not a live mat: "match" folds the top bar and hides the shell bar (useShellMatch), which would
  // flip the navigation on and off between a chain's bouts (Codex, #568).
  const release = holdShell("reel");
  assert.equal(isOverlayReason("reel"), false, "toasts still show");
  assert.deepEqual(shellHolds(), ["reel"]);
  release();
  assert.match(read("app/shell/shell-busy-hooks.tsx"), /return shellHolds\(\)\.includes\("match"\);/, "only a live mat folds the shell");
  assert.match(read("app/ladder/ladder-chain-split.tsx"), /useShellHold\("autopilot"\);/, "mounted only while the chain runs");
  assert.match(read("app/ladder/ladder-run-view.tsx"), /\{chain\.running && <ChainSplit /);
  assert.match(read("app/story/story-stopbar.tsx"), /useShellHold\("autopilot", on\);/, "Story's autopilot, as before");
});
