// App feel (A): on a phone the whole Personnel page is one screen (app/career/personnel-page.tsx), never a screen inside a
// screen. On the Files tab (app/career/personnel-files-tab.tsx) the roster count and the finder lead the tab, the drawer
// scrolls in the body as a grid, there is no action row, and the page hero steps aside (its title stays for screen
// readers). A dossier opens over the screen, so Back finds the drawer where it was. scripts/check/phone-screens.mjs
// measures #personnel in a browser.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const tab = read("app/career/personnel-files-tab.tsx");
const page = read("app/career/personnel-page.tsx");
const css = read("app/career/personnel-screen.css").replace(/\/\*[\s\S]*?\*\//g, "");

test("one screen per page: the whole Personnel page is the screen, and the Files tab nests none", () => {
  assert.match(page, /aria-labelledby="personnel-title"><PfScreen>/);
  assert.match(page, /<\/PageTabs>\n\s*<\/PfScreen><\/main>;/);
  assert.doesNotMatch(tab, /<PfScreen/, "a tab inside the page's screen is never a screen of its own");
  // One tree upright, sideways and wide: the wrapper only passes through where the page is not a screen.
  assert.match(tab, /const screen = usePfScreen\(\);/);
  assert.match(tab, /return <div className=\{`personnel-files\$\{screen \? " is-screen" : ""\}`\}>/);
  assert.match(css, /\.personnel-files:not\(\.is-screen\) \{ display: contents; \}/);
  assert.match(page, /\{tab === "files" && <PersonnelFilesTab /);
});

test("on the screen the roster count (matches while searching) and the finder lead the tab", () => {
  assert.match(tab, /\{searchTerm \? `\$\{visible\.length\} of \$\{fighters\.length\}` : fighters\.length\} files/);
  assert.match(tab, /\{screen && <p className="personnel-screen-count"[^\n]*\n\s*\{finder\}\n\s*\{drawer\}/);
  assert.match(css, /\.personnel-finder > \[role="status"\] \{ position: absolute; width: 1px;/, "the finder's count stays a status for screen readers");
});

test("the hero steps aside only on the Files screen, and its title stays in the page", () => {
  assert.match(page, /const filesScreen = usePfScreen\(\) && tab === "files";/);
  assert.match(css, /\.personnel-page\.is-files-screen \.pf-screen-body > \.page-hero \{ position: absolute; width: 1px; height: 1px;[^}]*clip-path: inset\(50%\);/);
  assert.doesNotMatch(css, /\.page-hero \{[^}]*display: none/);
  // A clipped hero must hold nothing focusable: its "How it works" toggle would be an invisible tab stop (#481 review).
  assert.match(page, /\{!filesScreen && <HeroIntro>/, "no intro toggle while the hero is clipped");
});

test("on the screen the drawer is a grid the body scrolls, not a sideways strip: two columns upright, more on its side", () => {
  assert.match(css, /\.personnel-files\.is-screen \.personnel-cabinet\.roster-strip \{ grid-auto-flow: row;[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);[^}]*overflow: visible; \}/);
  assert.match(css, /@media \(orientation: landscape\) \{ \.personnel-files\.is-screen \.personnel-cabinet\.roster-strip \{ grid-template-columns: repeat\(auto-fill, minmax\(150px, 1fr\)\); \} \}/);
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgb\(/i, "tokens only, so light and dark are the same rules");
});

test("phone-screens checks a screen with no action row for its scroll alone", () => {
  const check = read("scripts/check/phone-screens.mjs");
  assert.match(check, /\{ hash: "#personnel" \},/);
  assert.match(check, /if \(fit\.noAction\) \{ if \(!fit\.reachesEnd\) failures\.push/);
});
