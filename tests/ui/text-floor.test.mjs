// Readable text off the game mat never drops under 12px (mobile re-score #8). Home, Play, Case Files and Story size
// their smallest labels from one token, --pf-text-floor (app/ui/globals.css). A card face's read version (210px and
// up: the Library, the card of the day, a card's detail) is text to read and keeps the floor too; its small versions
// are drawn to scale (a Library tile keeps 12px through its own tile rules), and the mat (app/mat) has its own HUD rules.
// A fighter's face is the item itself at every size (a pick, a roster, the Play setup side card), so all of it keeps it.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(path, "utf8");
const FILES = ["app/home/home-strip.css", "app/home/home-folder.css", "app/home/office-pool.css", "app/play/play-phone.css", "app/play/play-setup-steps.css", "app/play/play-setup.css", "app/play/play-stepper.css", "app/play/boss-run-brief.css", "app/play/cases.css", "app/story/story.css",
  // The app-feel routes (Fight a Friend, the Daily Bout, the Job Board, the Quarterly Review, the Gold Stars workshop) and the fighter chip they share.
  "app/ui/fighter-picker-chip.css", "app/today/daily-bout.css", "app/today/daily-week-page.css", "app/today/job-board.css", "app/forge/workshop.css",
  // The bout reel, in its pop-up, in the page and on its payoff (UX desk, PR 690): its chips and stickers included.
  "app/mat/bout-reel-dialog.css", "app/mat/reel-payoff.css",
  // The Corporate Ladder, every stylesheet: the run view, the map, the chain, the stops, the orders, hiring.
  ...readdirSync("app/ladder", { recursive: true }).filter((name) => String(name).endsWith(".css")).map((name) => `app/ladder/${name}`)];

test("one token sets the 12px text floor", () => {
  assert.match(read("app/ui/globals.css"), /--pf-text-floor: 12px;/);
});

test("Home, Play, Case Files, Story, the app-feel routes, the bout reel and the Ladder keep their text at or above the floor", () => {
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

/** The rule blocks of app/cards/card-face-standard.css that only a read card (210px and up) uses. */
function readVersionBlocks(css) {
  const blocks = [];
  for (const match of css.matchAll(/@container pf-face \(width >= (\d+)px\) \{/g)) {
    if (Number(match[1]) < 210) continue;
    let depth = 0, end = match.index;
    for (let at = match.index; at < css.length; at += 1) {
      if (css[at] === "{") depth += 1;
      else if (css[at] === "}" && --depth === 0) { end = at; break; }
    }
    blocks.push(css.slice(match.index, end + 1));
  }
  return blocks;
}

test("a read card face keeps every word at the floor, from the token: sizes, the rail and spine words, flavor and ID", () => {
  const css = read("app/cards/card-face-standard.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const blocks = readVersionBlocks(css);
  assert.ok(blocks.length >= 4, "the read sizes, the read version, the 300px extras and the prints");
  for (const block of blocks) {
    for (const declaration of block.match(/(?:\bfont(?:-size)?|--label|--word)\s*:[^;}]*/g) ?? []) {
      for (const [, size] of declaration.matchAll(/(?<![\d.])(\d+(?:\.\d+)?)px/g)) {
        if (declaration.startsWith("font:") && !new RegExp(`${size}px\\s*(/|var\\(|[a-z"'])`).test(declaration)) continue;
        if (/clamp\(|max\(/.test(declaration) && !new RegExp(`(clamp|max)\\(${size}px`).test(declaration)) continue; // a cap, not a floor
        assert.ok(Number(size) >= 12, `card-face-standard.css (read version): ${declaration.trim()}`);
      }
    }
  }
  const sizes = blocks.find((block) => block.includes(".sf-card {"));
  assert.match(sizes, /--label: var\(--pf-text-floor\);[^}]*--word: var\(--pf-text-floor\);/, "the rail and spine words from the token");
  assert.match(css, /\.sf-flavor \{ display: block; font-size: max\(var\(--pf-text-floor\), 3\.4cqw\); \}/);
  assert.match(css, /\.sf-id \{ display: inline; font-size: var\(--pf-text-floor\); \}/);
  assert.match(css, /\.sf-price-other i, \.pf-face\[data-face="standard"\] \.sf-art :is\(\.pf-face-stamp, \.pf-face-forged, \.pf-face-wip\) \{ font-size: var\(--pf-text-floor\); \}/);
});

test("a fighter's face keeps the floor at every size: its name, spine and crest words, stat labels and ability line", () => {
  const css = read("app/cards/character-card.css").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(css, /\.cf-card \{\n[^}]*--name: var\(--pf-text-floor\); --word: var\(--pf-text-floor\);/, "the pip's name and spine word from the token");
  assert.doesNotMatch(css, /--(name|word): (\d|1[01])(\.\d+)?px/, "no version sets a name or word under 12px");
  assert.match(css, /\.cf-stats dt \{[^}]*font-size: var\(--pf-text-floor\);/, "ATK / DEF / SPEED");
  assert.match(css, /\.cf-summary \{[^}]*font-size: var\(--pf-text-floor\);/, "the ability in one line");
  assert.match(css, /\.cf-ability p \{ margin: 0; font-size: clamp\(var\(--pf-text-floor\), 4cqw, 14px\);/);
  // Every font size in the sheet: a px value is a size unless it is an offset ("- 1px") or a cap (a clamp's or max's later value).
  for (const declaration of css.match(/\bfont(?:-size)?\s*:[^;}]*/g) ?? []) {
    for (const match of declaration.matchAll(/(?<![\d.])(\d+(?:\.\d+)?)px/g)) {
      const before = declaration.slice(0, match.index);
      if (/[-+*]\s*$/.test(before)) continue;
      if (/(clamp|max)\([^)]*,\s*$/.test(before)) continue;
      if (declaration.startsWith("font:") && !/(\/|var\(|[a-z"'])/.test(declaration.slice(match.index + match[0].length).trimStart().charAt(0) || "x")) continue;
      assert.ok(Number(match[1]) >= 12, `character-card.css: ${declaration.trim()}`);
    }
  }
});

