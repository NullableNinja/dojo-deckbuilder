// Phone screens (mobile app-feel #1, app/ui/pf-screen.tsx): one task per screen on a phone held upright. A head, a
// body that is the only thing that scrolls, and the action in a row of its own. Case Files and the Pack Counter are the
// pilot; every page scroll goes through app/ui/page-scroll.ts so a route can become a screen without its code knowing.
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const read = (path) => readFileSync(path, "utf8");
const sources = (dir) => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? (path === join("app", "mat") ? [] : sources(path)) : /\.(ts|tsx)$/.test(path) ? [path] : [];
});

test("a screen is head | body | action on phones held upright, and lays its children out as before elsewhere", () => {
  const tsx = read("app/ui/pf-screen.tsx"), css = read("app/ui/pf-screen.css");
  assert.match(tsx, /export const PF_SCREEN_QUERY = "\(max-width: 760px\) and \(min-height: 501px\)";/);
  assert.match(css, /\.pf-screen, \.pf-screen-head, \.pf-screen-body, \.pf-screen-action \{ display: contents; \}/, "wider screens and short landscape keep their layout");
  assert.match(css, /@media \(max-width: 760px\) and \(min-height: 501px\) \{/);
  assert.match(css, /\.pf-screen \{ display: grid; grid-template-rows: auto minmax\(0, 1fr\) auto;[^}]*height: var\(--pf-screen-height\);/);
  assert.match(css, /\.pf-screen-head \{ grid-row: 1; \}/);
  assert.match(css, /\.pf-screen-body \{ grid-row: 2; min-height: 0; overflow-y: auto; overscroll-behavior: contain;/, "only the body scrolls");
  assert.match(css, /\.pf-screen-action \{ grid-row: 3; \}/, "a screen without a head still gives the body the stretching row");
  assert.match(tsx, /element\.style\.setProperty\("--pf-screen-height", `\$\{height\}px`\)/, "the screen measures the room it has");
});

test("every page scroll off the mat goes through page-scroll.ts", () => {
  const direct = sources("app").filter((file) => file !== join("app", "ui", "page-scroll.ts"))
    .filter((file) => /window\.scroll(To|By)\(|window\.(scrollY|pageYOffset)\b/.test(read(file)));
  assert.deepEqual(direct, []);
  assert.match(read("app/ui/term.tsx"), /addEventListener\("scroll", measure, \{ capture: true, passive: true \}\)/, "a screen body's scroll moves an open term slip too");
  assert.match(read("app/ui/term.tsx"), /removeEventListener\("scroll", measure, \{ capture: true \}\)/);
});

test("Case Files and the Pack Counter are screens on a phone: hero in the body, the action in its row", () => {
  const cases = read("app/play/cases-page.tsx");
  assert.match(cases, /<PfScreen head=\{head\} action=\{fight\}><BossLineup file=\{file\} compact=\{compact\} \/>\{runBrief\}\{details\}<\/PfScreen>/);
  assert.match(cases, /className=\{`bout-fight\$\{screen \? "" : " pf-pinned-cta"\}`\}/, "never pinned on a screen");
  const counter = read("app/collection/pack-counter.tsx");
  assert.match(counter, /\{screen \? <PfScreen action=\{<OpenButton action=\{action\} onAct=\{act\} \/>\}>\{body\}<\/PfScreen> : body\}/);
  assert.match(read("app/collection/collection-page.tsx"), /<PackCounter [^>]*after=\{<>/, "what the tab shows under the counter scrolls in the screen's body");
});

test("shell:check keeps every phone screen whole", () => {
  const check = read("scripts/check/phone-screens.mjs");
  assert.match(check, /export const SCREEN_PAGES = \["#cases", "#collection"\];/);
  assert.match(check, /export const SCREEN_SIZES = \[\[320, 700\], \[360, 800\], \[390, 844\], \[412, 915\]\];/);
  assert.match(read("scripts/check/shell-check.mjs"), /phoneScreens = await checkPhoneScreens\(browser, server\.base, failures\);/);
});
