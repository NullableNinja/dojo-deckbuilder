// The card detail's left column: the gap between the card and its star row (Use the star…), per size and theme.
// SIDEWAYS_DIST=<built site> node star-gap.mjs
import { chromium, serveDist, openState } from "./mat-states.mjs";
const server = await serveDist(process.env.SIDEWAYS_DIST);
const browser = await chromium.launch();
for (const [width, height] of [[667, 375], [844, 390], [915, 412], [932, 430]]) for (const theme of ["light", "dark"]) {
  const { context, page } = await openState(browser, `${server.origin}${server.base}`, { width, height, theme, state: "read-5", scale: 1 });
  console.log(`${width}x${height} ${theme}`, JSON.stringify(await page.evaluate(() => {
    const box = (sel) => document.querySelector(sel)?.getBoundingClientRect();
    const face = box(".card-inspector-print"), wrap = box(".card-inspector-card-wrap"), row = box(".card-inspector-save-row"), stage = box(".card-inspector-card-stage");
    return { face: [Math.round(face.top), Math.round(face.bottom), Math.round(face.width)], wrap: [Math.round(wrap.top), Math.round(wrap.bottom)], row: [Math.round(row.top), Math.round(row.bottom)], gap: Math.round(row.top - face.bottom), stage: Math.round(stage.bottom) };
  })));
  await context.close();
}
await browser.close(); server.close();
