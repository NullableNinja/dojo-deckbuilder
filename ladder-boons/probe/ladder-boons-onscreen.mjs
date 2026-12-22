// On-screen check for "Ask me on boons" (lane L15, lead review of #381): with the boon handed back by auto-continue
// (the probe's seeded boon-stop save), are all three offer cards fully on screen, unscrolled by the player and not
// covered by the shell's bars? For each card, the points 10px inside the middle of its four edges must hit the card itself
// (document.elementFromPoint), so a card under the top bar, the bottom tab bar or off the screen fails.
// Usage: node --experimental-strip-types --no-warnings ladder-boons-onscreen.mjs --repo <worktree> --base <url>
import { join, resolve } from "node:path";
const args = Object.fromEntries(process.argv.slice(2).reduce((pairs, entry, index, all) => (entry.startsWith("--") ? [...pairs, [entry.slice(2), all[index + 1]]] : pairs), []));
const repo = resolve(args.repo);
const { shotContext, settle } = await import(join(repo, "scripts/probes/shots.mjs"));
const { loadPlaywright } = await import(join(repo, "scripts/measure/perf-audit.mjs"));
const { savedFor } = await import("./ladder-boons-saves.mjs");
const SIZES = [
  { name: "360x780", width: 360, height: 780, phone: true }, { name: "360x800", width: 360, height: 800, phone: true },
  { name: "390x844", width: 390, height: 844, phone: true }, { name: "412x915", width: 412, height: 915, phone: true },
  { name: "844x390", width: 844, height: 390, phone: true },
];
const opts = { scale: 1, motion: false, seed: 20261218, date: "2026-12-14T15:00:00Z", live: false, launch: null, markLandscape: false };
const saved = await savedFor(repo, "boon-stop");
const { chromium } = loadPlaywright();
const browser = await chromium.launch();
let failed = 0;
try {
  for (const size of SIZES) for (const theme of ["light", "dark"]) {
    const context = await shotContext(browser, { size, theme, saved, opts });
    const page = await context.newPage();
    await page.goto(`${args.base}#ladder`);
    await settle(page);
    await page.waitForSelector(".chain-stop .card-fan .field-offer", { timeout: 30_000 });
    await page.waitForTimeout(600);
    const found = await page.evaluate(() => {
      const cards = [...document.querySelectorAll(".chain-stop .card-fan .field-offer")];
      const inset = 10;
      return {
        scrollY: Math.round(window.scrollY), focused: document.activeElement?.id ?? document.activeElement?.tagName,
        heading: Math.round(document.querySelector("#chain-stop-title").getBoundingClientRect().top),
        cards: cards.map((card) => {
          const box = card.getBoundingClientRect();
          // The cards are tilted on the fan arc, so their box's corners are not on them: probe the middle of each edge.
          const middle = { x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 };
          const corners = [[middle.x, box.top + inset], [middle.x, box.bottom - inset], [box.left + inset, middle.y], [box.right - inset, middle.y]];
          return { top: Math.round(box.top), bottom: Math.round(box.bottom), visible: corners.every(([x, y]) => card.contains(document.elementFromPoint(x, y))) };
        }),
      };
    });
    const ok = found.cards.length === 3 && found.cards.every((card) => card.visible);
    if (!ok) failed += 1;
    console.log(`${ok ? "✓" : "✗"} ${size.name} ${theme}: heading at ${found.heading}px (focus: ${found.focused}, page scrolled ${found.scrollY}px), cards ${found.cards.map((card) => `${card.top}-${card.bottom}${card.visible ? "" : " (covered)"}`).join(", ")} of ${size.height}px`);
    await context.close();
  }
} finally { await browser.close(); }
process.exit(failed ? 1 : 0);
