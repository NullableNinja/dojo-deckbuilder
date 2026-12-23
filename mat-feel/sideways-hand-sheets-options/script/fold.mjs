// Where the mat menu's buttons and the card sheet's rules land against the fold, per variant and size.
import { readFileSync } from "node:fs";
import { chromium, serveDist, openState } from "./mat-states.mjs";
const server = await serveDist("/tmp/claude-0/s/323206770752/scratchpad/sideways-dist");
const browser = await chromium.launch();
for (const variant of ["before", "option-a", "option-b"]) for (const [width, height] of [[844, 390], [915, 412], [667, 375]]) {
  const css = variant === "before" ? null : readFileSync(`./${variant}.css`, "utf8");
  const row = [variant, `${width}x${height}`];
  for (const state of ["menu-5", "read-5", "choice-8"]) {
    const { context, page } = await openState(browser, `${server.origin}${server.base}`, { width, height, theme: "light", state, scale: 1, css });
    row.push(await page.evaluate((state) => {
      const r = (sel) => { const n = document.querySelector(sel); if (!n) return "none"; const b = n.getBoundingClientRect(); return `${Math.round(b.x)},${Math.round(b.y)}..${Math.round(b.bottom)}`; };
      if (state === "menu-5") return `back-to-fight ${r(".pm-menu footer .primary")} leave ${r(".pm-menu .pm-leave")}`;
      if (state === "read-5") return `close ${r(".card-inspector-close")} rules-panel ${r(".card-inspector-pages .page-tabpanel")}`;
      return `auto ${r(".qd-choice__auto")} sheet ${r(".qd-choice__sheet")} low ${r(".qd-choice__zones button:last-child")}`;
    }, state));
    await context.close();
  }
  console.log(row.join(" | "));
}
await browser.close(); server.close();
