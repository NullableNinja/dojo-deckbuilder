// App feel (A): on a phone held upright the Personnel Files' Files tab is one screen (app/career/personnel-files-tab.tsx).
// The roster count and the finder head it, the drawer scrolls in the body as a two-column grid, there is no action row,
// and the page hero steps aside (its title stays for screen readers). A dossier opens over the screen, so Back finds the
// drawer where it was. scripts/check/phone-screens.mjs measures #personnel in a browser.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const tab = read("app/career/personnel-files-tab.tsx");
const page = read("app/career/personnel-page.tsx");
const css = read("app/career/personnel-screen.css").replace(/\/\*[\s\S]*?\*\//g, "");

test("the Files tab is a screen only where screens are; wider screens keep the page's flow", () => {
  assert.match(tab, /const screen = usePfScreen\(\);/);
  assert.match(tab, /if \(!screen\) return <>\{finder\}\{drawer\}<\/>;/);
  assert.match(tab, /return <PfScreen className="personnel-screen" head=\{head\}>\{drawer\}<\/PfScreen>;/, "no action row: a folder is the action");
  assert.match(page, /\{tab === "files" && <PersonnelFilesTab /);
});

test("the head carries the roster count (matches while searching) and the finder", () => {
  assert.match(tab, /\{searchTerm \? `\$\{visible\.length\} of \$\{fighters\.length\}` : fighters\.length\} files/);
  assert.match(tab, /const head = <>\n\s*<p className="personnel-screen-count"[^\n]*\n\s*\{finder\}/);
  assert.match(css, /\.personnel-finder > \[role="status"\] \{ position: absolute; width: 1px;/, "the finder's count stays a status for screen readers");
});

test("the hero steps aside only on the Files screen, and its title stays in the page", () => {
  assert.match(page, /const filesScreen = usePfScreen\(\) && tab === "files";/);
  assert.match(css, /\.personnel-page\.is-files-screen > \.page-hero \{ position: absolute; width: 1px; height: 1px;[^}]*clip-path: inset\(50%\);/);
  assert.doesNotMatch(css, /\.page-hero \{[^}]*display: none/);
  // A clipped hero must hold nothing focusable: its "How it works" toggle would be an invisible tab stop (#481 review).
  assert.match(page, /\{!filesScreen && <HeroIntro>/, "no intro toggle while the hero is clipped");
});

test("in the screen the drawer is a two-column grid the body scrolls, not a sideways strip", () => {
  assert.match(css, /\.personnel-screen \.personnel-cabinet\.roster-strip \{ grid-auto-flow: row;[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);[^}]*overflow: visible; \}/);
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgb\(/i, "tokens only, so light and dark are the same rules");
});

test("phone-screens checks a screen with no action row for its scroll alone", () => {
  const check = read("scripts/check/phone-screens.mjs");
  assert.match(check, /\{ hash: "#personnel" \},/);
  assert.match(check, /if \(fit\.noAction\) \{ if \(!fit\.reachesEnd\) failures\.push/);
});
