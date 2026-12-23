// Shoots the Acquisition Desk (a seeded Quick Duel at the player's own Ascend, queued as a launch: #play opens the mat
// with the Upgrade desk on its Market) with the shots harness's own shoot(), at its six sizes plus 1180x820 (a tablet
// sideways) and 915x412 (a big phone sideways), light and dark, veteran and new save, full page.
//   node shoot-desk.mjs <worktree> <dist> <out> <launch.json>
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
const [WT, dist, out, launchFile] = process.argv.slice(2);
const { SIZES, shoot } = await import(`${WT}/scripts/probes/shots.mjs`);
const { loadPlaywright, serveDist, veteranSave } = await import(`${WT}/scripts/measure/perf-audit.mjs`);
const sizes = [...SIZES, { name: "tablet-landscape", width: 1180, height: 820, phone: false }, { name: "phone-landscape-915", width: 915, height: 412, phone: true }];
mkdirSync(out, { recursive: true });
const server = await serveDist(resolve(dist));
const origin = `${server.origin}${server.base}`;
const { chromium } = loadPlaywright();
const browser = await chromium.launch({ args: ["--disable-gpu", "--force-color-profile=srgb", "--disable-lcd-text", "--font-render-hinting=none", "--disable-font-subpixel-positioning", "--disable-partial-raster", "--disable-skia-runtime-opts"] });
const saves = { veteran: veteranSave(), new: null };
const launch = JSON.parse(readFileSync(launchFile, "utf8"));
const opts = { out: resolve(out), scale: 2, fullPage: true, motion: false, seed: 20261218, date: "2026-12-14T15:00:00Z", live: false, keepNotes: false, keepIntro: false, launch, clicks: [], waitFor: ".ascend-desk, .pm-desk", markLandscape: false };
const route = { hash: "#play", name: "desk" };
const lines = [];
let bad = 0;
for (const save of ["veteran", "new"]) for (const size of sizes) for (const theme of ["light", "dark"]) {
  const shot = await shoot(browser, origin, { route, size, theme, save, saved: saves[save], opts });
  if (shot.problems.length) bad += 1;
  const line = `- ${shot.file}${[...shot.problems, ...shot.warnings].length ? `: ${[...shot.problems, ...shot.warnings].join("; ")}` : ""}`;
  lines.push(line); console.log(line);
}
writeFileSync(`${out}/index.md`, `# Acquisition Desk shots\n\n${lines.join("\n")}\n`);
await browser.close(); server.close();
process.exit(bad ? 1 : 0);
