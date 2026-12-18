// PR 293, second review: the table HUD's HP bar at tablet and desktop, light and dark, reduced motion on and off, in each
// health tier (real HP from a launch position) with no status and with each status the bar draws (the classes and
// elements mat-hud.tsx renders for it, added to both fighters; mat-hud.tsx is the same on main and the branch). The heal
// flash is held at its peak (90%) on both sides. Writes HUD crops <OUT>/<tier>-<status>-<size>-<theme>-<motion>.png and,
// from the computed colours, the contrast of each status layer's darkest stroke against the tier fill.
import { mkdirSync, writeFileSync } from "node:fs";
import { browser, openMat, SIZES, launchAt } from "./hud-lib.mjs";
const BASE = process.env.BASE, OUT = process.env.OUT;
mkdirSync(OUT, { recursive: true });
const TIERS = { healthy: [28, 27], warning: [15, 18], critical: [6, 9] };
const STATUSES = ["none", "rushed", "creased", "frozen", "soaked", "shocked", "poisoned", "bleeding", "burning", "guarded", "heal"];
const report = [];

async function setStatus(page, status) {
  await page.evaluate((status) => {
    const make = (tag, className, children = 0) => { const el = document.createElement(tag); el.className = className; for (let n = 0; n < children; n += 1) el.append(document.createElement("i")); return el; };
    for (const hud of document.querySelectorAll(".battle-hud-fighter")) {
      for (const name of [...hud.classList]) if (/^hp-(frozen|shocked|poisoned|burning|guarded|bleeding|soaked|creased|rushed)$/.test(name)) hud.classList.remove(name);
      for (const layer of hud.querySelectorAll(".hp-shield, .hp-drips, .hp-sparks, .hp-bubbles, .hp-flames, .hp-frost, .hp-wave, .hp-heal")) layer.remove();
      if (status === "none") continue;
      const fill = hud.querySelector("em.hp-fill"), bar = hud.querySelector(".hp-row > i"), row = hud.querySelector(".hp-row");
      if (status !== "heal") hud.classList.add(`hp-${status}`);
      if (status === "poisoned") { const bubbles = make("span", "hp-bubbles", 7); [...bubbles.children].forEach((bubble, index) => { bubble.style.left = `${8 + index * 13}%`; bubble.style.animationDelay = `${(index * 370) % 2100}ms`; }); fill.append(bubbles); }
      if (status === "burning") { fill.append(make("span", "hp-flames")); row.append(make("span", "hp-sparks", 4)); }
      if (status === "frozen") fill.append(make("span", "hp-frost"));
      if (status === "soaked") fill.append(make("span", "hp-wave"));
      if (status === "guarded") { const shield = make("b", "hp-shield"); shield.title = "Guarded: damage is reduced"; shield.textContent = "⛨"; bar.after(shield); }
      if (status === "bleeding") row.append(make("span", "hp-drips", 3));
      if (status === "heal") bar.append(make("span", "hp-heal"));
    }
  }, status);
  await page.waitForTimeout(250);
}

/** Every colour in a computed value, as [r, g, b, a]. */
const colours = (value) => [...value.matchAll(/rgba?\(([^)]+)\)/g)].map(([, inner]) => inner.split(",").map(Number));
async function measure(page, status) {
  return page.evaluate((status) => {
    const hud = document.querySelector(".battle-hud-fighter--player");
    const fill = hud.querySelector("em.hp-fill");
    const layer = { frozen: [".hp-frost"], soaked: [".hp-wave"], burning: [".hp-flames"], guarded: [".hp-shield"], heal: [".hp-heal"] }[status];
    const style = layer ? getComputedStyle(hud.querySelector(layer[0])) : getComputedStyle(fill, "::before");
    return { fill: getComputedStyle(fill).backgroundColor, image: style.backgroundImage, colour: style.backgroundColor, border: style.borderTopColor, borderWidth: style.borderTopWidth, shadow: style.boxShadow, content: style.content };
  }, status);
}

const b = await browser();
for (const size of Object.values(SIZES)) for (const theme of ["light", "dark"]) for (const motion of [false, true]) for (const [tier, [hp, opponentHp]] of Object.entries(TIERS)) {
  const { page, context } = await openMat(b, BASE, { size, theme, launch: launchAt(hp, opponentHp), motion });
  await page.addStyleTag({ content: ".hp-heal { animation: none !important; opacity: .9 !important; }" });
  const box = await page.locator(".battle-versus-hud").boundingBox();
  for (const status of STATUSES) {
    await setStatus(page, status);
    const name = `${tier}-${status}-${size.name}-${theme}-${motion ? "motion" : "reduced"}`;
    await page.screenshot({ path: `${OUT}/${name}.png`, animations: "disabled", caret: "hide", clip: { x: Math.max(0, box.x - 12), y: Math.max(0, box.y - 12), width: box.width + 24, height: box.height + 24 } });
    if (status !== "none") report.push({ tier, status, size: size.name, theme, motion, ...(await measure(page, status)) });
  }
  await context.close();
}
writeFileSync(`${OUT}/hud-matrix.json`, JSON.stringify(report, null, 1));
await b.close();
console.log("done", report.length);
