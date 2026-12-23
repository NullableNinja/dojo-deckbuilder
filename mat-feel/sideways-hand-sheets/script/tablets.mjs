// The mat on a tablet, both ways up (1180x820 and 820x1180), light and dark, with the sideways study's hands of 5 and 8,
// shot by the PR harness's own shoot() (full page): proof that the sideways rules never reach a tablet.
// SIDEWAYS_DIST=<built site> node tablets.mjs OUT_DIR
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium, serveDist, WORKTREE } from "./mat-states.mjs";
const { parseArgs, routeOf, shoot } = await import(`${WORKTREE}/scripts/probes/shots.mjs`);
const { veteranSave } = await import(`${WORKTREE}/scripts/measure/perf-audit.mjs`);
const { sidewaysLaunch } = await import(`${WORKTREE}/tests/fixtures/sideways-hands.mjs`);

const [out] = process.argv.slice(2);
const SIZES = [{ name: "tablet-1180x820", width: 1180, height: 820, phone: false }, { name: "tablet-820x1180", width: 820, height: 1180, phone: false }];
const server = await serveDist(process.env.SIDEWAYS_DIST);
const browser = await chromium.launch({ args: ["--disable-font-subpixel-positioning"] });
let problems = 0;
try {
  for (const count of [5, 8]) for (const size of SIZES) for (const theme of ["light", "dark"]) {
    const opts = { ...parseArgs(["--routes", "play", "--full-page"]), out: join(out, `hand-${count}`), launch: sidewaysLaunch(count) };
    mkdirSync(opts.out, { recursive: true });
    const shot = await shoot(browser, `${server.origin}${server.base}`, { route: routeOf("play"), size, theme, save: "veteran", saved: veteranSave(), opts });
    problems += shot.problems.length;
    console.log(`hand-${count}/${shot.file}`, shot.problems.join("; ") || "ok");
  }
} finally {
  await browser.close(); server.close();
}
process.exit(problems ? 1 : 0);
