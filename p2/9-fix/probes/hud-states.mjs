// PR 293 fix probe: the table HUD's HP bar at tablet and desktop, light and dark, in each health tier (real HP set by a
// launch position) and with Guarded, Rushed and Creased (the classes and the shield mat-hud.tsx renders for them, added to
// both fighters of the healthy table; mat-hud.tsx is the same on main and the branch). Then the result screen's HP bar
// in each tier. Writes <OUT>/<state>-<size>-<theme>.png (viewport) and hud-*/result-* crops, plus the computed colours.
import { mkdirSync, writeFileSync } from "node:fs";
import { browser, openMat, SIZES, launchAt } from "./hud-lib.mjs";
const BASE = process.env.BASE, OUT = process.env.OUT;
mkdirSync(OUT, { recursive: true });
const TIERS = { healthy: [28, 27], warning: [15, 18], critical: [6, 9] };
const STATUSES = ["guarded", "rushed", "creased"];
const report = [];

async function setStatus(page, mood) {
  await page.evaluate((mood) => {
    for (const hud of document.querySelectorAll(".battle-hud-fighter")) {
      for (const name of [...hud.classList]) if (/^hp-(frozen|shocked|poisoned|burning|guarded|bleeding|soaked|creased|rushed)$/.test(name)) hud.classList.remove(name);
      for (const layer of hud.querySelectorAll(".hp-shield, .hp-drips, .hp-sparks, .hp-bubbles, .hp-flames, .hp-frost, .hp-wave")) layer.remove();
      hud.classList.add(`hp-${mood}`);
      if (mood === "guarded") { const shield = document.createElement("b"); shield.className = "hp-shield"; shield.title = "Guarded: damage is reduced"; shield.textContent = "⛨"; hud.querySelector(".hp-row").insertBefore(shield, hud.querySelector(".hp-row > i").nextSibling); }
    }
  }, mood);
  await page.waitForTimeout(300);
}

async function measure(page) {
  return page.evaluate(() => [...document.querySelectorAll(".battle-hud-fighter")].map((hud) => {
    const shield = hud.querySelector(".hp-shield");
    const fill = hud.querySelector("em.hp-fill");
    return { classes: [...hud.classList].filter((c) => /^hp-/.test(c)).join(" "), fill: getComputedStyle(fill).backgroundColor, before: getComputedStyle(fill, "::before").backgroundImage.slice(0, 120), track: getComputedStyle(hud.querySelector(".hp-row > i")).backgroundColor, shield: shield ? { glyph: getComputedStyle(shield).color, fill: getComputedStyle(shield).backgroundColor } : null };
  }));
}

async function capture(page, name) {
  await page.screenshot({ path: `${OUT}/${name}.png`, animations: "disabled", caret: "hide" });
  const box = await page.locator(".battle-versus-hud").boundingBox();
  await page.screenshot({ path: `${OUT}/hud-${name}.png`, animations: "disabled", caret: "hide", clip: { x: Math.max(0, box.x - 12), y: Math.max(0, box.y - 12), width: box.width + 24, height: box.height + 24 } });
}

const b = await browser();
for (const size of Object.values(SIZES)) for (const theme of ["light", "dark"]) {
  for (const [tier, [hp, opponentHp]] of Object.entries(TIERS)) {
    const { page, context } = await openMat(b, BASE, { size, theme, launch: launchAt(hp, opponentHp) });
    report.push({ state: tier, size: size.name, theme, huds: await measure(page) });
    await capture(page, `${tier}-${size.name}-${theme}`);
    if (tier === "healthy") for (const mood of STATUSES) {
      await setStatus(page, mood);
      report.push({ state: mood, size: size.name, theme, huds: await measure(page) });
      await capture(page, `${mood}-${size.name}-${theme}`);
    }
    await context.close();
  }
}
writeFileSync(`${OUT}/hud-colours.json`, JSON.stringify(report, null, 1));
await b.close();
console.log("done", report.length);
