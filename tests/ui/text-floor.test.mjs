// Readable text off the game mat never drops under 12px (mobile re-score #8). Home, Play, Case Files and Story size
// their smallest labels from one token, --pf-text-floor (app/ui/globals.css). Card faces are drawn to scale and the
// mat (app/mat) has its own HUD rules, so neither is pinned here.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(path, "utf8");
const FILES = ["app/home/home-strip.css", "app/home/home-folder.css", "app/home/office-pool.css", "app/play/play-phone.css", "app/play/play-setup-steps.css", "app/play/play-setup.css", "app/play/play-stepper.css", "app/play/boss-run-brief.css", "app/play/cases.css", "app/story/story.css",
  // The app-feel routes (Fight a Friend, the Daily Bout, the Job Board, the Quarterly Review, the Gold Stars workshop) and the fighter chip they share.
  "app/ui/fighter-picker-chip.css", "app/today/daily-bout.css", "app/today/daily-week-page.css", "app/today/job-board.css", "app/forge/workshop.css",
  // The Corporate Ladder, every stylesheet: the run view, the map, the chain, the stops, the orders, hiring.
  ...readdirSync("app/ladder", { recursive: true }).filter((name) => String(name).endsWith(".css")).map((name) => `app/ladder/${name}`)];

test("one token sets the 12px text floor", () => {
  assert.match(read("app/ui/globals.css"), /--pf-text-floor: 12px;/);
});

test("Home, Play, Case Files, Story, the app-feel routes and the Ladder keep their text at or above the floor", () => {
  for (const file of FILES) {
    const css = read(file).replace(/\/\*[\s\S]*?\*\//g, "");
    for (const declaration of css.match(/\bfont(-size)?\s*:[^;}]*/g) ?? []) {
      for (const [, size] of declaration.matchAll(/(?<![\d.])(\d+(?:\.\d+)?)px/g)) {
        if (declaration.startsWith("font:") && !new RegExp(`${size}px\\s*(/|var\\(|[a-z"'])`).test(declaration)) continue;
        assert.ok(Number(size) >= 12, `${file}: ${declaration.trim()}`);
      }
    }
  }
});

test("the shared pieces read at the floor: hero tallies, the folder's page count, recipe prices", () => {
  const globals = read("app/ui/globals.css");
  assert.match(globals, /\.page-hero-tally span \{ color: var\(--pf-ink-soft\); font: 700 var\(--pf-text-floor\)\/1\.2 var\(--pf-mono\);/);
  assert.match(globals, /\.page-tabs-count \{ min-width: 56px; color: var\(--pf-ink-soft\); font: 700 var\(--pf-text-floor\)\/1 var\(--pf-mono\);/);
  assert.match(globals, /\.page-tabs-shell\.is-sticky \.page-tabs-count \{[^}]*font-size: var\(--pf-text-floor\);/);
  assert.match(globals, /\.brand em \{ color: var\(--pf-brass-on-ink\); font-size: var\(--pf-text-floor\);/, "the footer wordmark");
  assert.match(globals, /\.footer-inner > span \{ color: var\(--pf-brass-on-ink\); font-family: var\(--pf-mono\); font-size: var\(--pf-text-floor\);/, "the footer's filing line");
  assert.match(globals, /\.settings-control > span \{ color: var\(--pf-action\); font-family: var\(--pf-mono\); font-size: var\(--pf-text-floor\);/, "Settings' control labels (Mode to download, the offline status)");
  assert.match(read("app/learn/field-manual-page.css"), /\.manual-fold > summary small \{ margin-left: auto; color: var\(--pf-ink-soft\); font: 700 var\(--pf-text-floor\)\/1\.2 var\(--pf-mono\);/, "the Field Manual's entry counts");
  assert.match(read("app/mat/choice-dialog.css"), /\.qd-choice__auto small \{ color: var\(--pf-ink-soft\); font-size: var\(--pf-text-floor\);/, "the mat sheets' Let Auto play note");
  assert.match(read("app/mat/choice-dialog.css"), /\.qd-choice kbd \{[^}]*font-size: var\(--pf-text-floor\);/, "the decision sheet's 1/2/3 key hints");
  assert.match(read("app/mat/bout-reel-dialog.css"), /\.reel-status dt \{ color: var\(--pf-brass-on-ink\); font: 800 var\(--pf-text-floor\)\/1\.3 var\(--pf-label\);/, "the bout reel's status labels (Round, HP, Belt, Momentum, Location)");
  assert.match(read("app/forge/card-forge.css"), /\.forge-recipe-price small \{ font: 800 var\(--pf-text-floor\)\/1\.2 var\(--pf-mono\);/);
});

test("a card face drawn to be read (210px and up) has no text under the floor; a small face is a picture, labelled beside", () => {
  const fighter = read("app/cards/character-card.css"), standard = read("app/cards/card-face-standard.css");
  assert.match(fighter, /\.cf-tagline \{ -webkit-line-clamp: 2; font-size: max\(var\(--pf-text-floor\), 3\.6cqw\); \}/);
  assert.match(fighter, /\.cf-ability p \{ font-size: clamp\(var\(--pf-text-floor\), 4cqw, 14px\); \}/);
  assert.match(fighter, /\.cf-stats dt \{ font-size: max\(var\(--pf-text-floor\), 3\.4cqw\); \}/);
  assert.match(fighter, /\.cf-stats dt \{ font-size: var\(--pf-text-floor\); \}/, "the 210-300px read card too");
  assert.match(standard, /--label: var\(--pf-text-floor\);/);
  assert.match(standard, /\.sf-rules h4, \.sf-focus small, \.sf-price small \{ font-size: var\(--pf-text-floor\); \}/);
  const ticket = read("app/play/play-phone.tsx");
  assert.match(ticket, /<div className="play-ticket-phone__art">/, "the small card keeps its own accessible name: it reads the whole card, every power");
  assert.match(ticket, /<span className="play-ticket-phone__stats" aria-hidden="true">\{characterStats\(/, "its stats are shown beside it at the floor (and not read twice)");
});
