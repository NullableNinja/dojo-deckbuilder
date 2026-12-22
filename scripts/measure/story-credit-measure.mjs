// How far toward the top Clearance Level Story Mode alone can carry a player (lead, Dec 22: Story's watched Auto counts in
// full, which is safe only while Story is finite). Each fight of a chapter (its slot) pays in full once and half once
// across runs (content/packs.json earnRules.storyReplay.slotShares), so the most level credit Story can ever give is
// 1.5x the sum, over every fight slot, of what that fight pays counted toward the level. This plays every chapter's
// board on SEEDS_PER_CHAPTER seeds with the engine's own autopilot, collects the distinct fight slots met, prices each
// as a won Story bout at its difficulty played by hand (the most a bout counts), and reports the total against the
// level curve's top. Pure and deterministic.
//
//   node scripts/measure/story-credit-measure.mjs            # the live package (what players can play today)
//   node scripts/measure/story-credit-measure.mjs --all      # every act, the coming-soon ones included
import { pathToFileURL } from "node:url";
import { indexPackage } from "../../engine/story/package.mjs";
import { boutSetup, createChapterRun, step } from "../../engine/story/chapter-run.mjs";
import { autoAction } from "../../engine/story/sim.mjs";
import { arcLive } from "../../engine/story/availability.mjs";
import { loadCatalog, loadPackage } from "../lib/story-package-fs.mjs";

export const SEEDS_PER_CHAPTER = 12;
const STEP_GUARD = 4000;

/** The Story package with every act unstaged, so every chapter plays (the measure picks which arcs count). */
export function storyEnv() {
  const raw = loadPackage("act-one-invoices", ".");
  const { actStatus: _staging, ...saga } = raw.package.saga;
  return { pkg: indexPackage({ ...raw, package: { ...raw.package, saga } }), catalog: loadCatalog(".") };
}

/** The arcs players can play today (the staged package's live arcs), or every arc (`all`). */
export function measuredArcs({ all = false } = {}) {
  const live = indexPackage(loadPackage("act-one-invoices", "."));
  return [...live.arcs.values()].filter((arc) => all || arcLive(live, arc.id)).map((arc) => arc.id);
}

/** The distinct fight slots of one chapter met over `seeds`, with each slot's kind and difficulty. */
export function chapterSlots(env, arcId, chapterId, seeds = SEEDS_PER_CHAPTER) {
  const slots = new Map();
  for (let seed = 1; seed <= seeds; seed += 1) {
    let state = createChapterRun(env, { arcId, chapterId, seed });
    for (let guard = 0; guard < STEP_GUARD && state.status === "active"; guard += 1) {
      const setup = boutSetup(env, state);
      if (setup && !slots.has(setup.slot)) slots.set(setup.slot, { kind: setup.kind, difficulty: setup.difficulty });
      state = step(env, state, autoAction(env, state)).state;
    }
  }
  return slots;
}

/** What a won Story bout at `difficulty` counts toward the level, played by hand, after the day's first win. */
function countedFor(economy, difficulty) {
  const base = { mode: "quick-duel", table: "vs-bots", result: "win", rounds: 7, difficulty, promotions: 2, opponents: 1, event: "saga", day: "2027-03-02" };
  const warm = economy.applyMatchResult(economy.newCareer({ profileId: "story-credit", createdAt: "2027-03-01T09:00:00Z", rngSeed: 7 }), { ...base, matchId: "warm" }).state;
  return economy.applyMatchResult(warm, { ...base, matchId: "priced" }).payroll.counted;
}

/** The Story credit ceiling: every chapter's fight slots, their most level credit, and the share of the level curve. */
export function storyCreditCeiling(economy, env, { seeds = SEEDS_PER_CHAPTER, arcs = measuredArcs() } = {}) {
  const slotShares = economy.packs.earnRules.storyReplay.slotShares ?? [1];
  const lifetimeShare = slotShares.at(-1) > 0 ? Infinity : slotShares.reduce((sum, share) => sum + share, 0);
  const prices = new Map();
  const price = (difficulty) => { if (!prices.has(difficulty)) prices.set(difficulty, countedFor(economy, difficulty)); return prices.get(difficulty); };
  let slots = 0;
  let firstPay = 0;
  let chapters = 0;
  for (const arc of arcs.map((arcId) => env.pkg.arcs.get(arcId))) {
    for (const chapterId of arc.chapters) {
      if (!env.pkg.chapters.has(chapterId)) continue;
      chapters += 1;
      for (const { difficulty } of chapterSlots(env, arc.id, chapterId, seeds).values()) { slots += 1; firstPay += price(difficulty); }
    }
  }
  const top = economy.levels.at(-1).meritTotal;
  const ceiling = firstPay * lifetimeShare;
  return { chapters, slots, firstPay, ceiling, top, share: ceiling / top };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { economy } = await import("../../app/career/career.ts");
  const all = process.argv.includes("--all");
  const env = storyEnv();
  const result = storyCreditCeiling(economy, env, { arcs: measuredArcs({ all }) });
  const once = storyCreditCeiling(economy, env, { seeds: 1, arcs: measuredArcs({ all }) });
  console.log(`Story credit ceiling (${all ? "every act" : "live package"}, ${SEEDS_PER_CHAPTER} seeds a chapter)`);
  console.log(`  chapters ${result.chapters}, fight slots met ${result.slots}`);
  console.log(`  first pay of every fight ${result.firstPay} counted; ceiling (x slotShares) ${result.ceiling}`);
  console.log(`  top Clearance Level total ${result.top}: Story alone ${(100 * result.share).toFixed(1)}% of the way at most`);
  console.log(`  one play-through (seed 1): ${once.slots} bouts, ${once.firstPay} counted, ${(100 * once.firstPay / once.top).toFixed(1)}% of the way`);
}
