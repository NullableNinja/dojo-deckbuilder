// App feel (A): on a phone held upright Settings' open tab is one screen (app/shell/settings-screen.tsx). The "saved"
// strip and the folder tabs stay above it, the tab's rows scroll in the body, and there is no action row (each row opens
// its own sheet, over the screen). scripts/check/phone-screens.mjs measures #settings/play in a browser.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const screen = read("app/shell/settings-screen.tsx");
const page = read("app/shell/settings-page.tsx");

test("the open tab is a screen where screens are, in one tree with the wider layout, and each tab starts at its top", () => {
  assert.doesNotMatch(screen, /usePfScreen\(\)\) return/, "one tree in both layouts: turning the phone never remounts the rows or an open sheet (#511 review)");
  assert.match(screen, /return <PfScreen key=\{tab\} className="settings-screen">\{children\}<\/PfScreen>;/, "no head and no action row; a new tab is a new screen");
});

test("the screen holds the tab's rows inside the folder tabs, under the page's head", () => {
  assert.match(page, /<SettingsHero savedNotice=\{savedNotice\} \/>\n\n\s*<PageTabs id="settings"[^\n]*\n\s*<SettingsScreen tab=\{tab\}>/);
  assert.match(page, /<\/SettingsScreen>\n\s*<\/PageTabs>/);
  assert.match(page, /function SettingsHero\(\{ savedNotice \}: \{ savedNotice: string \}\) \{\n\s*return <header className="settings-hero paper-stack">/, "the saved status stays in the head, as a live status");
});

test("the screen's rules use tokens only", () => {
  assert.doesNotMatch(read("app/shell/settings-screen.css").replace(/\/\*[\s\S]*?\*\//g, ""), /#[0-9a-f]{3,8}\b|rgb\(/i);
});
