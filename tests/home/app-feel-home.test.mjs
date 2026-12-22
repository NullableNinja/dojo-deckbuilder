// App feel on Home (owner, Dec 21: "it feels like a webpage"): Card of the Day is one card with one action (H2), the app
// bar names the game (H3), the other modes are tiles that press like paper (H4), and Today's work and the folder use
// app controls whose focus shows in both themes (H5).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { GAME_NAME, pageLabel, pageShortLabel } from "../../app/shell/site-navigation.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const globals = read("app/ui/globals.css");

/** A token's declaration in one block: light (`:root {`) or dark (`:root[data-theme="dark"] {`). */
function declared(name, block) {
  const start = globals.indexOf(block === "dark" ? ':root[data-theme="dark"] {' : ":root {");
  return new RegExp(`${name}: ([^;]+);`).exec(globals.slice(start, globals.indexOf("\n  }", start)))?.[1].trim();
}
/** A token's colour in a theme: dark overrides light, and a var() is followed in the same theme. */
function token(name, theme) {
  const value = (theme === "dark" ? declared(name, "dark") : undefined) ?? declared(name, "light");
  return value?.startsWith("var(") ? token(value.slice(4, -1), theme) : value;
}
const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255).map((c) => (c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4));
  return .2126 * r + .7152 * g + .0722 * b;
};
const contrast = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + .05) / (lo + .05); };

test("H5: the chosen segment's focus ring stands out from its fill in light and in dark", () => {
  const folder = read("app/home/home-folder.css");
  const ring = /\.home-folder-tabs \.page-tabs button\.is-on:focus-visible \{ outline: 3px solid var\((--[\w-]+)\);/.exec(folder)?.[1];
  assert.ok(ring, "the chosen segment has its own ring");
  const fill = /\.home-folder-tabs \.page-tabs button\.is-on \{[^}]*background: var\((--[\w-]+)\);/.exec(folder)?.[1];
  for (const theme of ["light", "dark"]) {
    const ratio = contrast(token(ring, theme), token(fill, theme));
    assert.ok(ratio >= 3, `${theme}: ring ${token(ring, theme)} on fill ${token(fill, theme)} is ${ratio.toFixed(2)}:1, under 3:1`);
  }
});

test("H3: the app bar on Home names the game; every page keeps its own short name", () => {
  assert.equal(GAME_NAME, "Dojo Deckbuilder");
  assert.equal(pageShortLabel("home"), pageLabel("home"), "short stays the same name, shorter");
  assert.match(read("app/shell/shell-top.tsx"), /route\.page === "home" \? GAME_NAME : pageShortLabel\(route\.page\)/);
});

test("H4: each tile's name is its mode alone (the portrait is decoration), and it presses like paper", () => {
  const home = read("app/home/mobile-dojo-home.tsx");
  const tile = home.slice(home.indexOf("function ModeTile("), home.indexOf("function MoreWaysToPlay("));
  assert.match(tile, /<span className="mobile-dojo-tile-art" aria-hidden="true">/);
  assert.match(tile, /<img [^>]*alt=""/);
  assert.match(tile, /<b>\{label\}<\/b>/);
  const labels = [...home.matchAll(/\{ route: \{ page: "[a-z]+" \}, label: "([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(labels, ["Boss Blitz Cases", "Quick Duel", "Corporate Ladder", "Fight a Friend"]);
  assert.doesNotMatch(home.slice(home.indexOf('<nav className="mobile-dojo-files"')), /→/, "no arrow links");
  const press = globals.slice(globals.indexOf("App feel #5"));
  assert.match(press, /:is\(button, a\.button, \.button, \.mobile-dojo-tile,/, "the shared paper press");
  assert.match(press, /a:not\(\.button, \.mobile-dojo-tile,/, "not the link fade");
  assert.match(read("app/home/mobile-dojo-home.css"), /@media \(hover: hover\) \{ \.mobile-dojo-tile:hover/);
});

test("H2: the phone card drops the rules paragraph, keeps one action, and its goals are flat facts", () => {
  assert.match(read("app/today/daily-challenge-ui.tsx"), /\{!compact && <p>/);
  assert.match(read("app/home/home-card-of-the-day.tsx"), /compact=\{inFolder\}/);
  assert.match(read("app/home/home-folder.tsx"), /<HomeCardOfTheDay inFolder \/>/, "no Library button: a phone has the CARDS tab");
  const goals = /\.daily-challenge\.is-compact \.daily-goals li \{([^}]*)\}/.exec(read("app/today/daily-challenge.css"))?.[1] ?? "";
  assert.match(goals, /border: 0;/);
  assert.match(goals, /background: var\(--pf-surface-dim\);/);
});

test("H5: a lone view's label is for sight only, so a screen reader hears \"Card of the day\" once", () => {
  const folder = read("app/home/home-folder.tsx");
  const lone = folder.slice(folder.indexOf("if (tabs.length === 1)"), folder.indexOf("</section>;", folder.indexOf("if (tabs.length === 1)")));
  assert.match(lone, /<p className="home-folder-label" aria-hidden="true">/);
  assert.match(read("app/home/home-card-of-the-day.tsx"), /<span className="sr-only">Card of the day: <\/span>/, "the card's own heading names it");
});

test("H5: Today's work is a small section label with no rule after it", () => {
  const work = read("app/home/home-work.css");
  assert.doesNotMatch(work, /\.home-work h2::after/);
  assert.match(work, /\.home-work h2 \{[^}]*font: 700 14px\/1\.1 var\(--pf-label\);/);
});
