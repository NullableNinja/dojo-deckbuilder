// App feel on Home (owner, Dec 21: "it feels like a webpage"): Card of the Day is one card with one action (H2), the app
// bar names the game (H3), the other modes are tiles (H4), and Today's work and the folder use app controls (H5).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pageShortLabel } from "../../app/shell/site-navigation.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("H2: on a phone the challenge drops its rules paragraph; the goals say it, as chips", () => {
  const brief = read("app/today/daily-challenge-ui.tsx");
  assert.match(brief, /\{!compact && <p>\{challengeBrief\(challenge\)\} \{placementWords\(challenge\.card\)\}<\/p>\}/);
  assert.match(read("app/home/home-card-of-the-day.tsx"), /<ChallengeBrief challenge=\{challenge\} named=\{false\} compact=\{inFolder\} \/>/);
  const css = read("app/today/daily-challenge.css");
  assert.match(css, /\.daily-challenge\.is-compact \.daily-goals \{ display: flex; flex-wrap: wrap;/);
  assert.match(css, /\.daily-challenge\.is-compact \.daily-goals li \{[^}]*border-radius: 999px;/);
});

test("H2: the phone card keeps one action; the Card Library button stays on the stacked Home only", () => {
  const card = read("app/home/home-card-of-the-day.tsx");
  assert.match(card, /\{libraryOpen && onBrowse && <button/);
  assert.match(read("app/home/home-folder.tsx"), /<HomeCardOfTheDay inFolder \/>/);
  assert.match(read("app/shell/companion-app.tsx"), /<HomeCardOfTheDay onBrowse=\{\(\) => goTo\("cards"\)\} \/>/, "wide screens keep it");
});

test("H3: the app bar on Home names the game, not the page", () => {
  assert.equal(pageShortLabel("home"), "Dojo Deckbuilder");
});

test("H4: the other modes are tiles with the Desk's portraits, not arrow links", () => {
  const home = read("app/home/mobile-dojo-home.tsx");
  const nav = home.slice(home.indexOf('<nav className="mobile-dojo-files"'), home.indexOf("</nav>", home.indexOf('<nav className="mobile-dojo-files"')));
  assert.doesNotMatch(nav, /→/);
  for (const [label, place] of [["Boss Blitz Cases", "boss-blitz"], ["Quick Duel", "playtest"], ["Corporate Ladder", "fieldtest"], ["Fight a Friend", "duel"]]) {
    assert.match(nav, new RegExp(`<ModeTile route=\\{[^}]*\\}\\} label="${label}" placeId="${place}" />`));
  }
  const css = read("app/home/mobile-dojo-home.css");
  assert.match(css, /\.mobile-dojo-files \{ display: grid; grid-auto-columns: minmax\(0, 1fr\); grid-auto-flow: column;/, "one row of equal tiles");
  assert.match(css, /\.mobile-dojo-tile \{[^}]*min-height: 44px;/);
});

test("H5: Today's work is a small section label, and the folder's views are a segmented control", () => {
  const work = read("app/home/home-work.css");
  assert.doesNotMatch(work, /\.home-work h2::after/, "no web-page rule after the heading");
  assert.match(work, /\.home-work h2 \{[^}]*font: 700 14px\/1\.1 var\(--pf-label\);/);
  const folder = read("app/home/home-folder.css");
  assert.match(folder, /\.home-folder-tabs \.page-tabs button \{ flex: 1 1 0; min-height: 44px;/, "equal segments, thumb-sized");
  assert.match(folder, /\.home-folder-tabs \.page-tabs button\.is-on \{ color: var\(--pf-on-blue-fill\); background: var\(--pf-blue-fill\); \}/);
});

test("H5: a lone view gets a section label, never a one-segment control", () => {
  const folder = read("app/home/home-folder.tsx");
  assert.match(folder, /if \(tabs\.length === 1\) return <section className="shell home-folder" aria-labelledby="home-folder-title">\n\s*<h2 id="home-folder-title" className="home-folder-label">\{tabs\[0\]\.label\}<\/h2>/);
  assert.match(read("app/home/home-folder.css"), /\.home-folder-label \{[^}]*min-height: 44px;[^}]*font: 700 14px\/1\.1 var\(--pf-label\);/, "the same label as Today's work");
});
