// Seeded probe for "Ask me on boons" (x-factor proposal 8, lane L15): shoots three Ladder states at the six
// definition-of-done sizes in light and dark, through the repo's own screenshot harness (scripts/probes/shots.mjs
// `shoot`, so the seed, frozen clock, reduced motion and full-page capture are the harness's). Each state is a Level 30
// save (the harness's veteran) plus a seeded Ladder run and saved Standing Orders, written before the page loads:
//   orders      a run at its first bout; the Standing Orders sheet opened from the bout and scrolled down to its last row
//               (a tap on their heading, which changes nothing), so the new switch (Off) is in view.
//   boon-stop   a run one stop before its first boon, already on orders with the switch On and the Brief view: the
//               saved chain resumes on load, answers the event and hands the boon back (the fan, on a phone).
//   after-pick  the same, then the first offer is tapped: the chain carries on and the shot waits for its next handoff
//               (its log then holds the bouts it played after the pick).
// Usage (from the worktree whose build is served):
//   node --experimental-strip-types --no-warnings ladder-boons-probe.mjs --repo <worktree> --base <url> --out <dir>
//        [--states orders,boon-stop,after-pick] [--sizes phone-360,...] [--themes light,dark] [--first-screen yes]
// --first-screen yes: the screen as the player sees it (no full-page capture), to show what is in view unscrolled.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const args = Object.fromEntries(process.argv.slice(2).reduce((pairs, entry, index, all) => (entry.startsWith("--") ? [...pairs, [entry.slice(2), all[index + 1]]] : pairs), []));
const repo = resolve(args.repo);
const out = resolve(args.out);
const states = (args.states ?? "orders,boon-stop,after-pick").split(",");
mkdirSync(out, { recursive: true });

const { shoot, routeOf, SIZES } = await import(join(repo, "scripts/probes/shots.mjs"));
const { loadPlaywright } = await import(join(repo, "scripts/measure/perf-audit.mjs"));
const { savedFor } = await import("./ladder-boons-saves.mjs");
const DATE = "2026-12-14T15:00:00Z";
const STEPS = {
  orders: { clicks: [".field-orders-link", ".orders-sheet legend:has-text(\"While it plays\")"], waitFor: ".orders-sheet[open]" },
  "boon-stop": { clicks: [], waitFor: ".chain-stop" },
  "after-pick": { clicks: [".field-stage .field-offer"], waitFor: ".chain-stop ~ .orders-log .orders-log__line.is-fight" },
};

const sizes = args.sizes ? SIZES.filter((size) => args.sizes.split(",").includes(size.name)) : SIZES;
const themes = (args.themes ?? "light,dark").split(",");
const { chromium } = loadPlaywright();
const browser = await chromium.launch({ args: ["--disable-gpu", "--force-color-profile=srgb", "--disable-lcd-text", "--font-render-hinting=none", "--disable-partial-raster", "--disable-skia-runtime-opts"] });
const shots = [];
try {
  for (const state of states) for (const size of sizes) for (const theme of themes) {
    const opts = { out, scale: 2, fullPage: args["first-screen"] === undefined, motion: false, seed: 20261218, date: DATE, live: false, keepNotes: false, launch: null, markLandscape: false, clicks: STEPS[state].clicks, waitFor: STEPS[state].waitFor };
    const shot = await shoot(browser, args.base, { route: routeOf("#ladder"), size, theme, save: state, saved: await savedFor(repo, state), opts });
    shots.push(shot);
    console.log(`${shot.problems.length ? "✗" : "✓"} ${shot.file}${[...shot.problems, ...shot.warnings].length ? `: ${[...shot.problems, ...shot.warnings].join("; ")}` : ""}`);
  }
} finally { await browser.close(); }
writeFileSync(join(out, "index.md"), `# Ladder: Ask me on boons (probe)\n\n${shots.map((shot) => `- [${shot.file}](${shot.file})${[...shot.problems, ...shot.warnings].length ? `: ${[...shot.problems, ...shot.warnings].join("; ")}` : ""}`).join("\n")}\n`);
