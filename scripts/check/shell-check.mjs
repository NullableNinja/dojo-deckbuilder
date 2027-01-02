#!/usr/bin/env node
// The app shell in a real browser (docs/design/nav-shell/plan.md, M3+). Serves the built site with `vite preview`
// and drives Chromium at 320, 390, 820 and 1440 wide, in light and in dark, through the shell's pages:
//   - the top bar's breadcrumb names the tab the bar lights (W2-10);
//   - exactly one bar tab carries aria-current, "page" on a tab's own page and "true" on a deeper page it owns
//     (Play on #play lights Play, never the Ladder);
//   - every shell control is at least 44 x 44 px;
//   - one nav bar at every width, the Thumb Tabs bar along the foot of the screen (desktop too: no left rail);
//   - no page scrolls sideways;
//   - a note (toast) drops in under the top bar, never in the bottom lane over the bar;
//   - the Desk opens from its tab with focus on the open drawer's tab (phones) or its title (desktop), shows a new
//     player no closed mode at all (no sealed tiles, no Card Library), keeps its controls at 44px, and Escape closes
//     it back to the Desk tab; the bar shows a new player Learn in the Cards slot;
//   - on phones (360, 390, 430) the raised PLAY tab is never covered: not by a current tab's chip, not by the open
//     Desk sheet (the owner, Dec 12: "it covers part of the play button"); the new player's one-time "First match?"
//     sheet on #play must show, and is answered "Play normally" before PLAY is sampled (a modal covers PLAY by design);
//   - the Field Agent ID card opens from the badge with focus on its title, keeps 30 Tabs inside, shows Settings
//     without scrolling, and Escape closes it back to the badge; on a phone held upright it is a bottom sheet whose
//     handle (44px+, a pointer target outside the tab and reading order: the × is the keyboard's) closes it by a tap
//     or a drag down, focus back on the badge.
//   - a sheet opened over a bout playing in the live pop-up never shuts the pop-up out (scripts/check/live-bout-over-modal.mjs).
//   - with nothing standing, every card of the phone hand is on screen and in reach, and Orientation's hand step lights
//     a card a tap at its centre stands up (scripts/check/idle-hand.mjs).
//   - held sideways, every card of a hand of 5 or 8 is in reach (idle and with a card standing), Hand list is under the
//     right thumb, and every sheet's answers are on screen without a scroll (scripts/check/sideways-mat.mjs).
//   - a watched reel's payoff beat moves nothing on screen when it plays (scripts/check/reel-payoff-still.mjs).
//   - every term ⓘ is a 44px target that covers no other control, and opens and closes its note with focus kept
//     (scripts/check/term-info-targets.mjs).
//   - moving between pages announces the new page once and strands no focus; no view transition under reduced motion
//     (scripts/check/route-moves.mjs).
//   - a watched Auto bout speaks a few lines, not every hit, and focus is never stranded from one reel to the next
//     (scripts/check/reel-watch.mjs).
//   - a reel's finish row (Carry on, See the report) and the button focus lands on are in view when the reel ends, at
//     every house size and 1180x820, light and dark (scripts/check/reel-finish-check.mjs).
//   - "Not now" on a first-visit card leaves focus on the page's heading, and a Personnel file closed by Back or Escape
//     gives focus back to its folder (scripts/check/route-moves.mjs).
//   - on a tablet or desktop the Acquisition Desk's Market cards keep their printed words clear of each other, each
//     inspect control is a 44px target in its own card, no tile keeps a band of bare paper, and Escape in a card's
//     inspector closes only the inspector (scripts/check/desk-market.mjs).
//   - what a screen reader hears on the Story Auto path: focus and live lines at each stop (scripts/check/sr-path.mjs).
//   - Take over, the Ladder's "Finish it?", pausing a Quarterly Review and a Job Board face-off keep focus off <body>
//     (scripts/check/watched-focus.mjs).
//   - every pop-up any of these flows opens is open, in place and focused on its first painted frame, and the common ones
//     are opened for it at a phone and a desktop size in both themes; a canary proves the trace sees a wrong first frame
//     (scripts/check/dialog-first-frame.mjs).
//
//   npm run build && npm run shell:check   (build and check with the same GITHUB_REPOSITORY, or neither)
//   npm run shell:check -- --base http://localhost:4700/dojo-deckbuilder/   (an already running server)
//   npm run shell:check -- --part reach   (or pages, stand: CI runs the three parts on separate runners, behind one shell-check)
//   PAPER_FU_LOCAL_FONTS=1 npm run shell:check   (this machine's own fonts; by default a local run takes CI's, ci-fonts.mjs)
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { pagesBase } from "../lib/pages-base.mjs";
import { ciFontEnv, fontNotice } from "./ci-fonts.mjs";

import { checkPinnedDocks } from "./pinned-docks.mjs";
import { checkStandingCard } from "./mat-stand.mjs";
import { checkIdleHand } from "./idle-hand.mjs";
import { checkSidewaysMat } from "./sideways-mat.mjs";
import { checkDeskMarket } from "./desk-market.mjs";
import { checkPlayDrawsNothing } from "./play-draws-nothing.mjs";
import { checkPhoneScreens } from "./phone-screens.mjs";
import { checkDialogFirstFrames, watchDialogFirstFrames } from "./dialog-first-frame.mjs";
import { checkLiveBoutOverModal } from "./live-bout-over-modal.mjs";
import { checkTermInfoTargets } from "./term-info-targets.mjs";
import { checkDailyFightReach } from "./daily-fight-reach.mjs";
import { checkFileBack, checkHeroDismiss, checkRouteMoves } from "./route-moves.mjs";
import { ROUTE_DRAWN_MS, routeDrawn, until } from "./check-waits.mjs";
import { checkReelPayoffStill } from "./reel-payoff-still.mjs";
import { checkReelWatch } from "./reel-watch.mjs";
import { checkReelFinish } from "./reel-finish-check.mjs";
import { checkSrPath } from "./sr-path.mjs";
import { checkMatchDesk } from "./match-desk.mjs";
import { checkWatchedFocus } from "./watched-focus.mjs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const args = process.argv.slice(2);
const flag = (name) => { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : null; };

/**
 * Which part runs. CI runs the three on separate runners (.github/workflows/ci.yml, shell-check-part), split
 * by measured time (about 9 to 10 minutes of checks each on a CI runner, measured on #590's run): "pages" is the shell's
 * own pages and the phone screens; "reach" is what must stay in reach (the idle hand, the Acquisition Desk's Market,
 * controls clear of pinned docks, term chips); "stand" is the standing card, the match Desk, the live pop-up, page
 * moves, the reels and first-visit cards. No --part runs all three.
 */
const PARTS = ["pages", "reach", "stand"];
const PART = flag("--part") ?? "all";
if (PART !== "all" && !PARTS.includes(PART)) throw new Error(`--part is ${PARTS.join(", ")}, not ${PART}`);
const runs = (part) => PART === "all" || PART === part;
/** Runs one phase and prints how long it took, so the parts can be rebalanced from a CI log. */
async function timed(name, phase) {
  const started = Date.now();
  const result = await phase();
  console.log(`phase ${name}: ${Math.round((Date.now() - started) / 1000)} s`);
  return result;
}

const SIZES = [[320, 700], [390, 844], [820, 1180], [1440, 900]];
const THEMES = ["light", "dark"];
// [hash, the tab that must be current, its aria-current]. The check runs as a new player (Level 1): the Card Library
// is closed, so the Cards slot reads Learn. #learn is that tab's own page ("page"); The Fundamentals is a child of
// Learn, so the same tab is "true" there (app/shell/site-navigation.ts barCurrent: a screen reader hears "current
// page" on the hub and "current" inside it). A direct link to #cards lights no tab at all. Today and its desks (#daily,
// an old address of #today/daily) are Play's (the lead's call, Dec 18); the Bulletin and the reference pages are the Desk's.
const PAGES = [
  ["#home", "Home", "page"], ["#play", "Play", "page"], ["#fieldtest", "Play", "true"], ["#campaigns", "Story", "page"],
  ["#personnel", "Story", "true"], ["#learn", "Learn", "page"], ["#fundamentals", "Learn", "true"], ["#kata", "Learn", "true"], ["#quickstart", "Learn", "true"], ["#cards", null, null], ["#collection", null, null], ["#today", "Play", "true"], ["#daily", "Play", "true"],
  ["#jobs", "Play", "true"], ["#review", "Play", "true"], ["#bulletin", "Desk", "true"],
  ["#rules", "Desk", "true"], ["#settings", null, null],
];

// Pages with the phone folder strip, checked tab by tab at 360 and 390 (the Manual has six tabs).
// The pages that show a sticky folder strip on a phone. The Field Manual (an accordion), Personnel and Kata (phone
// screens) drew none at 360 or 390 any more, so the strip check read nothing there (the test-integrity audit, Dec 23):
// each page listed must now show its strip, or the check fails.
const STRIP_PAGES = ["#settings"];

const freePort = () => new Promise((resolve) => { const server = createServer(); server.listen(0, () => { const { port } = server.address(); server.close(() => resolve(port)); }); });

async function serve() {
  const port = await freePort();
  const child = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--port", String(port), "--strictPort"], { stdio: ["ignore", "pipe", "pipe"] });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("vite preview did not start")), 20000);
    child.stdout.on("data", (chunk) => { if (String(chunk).includes(String(port))) { clearTimeout(timer); resolve(); } });
    child.on("exit", (code) => reject(new Error(`vite preview exited ${code}`)));
  });
  // The site's path, as the build took it (GITHUB_REPOSITORY, else the game's own repository name).
  return { base: `http://localhost:${port}${pagesBase()}`, stop: () => child.kill() };
}

const server = flag("--base") ? { base: flag("--base"), stop: () => {} } : await serve();
const failures = [];
// The fonts CI's runner gives the app's system fallbacks (scripts/check/ci-fonts.mjs): a local run lays out as CI does.
const fonts = ciFontEnv();
console.log(fontNotice(fonts));
const browser = await chromium.launch({ env: fonts.env });
const dialogFirstFrames = watchDialogFirstFrames(browser);
let firstFrameViews = 0;
let dockControls = { checked: 0, tooTall: [] };
let stands = 0;
let idleHands = 0;
let sidewaysHands = 0;
let deskReturns = 0;
let playViews = 0;
let phoneScreens = 0;
let liveBoutViews = 0;
let termChips = 0;
let dailyFights = 0;
let routeMoves = 0;
let payoffReels = 0;
let reelWatches = 0;
let reelFinishes = 0;
let heroDismissals = 0;
let marketCards = 0;
let srStops = 0;
let handOffs = 0;
let fileCloses = 0;
try {
  // The shell's own pages, its Desk and ID card, the folder strip and PLAY on top.
  if (runs("pages")) {
    const shellStarted = Date.now();
    for (const [width, height] of SIZES) for (const theme of THEMES) {
      const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme, serviceWorkers: "block" });
      const page = await context.newPage();
      page.on("pageerror", (error) => failures.push(`${width} ${theme}: page error ${error.message}`));
      for (const [hash, tab, current] of PAGES) {
        await page.goto(server.base + hash);
        await page.waitForSelector(".shell-top");
        if (!(await routeDrawn(page))) failures.push(`${width} ${theme} ${hash}: the page never drew its route`);
        await page.waitForTimeout(250);
        const found = await page.evaluate(() => {
          const shown = (element) => { const box = element.getBoundingClientRect(); return box.width > 0 && box.height > 0 && getComputedStyle(element).visibility !== "hidden"; };
          const controls = [...document.querySelectorAll(".shell-top :is(a, button), .shell-bar :is(a, button)")].filter(shown);
          return {
            small: controls.filter((element) => { const box = element.getBoundingClientRect(); return Math.round(box.width) < 44 || Math.round(box.height) < 44; }).map((element) => `${element.className} ${Math.round(element.getBoundingClientRect().width)}x${Math.round(element.getBoundingClientRect().height)}`),
            current: [...document.querySelectorAll(".shell-bar .shell-tab[aria-current]")].map((element) => [element.querySelector("b")?.textContent.trim(), element.getAttribute("aria-current")]),
            sideways: document.documentElement.scrollWidth > window.innerWidth + 1,
            crumb: document.querySelector(".shell-title small")?.textContent.trim() ?? null,
          };
        });
        const where = `${width} ${theme} ${hash}`;
        // The breadcrumb names the tab the bar lights (design study W2-10), on every deeper page that lights one.
        if (found.crumb !== null && found.current.length === 1 && found.crumb.toLowerCase() !== found.current[0][0].toLowerCase()) failures.push(`${where}: crumb "${found.crumb}" but the bar lights "${found.current[0][0]}"`);
        if (found.small.length) failures.push(`${where}: controls under 44px: ${found.small.join(", ")}`);
        if (found.sideways) failures.push(`${where}: scrolls sideways`);
        const expected = tab ? [[tab, current]] : [];
        if (found.current.length > 1) failures.push(`${where}: ${found.current.length} bar tabs carry aria-current, expected at most one`);
        if (JSON.stringify(found.current) !== JSON.stringify(expected)) failures.push(`${where}: aria-current ${JSON.stringify(found.current)}, expected ${JSON.stringify(expected)}`);
      }
      await page.goto(server.base + "#home");
      await page.waitForSelector(".shell-tab--desk");
      await page.evaluate(() => window.dispatchEvent(new CustomEvent("paper-fu-toast", { detail: { title: "Shell check note" } })));
      await page.waitForSelector(".paper-toast");
      const lane = await page.evaluate(() => ({ toast: document.querySelector(".paper-toast")?.getBoundingClientRect().top ?? 0, top: document.querySelector(".shell-top")?.getBoundingClientRect().bottom ?? 0 }));
      if (lane.toast < lane.top || lane.toast > height / 2) failures.push(`${width} ${theme}: the note is not in the top lane (${JSON.stringify(lane)})`);
      await page.locator(".shell-tab--desk").click();
      await page.waitForSelector(".desk");
      await page.waitForTimeout(200);
      // Measure the Desk at rest: mid slide-in, a 44px control can read 43.99999px high.
      await page.evaluate(() => Promise.all(document.getAnimations().filter((animation) => animation.effect?.getTiming().iterations !== Infinity).map((animation) => animation.finished.catch(() => null))));
      const desk = await page.evaluate(() => ({
        focus: document.activeElement?.id ?? "",
        sealedTiles: document.querySelectorAll(".desk-tile--sealed, .desk-chip").length,
        closedNamed: /Card Library|Boss Blitz|Daily Bout|Quarterly Review/.test(document.querySelector(".desk")?.textContent ?? ""),
        bar: [...document.querySelectorAll(".shell-tab b")].map((label) => label.textContent).join(" "),
        small: [...document.querySelectorAll(".desk :is(a, button, input)")].filter((element) => { const box = element.getBoundingClientRect(); return box.width > 0 && (Math.round(box.width) < 44 || Math.round(box.height) < 44); }).map((element) => element.className),
        sideways: document.documentElement.scrollWidth > window.innerWidth + 1,
        inert: document.querySelector(".view-stage")?.inert === true,
        // One nav bar at every width, along the foot of the screen (decision SN-10: desktop keeps the phone's shell).
        navs: [...document.querySelectorAll("nav")].filter((nav) => ["fixed", "sticky"].includes(getComputedStyle(nav).position)).length,
        barAtFoot: (() => { const box = document.querySelector(".shell-bar")?.getBoundingClientRect(); return Boolean(box) && box.bottom >= window.innerHeight - 2 && box.top > window.innerHeight / 2; })(),
      }));
      const where = `${width} ${theme} Desk`;
      const wide = width >= 1100;
      if (desk.focus !== (wide ? "desk-title" : "desk-drawers-tab-play")) failures.push(`${where}: focus on "${desk.focus}"`);
      if (desk.sealedTiles) failures.push(`${where}: ${desk.sealedTiles} sealed tiles or chips`);
      if (desk.closedNamed) failures.push(`${where}: names a mode a new player has not opened`);
      if (desk.bar !== "Home Story Play Learn Desk") failures.push(`${where}: the bar reads "${desk.bar}"`);
      if (desk.small.length) failures.push(`${where}: controls under 44px: ${desk.small.join(", ")}`);
      if (desk.sideways) failures.push(`${where}: scrolls sideways`);
      if (!desk.inert) failures.push(`${where}: the page behind is not inert`);
      if (desk.navs !== 1) failures.push(`${where}: ${desk.navs} nav bars`);
      if (!desk.barAtFoot) failures.push(`${where}: the Thumb Tabs bar is not along the foot of the screen`);
      // Focus must be back on the Desk tab as soon as the Desk is gone, with no grace period.
      await page.keyboard.press("Escape");
      await page.waitForSelector(".desk", { state: "detached" });
      const closed = await page.evaluate(() => ({ open: Boolean(document.querySelector(".desk")), focus: document.activeElement?.className ?? "" }));
      if (closed.open || !closed.focus.includes("shell-tab--desk")) failures.push(`${where}: Escape left ${JSON.stringify(closed)}`);
      // Opened with "/" while nothing has focus (the opener is the page body): Escape still lands on the Desk tab.
      await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
      await page.keyboard.press("/");
      await page.waitForSelector(".desk");
      await page.keyboard.press("Escape");
      await page.waitForSelector(".desk", { state: "detached" });
      const fromKey = await page.evaluate(() => document.activeElement?.className ?? "");
      if (!fromKey.includes("shell-tab--desk")) failures.push(`${where}: after "/" and Escape, focus on "${fromKey}"`);
      await page.locator(".agent-badge").click();
      await page.waitForSelector("dialog.agent-card[open]");
      await page.waitForTimeout(150);
      const card = await page.evaluate(() => ({ focus: document.activeElement?.id ?? "", settings: Math.round(document.querySelector(".agent-card-quick button")?.getBoundingClientRect().bottom ?? 9999) }));
      if (card.focus !== "agent-card-title") failures.push(`${width} ${theme} ID card: focus on "${card.focus}"`);
      if (card.settings > height) failures.push(`${width} ${theme} ID card: Settings below the fold (${card.settings}px)`);
      let leaks = 0;
      for (let press = 0; press < 30; press += 1) { await page.keyboard.press("Tab"); if (!(await page.evaluate(() => Boolean(document.activeElement?.closest("dialog.agent-card"))))) leaks += 1; }
      if (leaks) failures.push(`${width} ${theme} ID card: ${leaks} of 30 Tabs left the card`);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(200);
      const shut = await page.evaluate(() => ({ open: Boolean(document.querySelector("dialog.agent-card[open]")), badge: document.activeElement?.classList.contains("agent-badge") }));
      if (shut.open || !shut.badge) failures.push(`${width} ${theme} ID card: Escape left ${JSON.stringify(shut)}`);
      // A phone held upright gets the card as a bottom sheet (W2-06): a tap on its handle closes it, and so does a drag down.
      if (width < 600) for (const how of ["tap", "drag"]) {
        await page.locator(".agent-badge").click();
        await page.waitForSelector("dialog.agent-card[open]");
        await page.waitForTimeout(300);
        const handle = await page.locator(".agent-card-handle").boundingBox();
        const sheet = await page.evaluate(() => Math.round(window.innerHeight - document.querySelector("dialog.agent-card").getBoundingClientRect().bottom));
        if (!handle || handle.height < 44) failures.push(`${width} ${theme} ID sheet: handle ${handle ? `${Math.round(handle.width)}×${Math.round(handle.height)}` : "missing"}`);
        if (sheet > 1) failures.push(`${width} ${theme} ID sheet: ${sheet}px above the bottom edge`);
        const handleOut = await page.evaluate(() => { const handle = document.querySelector(".agent-card-handle"); return handle?.tabIndex === -1 && handle.getAttribute("aria-hidden") === "true"; });
        if (!handleOut) failures.push(`${width} ${theme} ID sheet: the handle is in the tab or reading order (the × is the keyboard's close)`);
        if (!handle) break;
        const x = handle.x + handle.width / 2, y = handle.y + handle.height / 2;
        if (how === "tap") await page.locator(".agent-card-handle").click();
        else { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y + 60, { steps: 4 }); await page.mouse.move(x, y + 140, { steps: 4 }); await page.mouse.up(); }
        await page.waitForTimeout(250);
        const after = await page.evaluate(() => ({ open: Boolean(document.querySelector("dialog.agent-card[open]")), badge: document.activeElement?.classList.contains("agent-badge") }));
        if (after.open || !after.badge) failures.push(`${width} ${theme} ID sheet: ${how} on the handle left ${JSON.stringify(after)}`);
        if (after.open) { await page.keyboard.press("Escape"); await page.waitForTimeout(200); }
      }
      await context.close();
    }
    // The phone folder strip (PageTabs `sticky`): at 360 and 390, whichever tab is open sits whole inside the strip,
    // clear of the ‹ › steps and of the fading trailing edge, so its label is never read cut short (decision 201).
    let stripTurns = 0;
    // By page as well as in all: one page that loses its strip would otherwise pass while the others turn tabs.
    const turnsOn = new Map(STRIP_PAGES.map((hash) => [hash, 0]));
    for (const [width, height] of [[360, 780], [390, 844]]) for (const theme of THEMES) {
      const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme, isMobile: true, hasTouch: true, serviceWorkers: "block" });
      const page = await context.newPage();
      for (const hash of STRIP_PAGES) {
        await page.goto(server.base + hash);
        await page.waitForSelector(".shell-top");
        if (!(await routeDrawn(page))) failures.push(`${width} ${theme} ${hash}: the page never drew its route`);
        const tabs = page.locator(".page-tabs-shell.is-sticky > .page-tabs-bar [role=tab]");
        // The strip draws once the page has loaded, which can take a while on a busy CPU; a page without one
        // still counts no turns (and "no sticky folder strip" below fails if none of them has one).
        await until(page, async () => (await tabs.count()) > 0, ROUTE_DRAWN_MS);
        await page.waitForTimeout(300);
        const count = await tabs.count();
        for (let index = 0; index < count; index += 1) {
          await tabs.nth(index).click();
          await page.waitForTimeout(150);
          stripTurns += 1;
          turnsOn.set(hash, turnsOn.get(hash) + 1);
          const fit = await page.evaluate(() => {
            const row = document.querySelector(".page-tabs-shell.is-sticky > .page-tabs-bar > .page-tabs");
            const open = row?.querySelector("[aria-selected=true]");
            if (!row || !open) return null;
            const masked = getComputedStyle(row).maskImage?.startsWith("linear-gradient") || getComputedStyle(row).getPropertyValue("-webkit-mask-image").startsWith("linear-gradient");
            const rowBox = row.getBoundingClientRect();
            const tab = open.getBoundingClientRect();
            return { label: open.querySelector("b")?.textContent ?? "", left: Math.round(tab.left - rowBox.left), right: Math.round(rowBox.right - (masked ? 22 : 0) - tab.right) };
          });
          if (!fit || fit.left < -1 || fit.right < -1) failures.push(`${width} ${theme} ${hash}: the open tab "${fit?.label}" is cut by the strip (${JSON.stringify(fit)})`);
        }
      }
      await context.close();
    }
    if (!stripTurns) failures.push("no sticky folder strip was found to check");
    for (const [hash, turns] of turnsOn) if (!turns) failures.push(`${hash}: no sticky folder strip was found to check at any size`);
    // Raised PLAY stays on top: sample its top edge and corners with every tab current, then with the Desk open.
    const PLAY_ROUTES = ["#home", "#campaigns", "#play", "#cards", "#fundamentals", "#rules"];
    for (const width of [360, 390, 430]) for (const theme of THEMES) {
      const context = await browser.newContext({ viewport: { width, height: 800 }, colorScheme: theme, serviceWorkers: "block" });
      const page = await context.newPage();
      const covered = () => page.evaluate(() => {
        const play = document.querySelector(".shell-tab--play");
        const box = play.getBoundingClientRect();
        const points = [[box.left + box.width / 2, box.top + 2], [box.left + 4, box.top + 4], [box.right - 8, box.top + 8], [box.right - 4, box.top + box.height / 2]];
        // A modal sheet (the first-match offer on #play) covers the whole page by design, the bar included; only the
        // shell's own layers count. With route preloading it can open within the check's wait.
        const coveredAt = ([x, y]) => { const hit = document.elementFromPoint(x, y); return !play.contains(hit) && !hit?.closest("dialog")?.matches(":modal"); };
        return points.filter(coveredAt).map(([x, y]) => `${Math.round(x)},${Math.round(y)} ${document.elementFromPoint(x, y)?.className ?? "nothing"}`);
      });
      for (const hash of PLAY_ROUTES) {
        await page.goto(server.base + hash);
        await page.waitForSelector(".shell-tab--play");
        // A new player's first visit to Play asks "First match?" in a modal sheet (app/learn/tour/guided-tours.tsx): it covers
        // the whole page, PLAY included, as a modal should. It must be there; answer "Play normally" (filed, never asked
        // again) and sample PLAY on the page beneath it. Waiting for it (not sampling whatever opened within 200 ms) keeps
        // the check steady however fast the page starts, and fails if a new player is no longer offered the match.
        if (hash === "#play") {
          const offer = await page.waitForSelector("dialog.tour-offer[open]", { timeout: 5000 }).catch(() => null);
          if (!offer) failures.push(`${width} ${theme} #play: a new player is not offered the first match`);
          else {
            await page.locator("dialog.tour-offer").getByRole("button", { name: "Play normally" }).click();
            await page.waitForSelector("dialog.tour-offer", { state: "detached" });
          }
        }
        await page.waitForTimeout(200);
        const hits = await covered();
        if (hits.length) failures.push(`${width} ${theme} ${hash}: PLAY covered at ${hits.join("; ")}`);
      }
      await page.locator(".shell-tab--desk").click();
      await page.waitForSelector(".desk");
      await page.evaluate(() => Promise.all(document.getAnimations().filter((animation) => animation.effect?.getTiming().iterations !== Infinity).map((animation) => animation.finished.catch(() => null))));
      const hits = await covered();
      if (hits.length) failures.push(`${width} ${theme} Desk open: PLAY covered at ${hits.join("; ")}`);
      await context.close();
    }
    console.log(`phase shell pages: ${Math.round((Date.now() - shellStarted) / 1000)} s`);
  }
  // A pinned dock never hides a focused control (A11Y-K1): scripts/check/pinned-docks.mjs.
  if (runs("reach")) dockControls = await timed("pinned docks", () => checkPinnedDocks(browser, server.base, failures));
  // The standing card never hides the hand (mat-clunky PR 1): scripts/check/mat-stand.mjs.
  if (runs("stand")) stands = await timed("standing card", () => checkStandingCard(browser, server.base, failures));
  // The live match's DESK tab gets focus back when the Desk closes: scripts/check/match-desk.mjs.
  if (runs("stand")) deskReturns = await timed("match desk", () => checkMatchDesk(browser, server.base, failures));
  // With nothing standing, every card of the hand is on screen and in reach: scripts/check/idle-hand.mjs.
  if (runs("reach")) idleHands = await timed("idle hand", () => checkIdleHand(browser, server.base, failures));
  // Held sideways, the hand is in reach and every sheet's answers are on screen: scripts/check/sideways-mat.mjs.
  if (runs("reach")) sidewaysHands = await timed("sideways mat", () => checkSidewaysMat(browser, server.base, failures));
  // The Acquisition Desk's Market cards read cleanly and their inspect controls are 44px: scripts/check/desk-market.mjs.
  if (runs("reach")) marketCards = await timed("desk market", () => checkDeskMarket(browser, server.base, failures));
  // The Play setup draws no random number on the way to a duel, so a seeded deal stays the same: scripts/check/play-draws-nothing.mjs.
  if (runs("reach")) playViews = await timed("Play draws nothing", () => checkPlayDrawsNothing(browser, server.base, failures));
  // A fixed phone screen keeps its action row on screen and the page still (scripts/check/phone-screens.mjs).
  if (runs("pages")) phoneScreens = await timed("phone screens", () => checkPhoneScreens(browser, server.base, failures));
  // A sheet opened over a bout playing in the live pop-up never shuts it out: scripts/check/live-bout-over-modal.mjs.
  if (runs("stand")) liveBoutViews = await timed("live pop-up", () => checkLiveBoutOverModal(browser, server.base, failures));
  // Term chips are 44px targets that cover nothing, and their notes keep focus: scripts/check/term-info-targets.mjs.
  if (runs("reach")) termChips = await timed("term chips", () => checkTermInfoTargets(browser, server.base, failures));
  // Daily's Fight above the Thumb Tabs bar on two-column screens: scripts/check/daily-fight-reach.mjs.
  if (runs("reach")) dailyFights = await timed("daily fight", () => checkDailyFightReach(browser, server.base, failures));
  // Moving between pages announces the new page once and strands no focus (A11Y-D25): scripts/check/route-moves.mjs.
  if (runs("stand")) routeMoves = await timed("page moves", () => checkRouteMoves(browser, server.base, failures));
  // A watched reel's payoff beat moves nothing on screen when it plays: scripts/check/reel-payoff-still.mjs.
  if (runs("stand")) payoffReels = await timed("reel payoff", () => checkReelPayoffStill(browser, server.base, failures));
  if (runs("stand")) reelWatches = await timed("reel watch", () => checkReelWatch(browser, server.base, failures));
  // A reel's finish row, and the button focus lands on, are in view at every size: scripts/check/reel-finish-check.mjs.
  if (runs("stand")) reelFinishes = (await timed("reel finish", () => checkReelFinish(browser, server.base, failures))).filter((row) => !("offerBeat" in row)).length;
  if (runs("stand")) heroDismissals = await timed("first-visit cards", () => checkHeroDismiss(browser, server.base, failures));
  if (runs("pages")) srStops = await timed("screen-reader path", () => checkSrPath(browser, server.base, failures));
  if (runs("stand")) handOffs = await timed("watched-bout hand-offs", () => checkWatchedFocus(browser, server.base, failures));
  if (runs("stand")) fileCloses = await timed("file closed by Back", () => checkFileBack(browser, server.base, failures));
  // Every part proves its own first-frame trace on the canary; the pages part also opens the common pop-ups.
  firstFrameViews = await timed(runs("pages") ? "pop-up first frames" : "first-frame canary", () => checkDialogFirstFrames(browser, server.base, failures, dialogFirstFrames.opens, { flows: runs("pages") }));
} finally {
  await browser.close();
  server.stop();
}
// The counts first, pass or fail, so a red run still says how much it checked.
// Each part reports only what it ran: a part that printed another's counts would claim checks it never made.
const PART_COUNTS = {
  pages: () => [`${SIZES.length * THEMES.length * PAGES.length} page views`, `${SIZES.length * THEMES.length} Desk and ID card openings`, "PLAY on top at 3 phone widths", `${phoneScreens} phone screens whole`, `${srStops} Story Auto stops heard in order`],
  reach: () => [`${idleHands} idle hands in reach`, `${sidewaysHands} sideways hands in reach with their sheets`, `${playViews} Play setups drawing no random number`, `${dockControls.checked} controls clear of pinned docks`, `${termChips} term chips clear`, `${dailyFights} Daily Fight buttons above the tab bar`, `${marketCards} Market cards readable with 44px inspect targets and Escape closing the inner dialog`],
  stand: () => [`${stands} standing cards clear of the hand`, `${deskReturns} match Desk closes with focus back on its tab`, `the live pop-up usable under a sheet in ${liveBoutViews} views`, `${routeMoves} page moves announced once`, `${payoffReels} reel payoffs still`, `${reelWatches} watched Auto chain spoken briefly`, `${reelFinishes} reel finish rows in view`, `${heroDismissals} first-visit cards set aside with focus kept`, `${fileCloses} file closes with focus back`, `${handOffs} watched-bout hand-offs with focus kept`],
};
const dialogs = dialogFirstFrames.report(failures);
const ranCounts = [...Object.entries(PART_COUNTS).filter(([part]) => runs(part)).flatMap(([, counts]) => counts()), `${dialogs.opens} pop-up opens (${dialogs.kinds} kinds, ${dialogs.views} views) placed and focused on their first frame, the trace proven on its canary in ${firstFrameViews} views`];
console.log(`shell check${PART === "all" ? "" : ` (${PART} part)`}: ${ranCounts.join(", ")}${failures.length ? `, ${failures.length} problem(s) below` : ", all clear"}`);
if (dockControls.tooTall.length) console.log(`pinned docks: ${dockControls.tooTall.length} focused controls are taller than the room between the top bar and a dock (reported, not failed):\n  ${dockControls.tooTall.join("\n  ")}`);
if (failures.length) { console.error(failures.join("\n")); process.exit(1); }
