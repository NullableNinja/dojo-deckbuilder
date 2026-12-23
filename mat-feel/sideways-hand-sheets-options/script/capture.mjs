// Shoots the study's states for one variant: node capture.mjs <before|option-a|option-b> OUT_DIR [state,...] [size,...]
// before: main as built. option-a / option-b: main with that option's prototype CSS injected (option-*.css beside this).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, serveDist, openState, measure } from "./mat-states.mjs";

const SIZES = { "844x390": [844, 390], "915x412": [915, 412], "740x360": [740, 360], "667x375": [667, 375], "932x430": [932, 430] };
const [variant, out, states = "hand-5,hand-8,stand-8,choice-8,menu-5,read-5", sizes = "844x390,915x412"] = process.argv.slice(2);
const css = variant === "before" ? null : readFileSync(new URL(`./${variant}.css`, import.meta.url), "utf8");
mkdirSync(out, { recursive: true });
const server = await serveDist(process.env.SIDEWAYS_DIST ?? "/tmp/claude-0/s/323206770752/scratchpad/sideways-dist");
const browser = await chromium.launch({ args: ["--disable-font-subpixel-positioning"] });
const results = existsSync(join(out, "measurements.json")) ? JSON.parse(readFileSync(join(out, "measurements.json"), "utf8")) : {};
try {
  for (const size of sizes.split(",")) for (const theme of ["light", "dark"]) for (const state of states.split(",")) {
    const [width, height] = SIZES[size];
    const name = `${state}-${size}-${theme}`;
    const { context, page } = await openState(browser, `${server.origin}${server.base}`, { width, height, theme, state, css });
    results[name] = await page.evaluate(measure);
    await page.screenshot({ path: join(out, `${name}.png`), animations: "disabled", caret: "hide" });
    await context.close();
    console.log(name, results[name].cardWidth, results[name].cards.map((c) => `${c.w}x${c.h}/${c.tap}`).join(" "), results[name].sheet ? `sheet ${results[name].sheet.h}/${results[name].sheet.scrollHeight}` : "");
  }
} finally {
  writeFileSync(join(out, "measurements.json"), `${JSON.stringify(results, null, 1)}\n`);
  await browser.close(); server.close();
}
