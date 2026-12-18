#!/usr/bin/env node
// The accessibility checks axe cannot make (docs/qa/accessibility-2026-12.md), over the same routes as a11y-axe.mjs,
// light and dark: Tab through each page and flag any focused element with no visible focus indicator; list touch
// targets under 44px on a phone; check reflow at 320px (WCAG 1.4.10, the width of 1280px at 400% zoom); count h1s and
// main landmarks; and open the Field Agent menu by keyboard to check Escape closes it and focus comes back. Report only.
//
//   npm run build && node scripts/probes/a11y-manual.mjs [--dist dist] [--only home,play]
import { serveDist, loadPlaywright, veteranSave } from "../measure/perf-audit.mjs";
import { A11Y_ROUTES } from "./a11y-axe.mjs";

const TABS = 40;

function parseArgs(argv) {
  const opts = { dist: "dist", only: null };
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === "--dist") opts.dist = argv[++index];
    else if (argv[index] === "--only") opts.only = new Set(argv[++index].split(","));
    else throw new Error(`Unknown option ${argv[index]}`);
  }
  return opts;
}

async function open(browser, origin, save, hash, theme, viewport, mobile) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile, colorScheme: theme, reducedMotion: "reduce", serviceWorkers: "block" });
  await context.addInitScript(({ key, value }) => { if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, save);
  const page = await context.newPage();
  await page.goto(`${origin}${hash}`);
  await page.waitForFunction(() => { const stage = document.querySelector(".view-stage"); return stage && (stage.textContent ?? "").trim().length > 40; }, null, { timeout: 30_000 });
  await page.waitForTimeout(1200);
  for (let tries = 0; tries < 3; tries += 1) {
    const modal = await page.evaluate(() => [...document.querySelectorAll("dialog[open]")].some((dialog) => dialog.matches(":modal")));
    if (!modal) break;
    await page.keyboard.press("Escape"); await page.waitForTimeout(300);
  }
  const offer = page.locator("dialog.tour-offer[open] .button.ghost");
  if (await offer.count()) await offer.click();
  return { context, page };
}

/** Tabs through the page; returns the focused elements that show no outline, ring, border or shadow change. */
async function invisibleFocus(page) {
  const misses = new Set();
  await page.evaluate(() => { document.activeElement?.blur(); window.scrollTo(0, 0); });
  for (let step = 0; step < TABS; step += 1) {
    await page.keyboard.press("Tab");
    const miss = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const focused = getComputedStyle(el);
      const outline = focused.outlineStyle !== "none" && parseFloat(focused.outlineWidth) > 0;
      const ring = focused.boxShadow !== "none";
      const pseudo = ["::before", "::after"].some((part) => { const style = getComputedStyle(el, part); return style.content !== "none" && (style.outlineStyle !== "none" || style.boxShadow !== "none"); });
      // A wrapper may carry the ring for its field (.search-box:focus-within).
      const wrapper = el.parentElement && el.parentElement.matches(":focus-within") && getComputedStyle(el.parentElement).outlineStyle !== "none";
      if (outline || ring || pseudo || wrapper) return null;
      const label = (el.getAttribute("aria-label") ?? el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
      return `${el.tagName.toLowerCase()}${el.className && typeof el.className === "string" ? `.${el.className.trim().split(/\s+/).join(".")}` : ""} "${label}"`;
    });
    if (miss) misses.add(miss);
  }
  return [...misses];
}

async function smallTargets(page) {
  return page.evaluate(() => [...document.querySelectorAll("button, a[href], [role=button], [role=tab], [role=radio], [role=checkbox], [role=switch], input:not([type=hidden]), select, summary")]
    .filter((el) => { const rect = el.getBoundingClientRect(); const style = getComputedStyle(el); return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && !el.closest("[inert], [aria-hidden=true]") && (rect.width < 44 || rect.height < 44) && !(el.tagName === "A" && getComputedStyle(el).display === "inline"); })
    .map((el) => { const rect = el.getBoundingClientRect(); return `${el.tagName.toLowerCase()}.${(typeof el.className === "string" ? el.className : "").trim().split(/\s+/).slice(0, 2).join(".")} ${Math.round(rect.width)}x${Math.round(rect.height)}`; }));
}

async function structure(page) {
  return page.evaluate(() => ({
    h1: [...document.querySelectorAll("h1")].filter((h) => !h.closest("[hidden], dialog:not([open])")).length,
    main: document.querySelectorAll("main, [role=main]").length,
    nav: document.querySelectorAll("nav, [role=navigation]").length,
    current: document.querySelectorAll("[aria-current]").length,
    overflow: document.documentElement.scrollWidth - window.innerWidth,
  }));
}

/** Opens the Field Agent menu with the keyboard, then Escape: the menu must close and focus must return to its trigger. */
async function agentMenuKeys(page) {
  const trigger = page.locator(".agent-badge:visible").first();
  if (!await trigger.count()) return "no Field Agent trigger";
  await trigger.focus();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(400);
  const opened = await page.evaluate(() => [...document.querySelectorAll("dialog[open]")].find((dialog) => dialog.matches(":modal"))?.className ?? null);
  if (!opened) return "Enter did not open a modal";
  const inside = await page.evaluate(() => Boolean(document.activeElement?.closest("dialog[open]")));
  for (let step = 0; step < 25; step += 1) await page.keyboard.press("Tab");
  const trapped = await page.evaluate(() => Boolean(document.activeElement?.closest("dialog[open]")));
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  const closed = await page.evaluate(() => ![...document.querySelectorAll("dialog[open]")].some((dialog) => dialog.matches(":modal")));
  const restored = await page.evaluate(() => Boolean(document.activeElement?.closest(".agent-badge")));
  const problems = [!inside && "focus did not move into the menu", !trapped && "Tab left the menu", !closed && "Escape did not close it", !restored && "focus did not return to the trigger"].filter(Boolean);
  return problems.length ? `${opened}: ${problems.join(", ")}` : null;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const server = await serveDist(opts.dist);
  const origin = `${server.origin}/dojo-deckbuilder/`;
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch();
  const save = veteranSave();
  try {
    for (const theme of ["light", "dark"]) {
      for (const route of A11Y_ROUTES) {
        if (opts.only && !opts.only.has(route.key)) continue;
        const lines = [];
        const desk = await open(browser, origin, save, route.hash, theme, { width: 1360, height: 900 }, false);
        const focus = await invisibleFocus(desk.page);
        if (focus.length) lines.push(`no visible focus: ${focus.join("; ")}`);
        const deskShape = await structure(desk.page);
        if (deskShape.h1 !== 1) lines.push(`${deskShape.h1} visible h1`);
        if (deskShape.main !== 1) lines.push(`${deskShape.main} main landmarks`);
        if (route.key === "home") { const menu = await agentMenuKeys(desk.page); if (menu) lines.push(`Field Agent menu: ${menu}`); }
        await desk.context.close();
        const phone = await open(browser, origin, save, route.hash, theme, { width: 390, height: 844 }, true);
        const small = await smallTargets(phone.page);
        if (small.length) lines.push(`${small.length} targets under 44px: ${small.slice(0, 8).join(", ")}${small.length > 8 ? " …" : ""}`);
        await phone.context.close();
        const narrow = await open(browser, origin, save, route.hash, theme, { width: 320, height: 640 }, false);
        const reflow = await structure(narrow.page);
        if (reflow.overflow > 1) lines.push(`320px reflow: ${reflow.overflow}px sideways scroll`);
        await narrow.context.close();
        console.log(`${lines.length ? "!" : "✓"} ${route.key} (${theme})${lines.map((line) => `\n    ${line}`).join("")}`);
      }
    }
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((error) => { console.error(error); process.exit(1); });
