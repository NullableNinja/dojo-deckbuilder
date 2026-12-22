// A pinned action never sits on a page's hero (mobile re-score #3): app/ui/use-pin-clear-of-hero.ts watches the band the
// button pins into, and Case Files and the Pack Counter let the button keep its place in the flow while their hero is
// in that band.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { pinnedBand } from "../../app/ui/use-pin-clear-of-hero.ts";

const read = (path) => readFileSync(path, "utf8");

test("the watched band is the button's own height and column, standing on the shell's pinned bottom", () => {
  // A 390x844 phone: the bar's 64px, PLAY's 20px overhang, a 48px button across the page's 16px gutters.
  assert.deepEqual(pinnedBand({ width: 390, height: 844 }, 84, { left: 16, right: 374, height: 48 }), { top: 712, right: 16, bottom: 84, left: 16, rootMargin: "-712px -16px -84px -16px" });
  // 844x390 sideways, a button in the right-hand column of a two-column hero: the left column is outside the band.
  assert.equal(pinnedBand({ width: 844, height: 390 }, 60, { left: 400, right: 828, height: 48 }).left, 400);
  assert.equal(pinnedBand({ width: 300, height: 300 }, 400, { left: 0, right: 300, height: 60 }).top, 0, "a band taller than the viewport starts at its top");
  assert.equal(pinnedBand({ width: 390, height: 800 }, -4, { left: 0, right: 390, height: 48 }).bottom, 0, "a negative bottom reads as the viewport's foot");
});

test("Case Files' Start button and the Pack Counter's Open button step aside for their hero", () => {
  const cases = read("app/play/cases-page.tsx");
  assert.match(cases, /usePinClearOfHero\(fight, CASE_HERO\)/);
  assert.match(cases, /const CASE_HERO = "\.case-preview-art, \.case-preview-label";/);
  assert.match(cases, /className=\{`bout-fight pf-pinned-cta\$\{overHero \? " is-over-hero" : ""\}`\}/);
  assert.match(read("app/play/cases.css"), /\.case-briefing \.bout-fight\.is-over-hero \{ position: static; \}/);

  const counter = read("app/collection/pack-counter.tsx");
  assert.match(counter, /usePinClearOfHero\(openButton, "\.pack-counter-bag"\)/);
  assert.match(counter, /\$\{overBag \? " is-over-hero" : ""\}/);
  assert.match(read("app/collection/pack-counter.css"), /\.pack-counter-open\.is-over-hero \{ position: static; \}/);
});

test("the hook reads the shell's pinned bottom from the button, never a repeated number", () => {
  const hook = read("app/ui/use-pin-clear-of-hero.ts");
  assert.match(hook, /parseFloat\(getComputedStyle\(button\)\.bottom\)/);
  assert.match(hook, /window\.addEventListener\("resize", watch\)/, "the band follows rotation and resizing");
  assert.match(hook, /typeof IntersectionObserver === "undefined"\) return;/, "without the API the button pins as before");
});
