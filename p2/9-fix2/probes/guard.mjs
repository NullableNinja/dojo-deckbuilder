// The Guarded outline's computed colour and offset against the bar's ink border, light and dark.
import { browser, openMat, SIZES, launchAt } from "./hud-lib.mjs";
const b = await browser();
for (const theme of ["light", "dark"]) {
  const { page, context } = await openMat(b, process.env.BASE, { size: SIZES.tablet, theme, launch: launchAt(28, 27) });
  console.log(theme, JSON.stringify(await page.evaluate(() => { const hud = document.querySelector(".battle-hud-fighter--player"); hud.classList.add("hp-guarded"); const bar = getComputedStyle(hud.querySelector(".hp-row > i")); return { outline: bar.outlineColor, offset: bar.outlineOffset, border: bar.borderTopColor }; })));
  await context.close();
}
await b.close();
