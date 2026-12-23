#!/usr/bin/env node
// The match result, measured (docs/design/result-page/plan.md M9). Serves the app with the Vite dev server, plays a
// seeded match to its end in the page (the engine's own bot plays both seats; the player's seat stays the player's,
// so it counts as played by hand), then opens the finished save on the mat the way "See the result" does, in every
// mode the result knows: a Quick Duel won and lost by hand, one Auto played, Orientation Day, a Story Mode bout and a
// Corporate Ladder bout. Each is shot and measured at 360, 390 and 430 phones, phones held sideways (844x390, 915x412),
// tablets upright and sideways, a short laptop window (1024x600) and a desktop, light and dark;
// the K.O. beat is shot on a match whose last blow lands after the mat opens; the sheets are shot at 390.
//
//   node scripts/probes/measure-result.mjs [--out DIR] [--only win,loss] [--sizes 390,1440] [--sheets 390,1440] [--tall 1]
//
// Checks per shot: exactly one primary (ember) button, every dock button inside the viewport, nothing of the sheet above
// the scroll origin where no scroll can reach it (the mode line and headline at 915x412 once), no horizontal scroll, no
// target under 44 px, no text under 12 px outside the card face, the stamp clear of the result's text and the card's
// numbers, a round stamp's words inside its ring (360 to 412), the case number shown once, the winner's bubble starting
// with its speaker's portrait on the tail's side, and the Incident Report's folder tab clear of the line above it.
// Nothing here changes the game: the seeds and bots are the engine's, and the page is the real app.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const arg = (name, fallback) => { const at = process.argv.indexOf(`--${name}`); return at > 0 ? process.argv[at + 1] : fallback; };
const OUT = arg("out", join(ROOT, "result-shots"));
const ONLY = arg("only", "")?.split(",").filter(Boolean);
const SIZES = [[360, 780], [375, 667], [390, 844], [412, 915], [430, 932], [844, 390], [915, 412], [820, 1180], [900, 1000], [1024, 600], [1024, 768], [1180, 820], [1440, 900]].filter(([width]) => !arg("sizes") || arg("sizes").split(",").includes(String(width)))
  // --tall: a 2600 px tall window, to read a whole sheet in one shot (the fit checks then mean nothing).
  .map(([width, height]) => [width, arg("tall") ? 2600 : height]);
const THEMES = ["light", "dark"];
// The widths whose sheets (How it adds up, the Incident Report, the K.O. poster) are opened and shot.
const SHEET_WIDTHS = arg("sheets", "390").split(",").map(Number);
const PORT = 5190 + Math.floor(Math.random() * 40);
const BASE = `http://localhost:${PORT}/dojo-deckbuilder/`;

const SCENARIOS = {
  win: { want: "win" },
  loss: { want: "loss" },
  auto: { want: "any", auto: true },
  orientation: { want: "any", orientation: true },
  story: { want: "win", event: { kind: "saga", id: "measure" } },
  ladder: { want: "win", event: { kind: "field-test", id: "measure" } },
  case: { want: "win", event: { kind: "case", id: "refund-denial" } },
  daily: { want: "win", event: { kind: "daily" } },
  tag: { want: "any", start: { mode: "tag-team", team: ["DDB-CHR-CORE-014", "DDB-CHR-CORE-001", "DDB-CHR-CORE-006"], opponentTeam: ["DDB-CHR-CORE-031", "DDB-CHR-CORE-007", "DDB-CHR-CORE-002"] } },
  ffa: { want: "any", start: { mode: "standard-clash", opponents: ["DDB-CHR-CORE-031", "DDB-CHR-CORE-007"] } },
};

/** Starts Vite in its own process group and returns a stop() that ends the whole group: npx's Vite child included, on a
 * failed start as well, so no run leaves a dev server holding its port. */
async function serve() {
  const child = spawn("npx", ["vite", "--port", String(PORT), "--strictPort"], { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"], detached: true });
  const stop = () => { try { process.kill(-child.pid, "SIGTERM"); } catch { /* the group already exited: nothing to stop */ } };
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => { stop(); reject(new Error("vite did not start")); }, 60000);
    child.stdout.on("data", (data) => { if (String(data).includes("Local")) { clearTimeout(timer); resolve(); } });
  });
  return { stop };
}

/** Plays a seeded match in the page and queues its finished save, then opens the mat on it. `trim` leaves the last
 * decisions unplayed, so the K.O. lands after the mat opens. */
async function openResult(page, scenario, { trim = 0 } = {}) {
  await page.goto(`${BASE}#home`);
  await page.waitForSelector(".shell-top, main", { timeout: 30000 });
  const found = await page.evaluate(async ({ scenario, trim }) => {
    const base = "/dojo-deckbuilder/app/";
    const [{ newMatSession }, { queueLaunch }, controls, def, orientation] = await Promise.all([
      import(`${base}mat/mat-session.ts`), import(`${base}play/launch-queue.ts`), import(`${base}mat/auto-battle-controls.ts`), import(`${base}data/game-definition.json`), import(`${base}learn/orientation.ts`),
    ]);
    const rulesVersion = (def.default ?? def).rulesRevision;
    const playSeatByHand = (session, seat) => {
      const policy = session.policyOf({ kind: "auto", style: "balanced" });
      for (let guard = 0; guard < 3000 && !session.over; guard += 1) {
        controls.skipToResult(session);
        if (session.over || session.waitingOn() !== seat || !session.botMove(seat, policy)) break;
      }
    };
    for (let seed = 11; seed < 400; seed += 1) {
      const start = scenario.orientation
        ? { mode: "quick-duel", fighterId: orientation.ORIENTATION.fighterId, opponentId: orientation.ORIENTATION.opponentId, seed: orientation.ORIENTATION.seed, table: orientation.ORIENTATION.table, difficulty: orientation.ORIENTATION.difficulty, event: { kind: "orientation" }, ...orientation.orientationSetup() }
        : { mode: "quick-duel", fighterId: "DDB-CHR-CORE-014", opponentId: "DDB-CHR-CORE-031", seed, table: {}, difficulty: "certified", ...(scenario.event ? { event: scenario.event } : {}), ...(scenario.start ?? {}) };
      const session = newMatSession(start, { rulesVersion, table: {}, difficulty: "certified", player: "" });
      // The engine's bot plays the player's seat too: on Auto for the Auto scenario; in every other scenario the same
      // balanced policy move by move as the player's own decisions, so the match files as played by hand and its result
      // shows the Hands-on bonus. (Handing the seat to Auto and back once it was over filed every turn as skipped Auto.)
      if (scenario.auto && controls.handToAuto(session, 0, "balanced")) controls.skipToResult(session);
      else playSeatByHand(session, 0);
      if (!scenario.auto) session.setController?.(0, { kind: "person" });
      if (!session.over || (session.game.round < 3 && !scenario.orientation)) continue;
      const won = session.game.winner === 0;
      if (scenario.want === "win" && !won) continue;
      if (scenario.want === "loss" && won) continue;
      if (scenario.knockout && !session.game.players.some((seat) => seat.hp <= 0)) continue; // a points finish has no K.O. beat
      const saved = session.save();
      if (trim) {
        // The last blow must be the computer's, so the mat plays it by itself.
        const last = saved.decisions.length - trim;
        saved.decisions = saved.decisions.slice(0, last);
      }
      queueLaunch({ ...start, restore: saved });
      return { seed, won, rounds: session.game.round };
    }
    return null;
  }, { scenario, trim });
  if (!found) throw new Error(`no seed gave a ${scenario.want}`);
  await page.goto(`${BASE}#playtest`);
  return found;
}

async function measure(page) {
  return page.evaluate(() => {
    const root = document.querySelector(".mr");
    if (!root) return { error: "no result" };
    const vw = document.documentElement.clientWidth, vh = window.innerHeight;
    const primaries = [...document.querySelectorAll(".mr-btn-primary")];
    const primary = primaries[0]?.getBoundingClientRect();
    const small = [];
    const targets = [];
    for (const el of root.querySelectorAll("button, a, summary, [role=button]")) {
      const box = el.getBoundingClientRect();
      if (!box.width || el.closest(".pf-face")) continue;
      const term = el.classList.contains("term-info"); // a 24px ring with a 44px pad (app/ui/term.css)
      if (!term && (box.height < 44 || box.width < 44)) targets.push(`${(el.textContent || "").trim().slice(0, 30)} ${Math.round(box.width)}x${Math.round(box.height)}`);
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const el = node.parentElement;
      if (!node.textContent.trim() || !el || el.closest(".pf-face, .sr-only") || !el.getClientRects().length) continue;
      const size = parseFloat(getComputedStyle(el).fontSize);
      if (size < 12) small.push(`${node.textContent.trim().slice(0, 24)} ${size}px`);
    }
    const stamp = document.querySelector(".mr-stamp")?.getBoundingClientRect();
    const overlaps = [];
    // A rect stamp clears the card's own numbers (ATK, DEF, SPEED) too: one sat over SPEED (the #426 review). A round
    // stamp is drawn over the card's corner on purpose and may touch the SPEED box's edge.
    const rect = document.querySelector('.mr-stamp[data-shape="rect"]');
    if (stamp) for (const el of root.querySelectorAll(`.mr-hp dd, .mr-hp dt, .mr-vs, .mr-headline h1, .mr-sentence${rect ? ", .mr-card .cf-stats > div" : ""}`)) {
      const box = el.getBoundingClientRect();
      if (box.right > stamp.left + 6 && box.left < stamp.right - 6 && box.bottom > stamp.top + 6 && box.top < stamp.bottom - 6) overlaps.push((el.textContent || "").trim().slice(0, 24));
    }
    // A folder's tab rides above its box: it must clear whatever sits above the folder (the #227 review's overlap).
    const tabOverlaps = [];
    for (const tab of root.querySelectorAll(".mr-folder-tab")) {
      const above = tab.closest(".mr-folder")?.previousElementSibling;
      if (!above || !above.getClientRects().length) continue;
      const box = tab.getBoundingClientRect(), prior = above.getBoundingClientRect();
      if (box.top < prior.bottom - 1 && box.right > prior.left && box.left < prior.right) tabOverlaps.push(`${(above.textContent || "").trim().slice(0, 24)} by ${Math.round(prior.bottom - box.top)}px`);
    }
    return {
      tabOverlaps,
      primaries: primaries.length, primaryLabel: primaries[0]?.textContent?.trim(), primaryBottom: primary ? Math.round(primary.bottom) : null, primaryInView: primary ? primary.bottom <= vh && primary.top >= 0 : false,
      hScroll: root.scrollWidth > vw + 1, height: root.scrollHeight, screens: +(root.scrollHeight / vh).toFixed(2),
      smallTargets: targets, smallText: [...new Set(small)].slice(0, 8), stampOverlaps: overlaps,
      h1: document.querySelector(".mr h1")?.textContent, focus: document.activeElement?.id || document.activeElement?.className,
    };
  });
}

/**
 * A round stamp's words stay inside its ring (1px of give for anti-aliasing). Turning about its centre moves no word
 * nearer or farther from it, so the stamp is measured upright for a moment.
 */
function stampSpill(page) {
  return page.evaluate(() => {
    const spill = [];
    const ring = document.querySelector('.mr-stamp[data-shape="round"]');
    if (!ring) return spill;
    const turned = ring.style.rotate;
    ring.style.rotate = "0deg";
    const box = ring.getBoundingClientRect(), cx = box.left + box.width / 2, cy = box.top + box.height / 2;
    const radius = ring.offsetWidth / 2 - parseFloat(getComputedStyle(ring).borderTopWidth) + 1;
    for (const line of ring.children) {
      const range = document.createRange(); range.selectNodeContents(line); const text = range.getBoundingClientRect();
      const corners = [[text.left, text.top], [text.right, text.top], [text.left, text.bottom], [text.right, text.bottom]];
      const out = Math.max(...corners.map(([x, y]) => Math.hypot(x - cx, y - cy) - radius));
      if (out > 0) spill.push(`${line.textContent.trim()} by ${Math.round(out)}px`);
    }
    ring.style.rotate = turned;
    return spill;
  });
}

/**
 * Every part of the sheet can be reached. Scrolled to its start, the sheet's first line is on screen: a sheet centred
 * taller than its window spills above the scroll origin, where no scrolling reaches it (915x412 once). A pinned dock's
 * buttons are on screen from the start; the wide sheet's dock sits at its foot, so on a window shorter than the sheet its
 * buttons must be on screen once the sheet is scrolled to its end.
 */
function sheetReach(page) {
  return page.evaluate(() => {
    const root = document.querySelector(".mr");
    const scrolled = root.scrollTop;
    root.scrollTop = 0;
    const sheetTop = Math.round(document.querySelector(".mr-paper").getBoundingClientRect().top);
    const headlineTop = Math.round(document.querySelector(".mr h1")?.getBoundingClientRect().top ?? 0);
    const dockPinned = getComputedStyle(root.querySelector(".mr-dock")).position === "sticky";
    if (!dockPinned) root.scrollTop = root.scrollHeight;
    const dockOutOfView = [...root.querySelectorAll(".mr-dock .mr-btn")].filter((button) => { const box = button.getBoundingClientRect(); return box.top < 0 || box.bottom > window.innerHeight; })
      .map((button) => `${button.textContent.trim()} at ${Math.round(button.getBoundingClientRect().top)}`);
    root.scrollTop = scrolled;
    return { sheetTop, headlineTop, dockPinned, dockOutOfView };
  });
}

/** The case number shows once, as words a screen reader reads too (never in the stamp, which is decoration). */
function caseCount(page) {
  return page.evaluate(() => {
    const caseNo = /\d{4}/.exec(document.querySelector(".mr-receipt-case")?.textContent ?? "")?.[0];
    return { caseNo, caseCount: caseNo ? (document.querySelector(".mr-paper").innerText.match(new RegExp(caseNo, "g")) ?? []).length : 0 };
  });
}

/** The winner's bubble starts with its speaker's portrait on the tail's side: the card's fighter, or the vs row's. */
function speakerProblem(page) {
  return page.evaluate(() => {
    const quote = document.querySelector(".mr-quote:not(.is-tip)");
    if (!quote || !quote.getClientRects().length) return null;
    const img = quote.querySelector(":scope > img"), bubble = quote.querySelector(":scope > div");
    const theirs = quote.querySelector("figcaption")?.textContent?.trim() === document.querySelector(".mr-vs b")?.textContent?.trim();
    const tail = getComputedStyle(bubble, "::before");
    if (!img) return "no portrait";
    if (img.getBoundingClientRect().right > bubble.getBoundingClientRect().left) return "portrait not before the bubble";
    if (tail.content === "none" || parseFloat(tail.left) >= 0) return "tail not on the portrait's side";
    if (theirs !== (img.getAttribute("src") === document.querySelector(".mr-vs img")?.getAttribute("src"))) return `portrait is not the speaker's (${theirs ? "theirs" : "yours"})`;
    return null;
  });
}

const server = await serve();
const browser = await chromium.launch();
mkdirSync(OUT, { recursive: true });
const report = {};
const failures = [];
try {
  for (const [name, scenario] of Object.entries(SCENARIOS)) {
    if (ONLY?.length && !ONLY.includes(name)) continue;
    for (const theme of THEMES) for (const [width, height] of SIZES) {
      const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme, reducedMotion: "reduce", serviceWorkers: "block", ...(width < 900 || height <= 500 ? { isMobile: true, hasTouch: true } : {}) });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(String(error).slice(0, 200)));
      try {
        const seed = await openResult(page, scenario);
        await page.waitForSelector(".mr-paper", { timeout: 20000 });
        await page.waitForTimeout(900);
        // Width and height: two windows share a width (1024x600, 1024x768).
        const key = `${name}-${width}x${height}-${theme}`;
        const facts = { ...seed, ...(await measure(page)), stampSpill: await stampSpill(page), ...(await caseCount(page)), speakerProblem: await speakerProblem(page), ...(await sheetReach(page)), errors: [...errors] };
        report[key] = facts;
        await page.screenshot({ path: join(OUT, `${key}.png`) });
        if (width === 390) await page.screenshot({ path: join(OUT, `${key}-full.png`), fullPage: true });
        if (facts.primaries !== 1) failures.push(`${key}: ${facts.primaries} primaries`);
        // A phone, upright or held sideways, pins its dock under the thumb; the wide sheet may scroll to it.
        const phone = width < 900 || height <= 500;
        if (phone && !facts.dockPinned) failures.push(`${key}: the dock is not pinned on a phone`);
        if (!facts.primaryInView && (phone || facts.screens <= 1)) failures.push(`${key}: primary out of view (${facts.primaryBottom})`);
        if (facts.sheetTop < 0 || facts.headlineTop < 0) failures.push(`${key}: the sheet starts above the scroll origin, out of reach (sheet ${facts.sheetTop}, headline ${facts.headlineTop})`);
        if (facts.dockOutOfView.length) failures.push(`${key}: dock buttons out of view: ${facts.dockOutOfView.join("; ")}`);
        if (facts.hScroll) failures.push(`${key}: horizontal scroll`);
        if (facts.smallTargets.length) failures.push(`${key}: small targets ${facts.smallTargets.join("; ")}`);
        if (facts.smallText.length) failures.push(`${key}: small text ${facts.smallText.join("; ")}`);
        if (facts.stampOverlaps.length) failures.push(`${key}: stamp covers ${facts.stampOverlaps.join("; ")}`);
        if ([360, 390, 412].includes(width) && facts.stampSpill.length) failures.push(`${key}: stamp words outside the ring: ${facts.stampSpill.join("; ")}`);
        if (facts.caseNo && facts.caseCount !== 1) failures.push(`${key}: case ${facts.caseNo} shown ${facts.caseCount} times`);
        if (facts.speakerProblem) failures.push(`${key}: winner's bubble: ${facts.speakerProblem}`);
        if (facts.tabOverlaps.length) failures.push(`${key}: folder tab covers ${facts.tabOverlaps.join("; ")}`);
        if (errors.length) failures.push(`${key}: page errors ${errors.join("; ")}`);
        // The sheets, at 390 unless --sheets names other widths: each opens, takes focus, and Escape returns to the result.
        if (SHEET_WIDTHS.includes(width)) for (const [sheet, opener] of [["pay", ".mr-receipt-more"], ["ir", ".mr-folder"], ["comic", ".mr-tile"]]) {
          const button = page.locator(opener).first();
          if (!(await button.count())) continue;
          await button.click();
          await page.waitForTimeout(500);
          await page.screenshot({ path: join(OUT, `${key}-sheet-${sheet}.png`) });
          await page.keyboard.press("Escape");
          await page.waitForTimeout(300);
          const back = await page.evaluate(() => Boolean(document.querySelector(".mr-paper")) && !document.querySelector(".mr-sheet, .ko-comic"));
          if (!back) failures.push(`${key}: Escape left the ${sheet} sheet open`);
        }
        if (errors.length > facts.errors.length) failures.push(`${key}: page errors after the sheets ${errors.slice(facts.errors.length).join("; ")}`);
      } catch (error) {
        failures.push(`${name}-${width}x${height}-${theme}: ${String(error).slice(0, 160)}`);
      }
      await context.close();
    }
  }
  // The K.O. beat, with motion on: the last blow lands after the mat opens.
  if (!ONLY?.length || ONLY.includes("beat")) for (const theme of THEMES) for (const [width, height] of [[390, 844], [1440, 900]]) {
    const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme, serviceWorkers: "block" });
    const page = await context.newPage();
    try {
      // Open a knockout a few decisions short of its end. The save keeps the seat on Auto, so the mat plays the last
      // decisions on screen and the beat follows. Finishing it from here (runToEnd) would end it off screen, which
      // arrives as "Auto finished" and skips the beat.
      await openResult(page, { want: "any", knockout: true }, { trim: 4 });
      await page.waitForFunction(() => window.__ddbSession, null, { timeout: 30000 });
      await page.waitForSelector(".ko-beat", { timeout: 30000 });
      await page.waitForTimeout(700);
      await page.screenshot({ path: join(OUT, `beat-${width}-${theme}.png`) });
      await page.waitForSelector(".mr-paper", { timeout: 4000 });
      report[`beat-${width}-${theme}`] = { focus: await page.evaluate(() => document.activeElement?.id) };
    } catch (error) {
      failures.push(`beat-${width}-${theme}: ${String(error).slice(0, 160)}`);
    }
    await context.close();
  }
} finally {
  await browser.close();
  server.stop();
}
writeFileSync(join(OUT, "measure.json"), JSON.stringify({ report, failures }, null, 2));
console.log(failures.length ? `FAIL\n${failures.join("\n")}` : `OK: ${Object.keys(report).length} states`);
process.exit(failures.length ? 1 : 0);
