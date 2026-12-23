// Design study W1-07: one dock rule for pinned buttons. The raised PLAY tab's rise is a token, every pinned call to
// action rides at one bottom derived from the bar, that rise and the auto-battle pop-up, a pinned row has a canvas
// backing, and the dead per-page offsets are gone. Plus the study's page fixes: Fight a Friend's start button stays
// pinned in landscape on its own backing, its phone hero is one line, Player 1 is the Field Agent, and the Fundamentals
// shortcut that doubled "Take the exam" is gone.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const shell = read("app/shell/shell.css");

test("PLAY's rise is one token, and the pinned bottom is derived from it", () => {
  assert.match(shell, /--pf-fab-rise: 12px;/);
  assert.match(shell, /--pf-fab-overhang: calc\(var\(--pf-fab-rise\) \+ 8px\);/, "PLAY's reach over the bar: its rise and its current-page marker");
  assert.match(shell, /--pf-pinned-bottom: calc\(var\(--pf-thumb-bar-space\) \+ var\(--pf-fab-overhang\) \+ var\(--pf-dock-space, 0px\)\);/);
  assert.match(shell, /\.site-frame \{ padding-bottom: calc\(var\(--pf-thumb-bar-space\) \+ var\(--pf-fab-overhang\) \+ var\(--pf-dock-space, 0px\)\); \}/, "a page's foot clears the stamp (mobile re-score #2)");
  assert.match(shell, /scroll-padding-bottom: calc\(var\(--pf-thumb-bar-space\) \+ var\(--pf-fab-overhang\) \+/, "focus lands clear of the stamp");
  assert.match(shell, /:root\[data-shows-match-frame\] \{[^}]*--pf-fab-rise: 0px;/, "no rise when the bar is gone");
  assert.match(shell, /--pf-shell-bar: 48px; --pf-fab-rise: 4px;/, "short landscape phones raise PLAY 4px");
  assert.match(shell, /\.pf-pinned-cta, \.play-ready \{ bottom: var\(--pf-pinned-bottom\); \}/);
  assert.match(shell, /div\.pf-pinned-cta \{ background: var\(--pf-pinned-bar, var\(--pf-canvas\)\); box-shadow: var\(--pf-pinned-bar-shadow, 0 0 0 var\(--pf-pinned-collar\) var\(--pf-canvas\)\); \}/, "a canvas backing unless the row names its own bar");
  assert.match(shell, /--pf-pinned-collar: 8px;/, "one collar width for every pinned row (A11Y-K1)");
});

test("a pinned row's canvas collar takes taps, so none reach a control it hides (A11Y-K1)", () => {
  assert.match(read("app/ui/globals.css"), /div\.pf-pinned-cta::after \{ content: ""; position: absolute; inset: calc\(-1 \* var\(--pf-pinned-collar, 0px\)\); z-index: -1; \}/, "a painted collar gets a hit area as wide");
  assert.match(read("app/play/play-phone.css"), /\.play-phone-launch::after \{ content: ""; position: absolute; inset: calc\(-1 \* var\(--pf-pinned-collar\)\); z-index: -1; \}/, "Play's launch bar too");
  const friends = read("app/play/friends.css"), at = friends.lastIndexOf(".friend-panel .friend-start-dock {"), rule = friends.slice(at, friends.indexOf("}", at));
  assert.doesNotMatch(rule, /box-shadow: 0 0 0/, "the Start duel dock pads its collar, so axe sees the field it covers");
  assert.match(rule, /margin: calc\(-1 \* var\(--pf-pinned-collar\)\);/, "and the collar adds no layout");
});

test("every pinned call to action rides at the one bottom; the dead offsets are gone", () => {
  const pinned = {
    "app/ladder/ladder.css": [".field-page .pf-pinned-cta", ".field-page--ended .field-end > .field-actions"],
    "app/play/cases.css": [".case-briefing .case-fight-row"],
    "app/play/play-phone.css": [".play-phone-launch"],
    "app/play/friends.css": [".friend-panel .friend-start-dock"],
    "app/forge/card-forge.css": [".forge-gold-actions"],
    "app/replay/replay-page.css": [".replay-transport"],
  };
  for (const [path, selectors] of Object.entries(pinned)) {
    const css = read(path);
    for (const selector of selectors) {
      // The rule whose whole selector is this one (a longer selector that ends the same, such as a phone screen's
      // unpinned launch row, is another rule).
      const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const at = [...css.matchAll(new RegExp(`(?:^|[\\n{};])\\s*${escaped} \\{`, "g"))].map((match) => match.index + match[0].indexOf(selector)).pop() ?? -1;
      assert.ok(at >= 0, `${path}: ${selector}`);
      // A row that pads its own collar sits that much lower, so its button still rides at the one bottom.
      assert.match(css.slice(at, css.indexOf("}", at)), /bottom: (?:var\(--pf-pinned-bottom\)|calc\(var\(--pf-pinned-bottom\) - var\(--pf-pinned-collar\)\))/, `${path}: ${selector}`);
    }
  }
  assert.doesNotMatch(read("app/ui/globals.css"), /\.pf-pinned-cta \{[^}]*82px/);
  assert.doesNotMatch(read("app/play/play-stepper.css"), /bottom: 84px/);
  assert.match(read("app/story/story.css"), /\.saga-sheet-actions\.is-docked \{ bottom: calc\(var\(--saga-chrome-bottom\) \+ var\(--pf-fab-rise, 0px\)\); \}/);
});

test("Fight a Friend: pinned in landscape too, one-line phone hero, Player 1 is the Field Agent", () => {
  const css = read("app/play/friends.css");
  assert.match(css, /@media \(max-width: 760px\), \(max-height: 500px\) and \(orientation: landscape\) \{\s*\.friend-panel \.friend-start-dock \{ position: sticky;/);
  // The one-line hero is every hub's now (W2-02, tests/shell/compact-heroes.test.mjs).
  assert.match(read("app/ui/globals.css"), /\.page-hero-intro:not\(\.is-open\):has\(\+ \.page-hero-more\) \{ display: -webkit-box; -webkit-line-clamp: 1;/);
  // The pass-and-play slip lives in its own panel: Player 1 is the Field Agent; Player 2 starts empty, with "Player 2" as its placeholder (P2-07).
  const page = read("app/play/pass-and-play-panel.tsx");
  assert.match(page, /names: \[readUserPreferences\(\)\.displayName, ""\]/);
  assert.match(page, /placeholder="Player 2"/);
  assert.match(page, /<div className="friend-start-dock"><button type="button" className="bout-fight friend-start"/);
});

test("Fundamentals: one Take the exam per screen, docked; no shortcut button", () => {
  assert.doesNotMatch(read("app/learn/fundamentals-page.tsx"), /exam-shortcut/);
  assert.doesNotMatch(read("app/learn/fundamentals.css"), /exam-shortcut/);
  // Pinned in the exhibit, or on a phone screen the screen's action row: one button either way.
  const page = read("app/learn/fundamentals-page.tsx");
  assert.match(page, /<div className=\{`exhibit-action\$\{actionInto \? "" : " pf-pinned-cta"\}`\}>/);
  assert.match(page, /\{actionInto \? createPortal\(action, actionInto\) : action\}/);
  assert.equal(page.match(/Take the exam/g)?.length, 1);
});
