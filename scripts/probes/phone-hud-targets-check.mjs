#!/usr/bin/env node
// Browser check of the phone mat's fighter strips (M1, docs/briefs/mobile-rescore-plan.md): the "+N" effects pill's 44px
// tap area never covers the portrait's button (which opens the loadout) or Stats. At 360, 390 and 412 wide, in light and
// dark, on a Quick Duel mat from a veteran save: a tap at the portrait's centre and each of its corners lands on the
// portrait, a tap at the pill's centre lands on the pill, and the pill's box meets neither button. A match start shows at
// most one effect, so the pill is drawn into each strip with the strip's own markup (the layout is the CSS's, the same
// for a real pill). Exits 1 on any problem.
//   npm run build && node scripts/probes/phone-hud-targets-check.mjs [--dist dist]
import { resolve } from "node:path";
import { loadPlaywright, serveDist, veteranSave } from "../measure/perf-audit.mjs";
import { parseArgs, settle, shotContext, SIZES } from "./shots.mjs";

const args = process.argv.slice(2);
const dist = args.includes("--dist") ? args[args.indexOf("--dist") + 1] : "dist";
const INTO_THE_MAT = ['button:has-text("Start duel") >> visible=true', ".face-off-go", ".scene-reveal-dismiss"];

/** Runs in the page: draws a "+2" pill into each strip, then reports what each tap point lands on and the boxes. */
function measure() {
  const rect = (element) => { const r = element.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; };
  const meets = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
  const lands = (x, y, target) => target.contains(document.elementFromPoint(x, y));
  return [...document.querySelectorAll(".pm-hud")].map((hud) => {
    const name = hud.querySelector(".pm-hud-name");
    let pill = hud.querySelector(".pm-status-more");
    if (!pill) {
      pill = document.createElement("button");
      pill.type = "button";
      pill.className = "pm-status-more";
      pill.innerHTML = '<span class="pm-status">+2</span>';
      const first = name.querySelector(":scope > .pm-status");
      if (first) first.after(pill); else name.querySelector("b").after(pill);
    }
    const portrait = hud.querySelector(".pm-hud-portrait");
    const stats = hud.querySelector(".pm-stat-glossary-trigger");
    const [p, s, box] = [rect(portrait), rect(stats), rect(pill)];
    // 6px in from each corner: inside the portrait's 14px rounded corner, which a tap outside of misses by design.
    const inset = 6;
    const points = [[(p.left + p.right) / 2, (p.top + p.bottom) / 2, "centre"], [p.left + inset, p.top + inset, "top-left"], [p.right - inset, p.top + inset, "top-right"], [p.left + inset, p.bottom - inset, "bottom-left"], [p.right - inset, p.bottom - inset, "bottom-right"]];
    return {
      side: hud.classList.contains("pm-hud--player") ? "player" : "opponent",
      portraitMisses: points.filter(([x, y]) => !lands(x, y, portrait)).map(([x, y, label]) => `${label} (lands on .${document.elementFromPoint(x, y)?.className || "nothing"})`),
      pillLands: lands((box.left + box.right) / 2, (box.top + box.bottom) / 2, pill),
      pillSize: [Math.round(box.width), Math.round(box.height)],
      meetsPortrait: meets(box, p),
      meetsStats: meets(box, s),
    };
  });
}

const problems = [];
const { chromium } = await loadPlaywright();
const server = await serveDist(resolve(dist));
const browser = await chromium.launch();
const opts = { ...parseArgs(["--routes", "play"]), scale: 1 };
try {
  for (const size of SIZES.filter((entry) => ["phone-360", "phone-390", "phone-412"].includes(entry.name))) {
    for (const theme of ["light", "dark"]) {
      const context = await shotContext(browser, { size, theme, saved: veteranSave(), opts });
      const page = await context.newPage();
      await page.goto(`${server.origin}${server.base}#play`);
      await settle(page);
      for (const selector of INTO_THE_MAT) { await page.locator(selector).first().click(); await page.waitForTimeout(500); }
      await page.waitForSelector(".pm-hud");
      const strips = await page.evaluate(measure);
      // Both sides' strips, or the side that did not draw would never be checked.
      if (strips.length !== 2) problems.push(`${size.name} ${theme}: ${strips.length} HUD strips measured, not 2`);
      for (const strip of strips) {
        const where = `${size.name} ${theme} ${strip.side}`;
        if (strip.portraitMisses.length) problems.push(`${where}: a tap at the portrait's ${strip.portraitMisses.join(", ")} misses the portrait`);
        if (!strip.pillLands) problems.push(`${where}: a tap at the pill's centre misses the pill`);
        if (strip.pillSize[0] < 44 || strip.pillSize[1] < 44) problems.push(`${where}: the pill is ${strip.pillSize.join("x")}, under 44px`);
        if (strip.meetsPortrait) problems.push(`${where}: the pill's box meets the portrait's button`);
        if (strip.meetsStats) problems.push(`${where}: the pill's box meets Stats`);
      }
      console.log(`${size.name} ${theme}: checked`);
      await context.close();
    }
  }
} finally {
  await browser.close();
  server.close();
}
if (problems.length) { for (const problem of problems) console.error(`  ✗ ${problem}`); process.exit(1); }
console.log("The +N pill's tap area meets neither the portrait nor Stats, at 360, 390 and 412, light and dark.");
