// Shoots the match result (a finished Quick Duel queued as a launch, #play) with the shots harness's own shoot(),
// at its six sizes plus 915x412 (a big phone sideways) and 1180x820 (a tablet sideways), both themes, both saves.
//   node shoot-result.mjs <dist> <out> [launch names: loss,auto]
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
const WT = "/tmp/claude-0/s/323206770752/scratchpad/wt-result";
const { SIZES, shoot, routeOf } = await import(`${WT}/scripts/probes/shots.mjs`);
const { loadPlaywright, serveDist, veteranSave } = await import(`${WT}/scripts/measure/perf-audit.mjs`);
const [dist, out, names = "loss,auto"] = process.argv.slice(2);
const sizes = [...SIZES, { name: "phone-landscape-915", width: 915, height: 412, phone: true }, { name: "tablet-landscape", width: 1180, height: 820, phone: false }];
mkdirSync(out, { recursive: true });
const server = await serveDist(resolve(dist));
const origin = `${server.origin}${server.base}`;
const { chromium } = loadPlaywright();
const browser = await chromium.launch({ args: ["--disable-gpu", "--force-color-profile=srgb", "--disable-lcd-text", "--font-render-hinting=none", "--disable-font-subpixel-positioning", "--disable-partial-raster", "--disable-skia-runtime-opts"] });
const saves = { veteran: veteranSave(), new: null };
const lines = [];
let bad = 0;
for (const name of names.split(",")) {
  const launch = JSON.parse(readFileSync(`/tmp/claude-0/s/323206770752/scratchpad/rsl/${name}.json`, "utf8"));
  const opts = { out: resolve(out), scale: 2, fullPage: true, motion: false, seed: 20261218, date: "2026-12-14T15:00:00Z", live: false, keepNotes: false, keepIntro: false, launch, clicks: [], waitFor: ".mr-paper", markLandscape: false };
  const route = { hash: "#play", name: `result-${name}` };
  for (const save of ["veteran", "new"]) for (const size of sizes) for (const theme of ["light", "dark"]) {
    const shot = await shoot(browser, origin, { route, size, theme, save, saved: saves[save], opts });
    if (shot.problems.length) bad += 1;
    lines.push(`- ${shot.file}${[...shot.problems, ...shot.warnings].length ? `: ${[...shot.problems, ...shot.warnings].join("; ")}` : ""}`);
  }
}
writeFileSync(`${out}/index.md`, `# Result screen shots\n\n${lines.join("\n")}\n`);
console.log(lines.join("\n"));
await browser.close(); server.close();
process.exit(bad ? 1 : 0);
