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

test("a screen is head | body | action on phones, upright or on their side, and lays its children out as before elsewhere", () => {
  const tsx = read("app/ui/pf-screen.tsx"), css = read("app/ui/pf-screen.css");
  assert.match(tsx, /export const PF_SCREEN_QUERY = "\(max-width: 760px\) and \(min-height: 501px\), \(max-width: 1099px\) and \(max-height: 500px\) and \(orientation: landscape\)";/, "a phone on its side is a screen too");
  assert.match(tsx, /data-screen=\{active \? "" : undefined\}/, "the screen marks itself, so CSS never copies the query");
  assert.doesNotMatch(css, /max-width: 760px/, "no copy of the query in the screen's own sheet");
  assert.match(css, /\.pf-screen, \.pf-screen-head, \.pf-screen-body, \.pf-screen-action \{ display: contents; \}/, "tablets and desktops keep their layout");
  assert.match(css, /\.pf-screen\[data-screen\] \{ display: grid; grid-template-rows: auto minmax\(0, 1fr\) auto;[^}]*height: var\(--pf-screen-height\);/);
  assert.match(css, /\.pf-screen\[data-screen\] > \.pf-screen-head \{ grid-row: 1; \}/);
  assert.match(css, /\.pf-screen\[data-screen\] > \.pf-screen-body \{ grid-row: 2; min-height: 0; overflow-y: auto; overscroll-behavior: contain;/, "only the body scrolls");
  assert.match(css, /\.pf-screen\[data-screen\] > \.pf-screen-action \{ grid-row: 3; \}/, "a screen without a head still gives the body the stretching row");
  assert.match(tsx, /element\.style\.setProperty\("--pf-screen-height", `\$\{height\}px`\)/, "the screen measures the room it has");
  assert.match(tsx, /element\.style\.removeProperty\("--pf-screen-height"\);\n\s*delete element\.dataset\.fit;\n\s*element\.dataset\.measuring = "";/, "it measures at its content's height, so it grows back when the window does");
  assert.match(css, /\.pf-screen\[data-screen\]\[data-measuring\] > \.pf-screen-body \{ container-type: normal; min-height: 100vh; \}/, "a body still loading measures at least the window, so no frame's min-height gap reads as room below");
  assert.match(css, /container: pf-screen-body \/ size;/, "a hero sizes itself from the body's own room (cqh)");
});

test("a screen too short to fit falls back to the page flow with its action pinned, so the action is always on screen", () => {
  const tsx = read("app/ui/pf-screen.tsx"), css = read("app/ui/pf-screen.css");
  assert.match(tsx, /const MIN_BODY = 140, MIN_BODY_SIDEWAYS = 96;/, "a phone on its side has less height to share");
  assert.match(tsx, /if \(height - fixed < minBody\(\)\) element\.dataset\.fit = "flow";/);
  assert.match(css, /\.pf-screen\[data-screen\]\[data-fit="flow"\] > \.pf-screen-action \{ position: sticky; bottom: var\(--pf-pinned-bottom\); z-index: 5;/);
  assert.match(css, /\.pf-screen\[data-screen\]\[data-fit="flow"\] > \.pf-screen-body \{ display: grid; overflow: visible; container-type: normal; \}/);
});

test("a phone on its side gets a compact screen: the head's parts share a line, tight gaps, a whole 44px action row", () => {
  const css = read("app/ui/pf-screen.css");
  const side = css.slice(css.indexOf("@media (orientation: landscape) and (max-height: 500px)"));
  assert.match(side, /\.pf-screen\[data-screen\] \{ --pf-screen-gap: 6px; \}/);
  assert.match(side, /\.pf-screen\[data-screen\] > \.pf-screen-head \{ display: flex; flex-wrap: wrap; align-items: center; column-gap: 12px; \}/, "a title beside its tabs or its count");
  assert.match(side, /\.pf-screen\[data-screen\] > \.pf-screen-action :is\(button, a, \.button\) \{ min-height: 44px; \}/);
});

test("Back finds a screen's body where it was; a new visit starts at the top", () => {
  const tsx = read("app/ui/pf-screen.tsx");
  assert.match(tsx, /const SCROLL_STATE = "entry:pfScreenScroll";/);
  assert.match(tsx, /window\.history\.replaceState\(\{ \.\.\.\(window\.history\.state \?\? \{\}\), \[SCROLL_STATE\]: element\.scrollTop \}/, "kept on the history entry, beside the overlay marks");
  assert.match(tsx, /if \(restoring\) return;/, "an early 0 while restoring never overwrites the entry");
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
  assert.match(cases, /const compact = useMediaQuery\("\(max-width: 860px\), \(max-width: 1099px\) and \(max-height: 500px\) and \(orientation: landscape\)"\);/, "a phone on its side is compact at any width, so its briefing is a screen");
  assert.match(cases, /className=\{`bout-fight\$\{screen \? "" : " pf-pinned-cta"\}`\}/, "never pinned on a screen");
  const casesCss = read("app/play/cases.css");
  assert.match(cases, /const screen = usePfScreen\(\) && compact && upright;/, "a phone on its side keeps the two-column briefing: the screen has no room there");
  assert.match(cases, /className=\{`cases-panel\$\{compact \? " is-compact" : ""\}`\}/, "the panel carries the compact mark its layout switches on");
  assert.match(casesCss, /^:where\(\.cases-panel\.is-compact\) \{$/m, "the compact styles key on that mark, so a phone on its side gets them with the layout");
  assert.doesNotMatch(casesCss, /@media \(max-width: 860px\)/, "no second, width-only switch for the compact styles");
  assert.match(casesCss, /\.case-briefing\.is-screen \.case-preview-art \{ height: clamp\(96px, 52cqh, 268px\); \}/);
  assert.match(casesCss, /\.cases-panel:has\(\.case-briefing\.is-screen\) \.cases-panel__tally \{ display: flex;/, "the closed tally stays, on one line");
  assert.doesNotMatch(casesCss, /\.cases-panel:has\(\.case-briefing\.is-screen\) :is\(\.cases-panel__head, /, "the head itself is not hidden");
  const counter = read("app/collection/pack-counter.tsx");
  assert.match(counter, /<PfScreen action=\{screen \? <OpenButton action=\{action\} onAct=\{act\} \/> : undefined\}>\{body\}<\/PfScreen>/, "one tree in both layouts");
  assert.match(read("app/collection/collection-page.tsx"), /<PackCounter [^>]*after=\{<>/, "what the tab shows under the counter scrolls in the screen's body");
  assert.match(read("app/collection/pack-counter.css"), /@media \(max-width: 700px\), \(max-width: 760px\) and \(min-height: 501px\) \{\n\s*\.pack-counter-hero \{ container-type: inline-size; grid-template-columns: minmax\(0, 1fr\);/, "one column wherever the counter is a screen (701–760px too)");
});

test("shell:check keeps every phone screen whole", () => {
  const check = read("scripts/check/phone-screens.mjs");
  assert.match(check, /\{ hash: "#home" \},\n\s*\/\/ On its side Boss Blitz keeps its two-column briefing: the screen has no room there\.\n\s*\{ hash: "#cases", sideways: false \},\n\s*\{ hash: "#collection" \},\n\s*\{ hash: "#collection\/cards" \},\n\s*\{ hash: "#collection\/wardrobe" \},\n\s*\{ hash: "#collection\/supply" \},\n\s*\{ hash: "#collection\/record" \},\n\s*\{ hash: "#collection\/unlocks" \},\n\s*\{ hash: "#ladder" \},\n\s*\{ hash: "#forge" \},\n\s*\{ hash: "#forge\/fighter" \},\n\s*\{ hash: "#forge\/improve" \},\n\s*\{ hash: "#forge\/binder" \},\n\s*\{ hash: "#forge\/recipes" \},\n\s*\{ hash: "#play" \},\n\s*\{ hash: "#play\/friend" \},\n\s*\{ hash: "#today\/daily", clock: "2026-12-22T10:00:00" \},\n\s*\{ hash: "#cards" \},\n\s*\{ hash: "#quickstart" \},\n\s*\{ hash: "#today\/schedule", clock: "2026-12-22T10:00:00" \},\n\s*\{ hash: "#today\/review" \},\n\s*\{ hash: "#today\/jobs" \},\n\s*\{ hash: "#settings\/play" \},\n\s*\{ hash: "#manual" \},\n\s*\{ hash: "#personnel" \},\n\s*\{ hash: "#today", clock: "2026-12-22T10:00:00" \},\n\s*\{ hash: "#today", clock: "2026-12-26T10:00:00", screen: false \},\n\s*\/\/ The Learn group: each page is one screen, the whole page scrolling in its body\.\n\s*\{ hash: "#learn" \},\n\s*\{ hash: "#fundamentals" \},\n\s*\{ hash: "#fundamentals\/practice" \},\n\s*\{ hash: "#rules" \},/, "Today on a weekday is a screen, on a Saturday (Night Shift) it is not");
  assert.match(check, /await page\.clock\.setFixedTime\(clock \? new Date\(clock\) : new Date\(\)\);/);
  assert.match(check, /export const SCREEN_SIZES = \[\[320, 568\], \[375, 553\], \[360, 640\], \[390, 664\], \[320, 700\], \[360, 800\], \[390, 844\], \[412, 915\], \[844, 390\], \[915, 412\]\];/, "short phones with their browser bars too, and phones on their side");
  assert.match(check, /if \(!fit\.flow && fit\.pageScroll > 8\)/);
  assert.match(check, /return checked \+ await checkTurnBeforeLoad\(browser, base, save, failures\);/, "Home's folder still loads after a turn");
  assert.match(check, /if \(!fit\.flow\) roomBelow\.record\(/, "a fixed screen stretches with the phone: the same room above the bar at every size");
  assert.match(check, /if \(fit\.noAction\) \{ if \(!fit\.reachesEnd\) failures\.push/, "a screen with no action row is checked for its scroll");
  assert.match(read("scripts/check/shell-check.mjs"), /if \(runs\("pages"\)\) phoneScreens = await timed\("phone screens", \(\) => checkPhoneScreens\(browser, server\.base, failures\)\);/);
});
