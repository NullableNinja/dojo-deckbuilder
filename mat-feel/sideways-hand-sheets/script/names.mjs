// Every fighter's name in the sideways strip: how many lines it takes and whether the clamp hides any of it.
// SIDEWAYS_DIST=<built site> node names.mjs [size,...]
import { readFileSync } from "node:fs";
import { chromium, serveDist, openState, WORKTREE } from "./mat-states.mjs";
const { cards } = JSON.parse(readFileSync(`${WORKTREE}/content/cards.json`, "utf8"));
const names = cards.filter((card) => card.cardType === "Character").map((card) => card.details?.["Card Name"] ?? card.name);
const server = await serveDist(process.env.SIDEWAYS_DIST);
const browser = await chromium.launch({ args: ["--disable-font-subpixel-positioning"] });
for (const size of (process.argv[2] ?? "667x375,844x390,915x412,932x430").split(",")) {
  const [width, height] = size.split("x").map(Number);
  const { context, page } = await openState(browser, `${server.origin}${server.base}`, { width, height, theme: "light", state: "hand-5", scale: 1 });
  const result = await page.evaluate((names) => names.map((text) => {
    const name = document.querySelector(".phone-mat .pm-hud--ai .pm-hud-name > b");
    name.textContent = text;
    const lines = Math.round(name.scrollHeight / parseFloat(getComputedStyle(name).lineHeight));
    return { text, lines, hidden: name.scrollHeight > name.clientHeight + 1 || name.scrollWidth > name.clientWidth + 1, width: Math.round(name.getBoundingClientRect().width) };
  }), names);
  const over = result.filter((entry) => entry.hidden);
  console.log(size, `widest ${Math.max(...result.map((entry) => entry.width))}px`, `${result.filter((entry) => entry.lines === 2).length} on two lines`, over.length ? `CLAMPED: ${over.map((entry) => `${entry.text} (${entry.lines})`).join("; ")}` : "none clamped");
  await context.close();
}
await browser.close(); server.close();
