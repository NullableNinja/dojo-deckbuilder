#!/usr/bin/env node
// Browser check that the screenshot harness deals the same random picks every run (scripts/probes/shots.mjs), in the
// harness's own seeded context (shotContext: seeded randomness, fixed clock, the veteran save) on a built site:
// - the bout #play's Start deals (the seed of the duel the mat saves before its first move),
// - the Boss ladder Your ladder deals (#play/boss-blitz: a Random team, then the Bosses Enter Boss room deals),
// - the Friends page's default fighters (#play/friend).
// Half the runs read as soon as the page shows them, while it is still loading, half once the page settled. Every run, in
// light and in dark, must read the same, or two shot runs of one build can show different pages. The speed lane's report
// on PR #249: the mat drew its seed again when React ran its opening render twice (app/mat/mat-session.ts now deals once
// per launch); the Friends page draws its fighters after the first render (app/platform/use-drawn-once.ts). The
// Boss preview's ladder was checked here until Bosses V3 went live and the Preview tab folded into Your ladder.
//
//   npm run build && npm run shots:deal-check -- [--dist dist] [--runs 8]
import { resolve } from "node:path";
import { loadPlaywright, serveDist, veteranSave } from "../measure/perf-audit.mjs";
import { SIZES, parseArgs, settle, shotContext } from "./shots.mjs";

const args = process.argv.slice(2);
const option = (name, fallback) => { const at = args.indexOf(name); return at >= 0 ? args[at + 1] : fallback; };
const runs = Number(option("--runs", 8));
if (!Number.isInteger(runs) || runs < 2) throw new Error("--runs must be a whole number, 2 or more");
const opts = { ...parseArgs(["--routes", "play"]), scale: 1 };
const sized = (name) => SIZES.find((entry) => entry.name === name);
const saved = veteranSave();

/** Each random pick to check: where it shows, and how to read it once there (`settled`: after the page settled). */
const PICKS = [
  {
    name: "the bout #play's Start deals", route: "#play", size: sized("phone-390"),
    async read(page) {
      await page.getByRole("button", { name: /^Start\b/i }).first().click({ timeout: 30_000 });
      const handle = await page.waitForFunction(() => {
        const key = Object.keys(localStorage).find((name) => name.endsWith("ddb-engine-duel"));
        return key ? JSON.parse(localStorage.getItem(key)).setup.seed : null;
      }, null, { timeout: 30_000 });
      return String(await handle.jsonValue());
    },
  },
  {
    name: "the Boss ladder Your ladder deals", route: "#play/boss-blitz", size: sized("phone-390"),
    async read(page) {
      await page.getByRole("button", { name: /^Random\b/i }).first().click({ timeout: 30_000 });
      await page.getByRole("button", { name: /^Enter Boss room\b/i }).first().click({ timeout: 30_000 });
      const handle = await page.waitForFunction(() => {
        const key = Object.keys(localStorage).find((name) => name.endsWith("ddb-engine-duel"));
        const setup = key ? JSON.parse(localStorage.getItem(key)).setup : null;
        return setup?.bossEncounters ? [...(setup.rosters?.[0] ?? setup.team ?? []), ...setup.bossEncounters.map((encounter) => encounter.id)].join(", ") : null;
      }, null, { timeout: 30_000 });
      return String(await handle.jsonValue());
    },
  },
  {
    // Each Friends picker is a fighter chip (app/ui/fighter-picker-chip.tsx): a button named by its label and the chosen
    // fighter, as a screen reader reads it ("Player 1 fights as Margo"). No chip, or one that has not chosen, fails at
    // once with what it found, rather than waiting out a timeout.
    name: "the Friends page's default fighters", route: "#play/friend", size: sized("desktop"),
    async read(page) {
      const chips = page.locator(".friend-picker .fighter-pick-chip");
      await chips.first().waitFor({ timeout: 15_000 }).catch(() => {
        throw new Error("the Friends page shows no fighter chip (.friend-picker .fighter-pick-chip) within 15s: has the picker changed again?");
      });
      const names = await chips.evaluateAll((buttons) => buttons.map((button) => (button.getAttribute("aria-labelledby") ?? "").split(" ")
        .map((id) => document.getElementById(id)?.textContent?.trim() ?? "").filter(Boolean).join(" ").replace(/\s*Change\s*›?$/, "")));
      const unchosen = names.filter((name) => !name || /Choose a fighter/.test(name));
      if (unchosen.length) throw new Error(`the Friends page has a fighter chip with no fighter chosen (${names.join(" | ")})`);
      return names.join(", ");
    },
  },
];

async function readPick(browser, origin, pick, theme, settled) {
  const context = await shotContext(browser, { size: pick.size, theme, saved, opts });
  try {
    const page = await context.newPage();
    await page.goto(`${origin}${pick.route}`);
    if (settled) await settle(page);
    return await pick.read(page);
  } finally {
    await context.close();
  }
}

const server = await serveDist(resolve(option("--dist", "dist")));
const browser = await loadPlaywright().chromium.launch();
let failed = false;
try {
  for (const pick of PICKS) {
    const read = [];
    // A run that cannot read the pick at all stops that pick: the other runs would only fail the same way, slowly.
    runs: for (const theme of opts.themes) for (let run = 1; run <= runs; run += 1) {
      const settled = run % 2 === 0;
      const value = await readPick(browser, `${server.origin}${server.base}`, pick, theme, settled).catch((error) => `failed: ${String(error.message ?? error).split("\n")[0]}`);
      read.push(value);
      console.log(`  ${pick.name}, ${theme} run ${run} (${settled ? "after the page settled" : "as soon as it shows"}): ${value}`);
      if (value.startsWith("failed:")) break runs;
    }
    const values = new Set(read);
    const ok = values.size === 1 && !read.some((value) => value.startsWith("failed:") || !value);
    if (!ok) failed = true;
    console.log(ok ? `✓ ${pick.name}: the same in ${read.length} runs (${read[0]})` : `✗ ${pick.name}: ${values.size} different in ${read.length} runs: ${[...values].join(" | ")}`);
  }
} finally {
  await browser.close();
  server.close();
}
if (failed) process.exit(1);
