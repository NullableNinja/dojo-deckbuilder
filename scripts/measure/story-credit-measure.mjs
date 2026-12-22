// How far toward the top Clearance Level Story Mode alone can carry a player, computed from the content (lead, Dec 22).
// Each fight of a chapter (its slot, engine/story/spaces.mjs boutSlot) pays its wins and its losses each in full once and
// half once across runs (content/packs.json earnRules.storyReplay.slotShares), and slots are keyed by the chapter's
// structure, never the dice: its docket (fights.count fights, the elite, the boss), the Carbon challenges each lap's
// mutations add, and the fights its reachable events deal. So the most level credit Story can ever give is a sum over
// that structure, priced through the real payroll as Story bouts played by hand. "One play-through" prices one win
// of each docket fight and the boss only (what a first run through must play). Pure and deterministic.
//
//   node scripts/measure/story-credit-measure.mjs            # the arcs players can play today
//   node scripts/measure/story-credit-measure.mjs --all      # every act, the coming-soon ones included
import { pathToFileURL } from "node:url";
import { indexPackage } from "../../engine/story/package.mjs";
import { arcLive } from "../../engine/story/availability.mjs";
import { loadCatalog, loadPackage } from "../lib/story-package-fs.mjs";

const PACKAGE = "act-one-invoices";

/** The Story package with every act unstaged, so every chapter's content is read (the measure picks which arcs count). */
export function storyEnv() {
  const raw = loadPackage(PACKAGE, ".");
  const { actStatus: _staging, ...saga } = raw.package.saga;
  return { pkg: indexPackage({ ...raw, package: { ...raw.package, saga } }), catalog: loadCatalog(".") };
}

/** The arcs players can play today (the staged package's live arcs), or every arc (`all`). */
export function measuredArcs({ all = false } = {}) {
  const live = indexPackage(loadPackage(PACKAGE, "."));
  return [...live.arcs.values()].filter((arc) => all || arcLive(live, arc.id)).map((arc) => arc.id);
}

/** The fight kinds an event can deal (its `bout.now` effects, at any depth of its options). */
function eventBouts(node, found = []) {
  if (Array.isArray(node)) for (const item of node) eventBouts(item, found);
  else if (node && typeof node === "object") {
    if (node.kind === "bout.now") found.push(node.bout ?? "carbon");
    for (const value of Object.values(node)) eventBouts(value, found);
  }
  return found;
}

/** The difficulty a fight of `kind` is dealt at in `chapter` (engine/story/bouts.mjs difficultyFor). */
function difficultyOf(pkg, chapter, kind) {
  const ladder = pkg.rules.difficulties;
  const fights = chapter.bouts.fights?.difficulty ?? ladder[0];
  const step = (from, steps) => ladder[Math.min(ladder.length - 1, ladder.indexOf(from) + steps)] ?? from;
  if (kind === "elite") return chapter.bouts.elite?.difficulty ?? step(fights, chapter.bouts.elite?.difficultySteps ?? 1);
  if (kind === "boss") return chapter.bouts.boss.difficulty ?? step(fights, 1);
  return fights;
}

/** Carbon challenge spaces on the board by lap: each lap mutation that makes one adds a space that stays. */
function carbonSpaces(pkg, chapter) {
  const laps = chapter.laps?.max ?? pkg.rules.laps.max;
  const makesCarbon = (mutation) => (mutation.effects ?? []).filter((effect) => effect.tileKind === "carbon").length;
  const perLap = [];
  let spaces = 0;
  for (let lap = 1; lap <= laps; lap += 1) {
    if (lap > 1 && chapter.laps?.defaultMutations !== false) spaces += pkg.rules.lapMutations.reduce((sum, mutation) => sum + makesCarbon(mutation), 0);
    spaces += (chapter.laps?.mutations ?? []).filter((mutation) => mutation.onLap === lap).reduce((sum, mutation) => sum + makesCarbon(mutation), 0);
    perLap.push(spaces);
  }
  return perLap;
}

/** The events a chapter's runs can draw: its own pool, its act's, the global pool and every event set. */
function reachableEvents(pkg, chapterId, chapter) {
  const pools = [`chapter:${chapterId}`, `act:${chapter.events?.act ?? ""}`, "global", ...[...pkg.pools.keys()].filter((key) => key.startsWith("set:"))];
  return [...new Set(pools.flatMap((key) => pkg.pools.get(key) ?? []))].map((id) => pkg.events.get(id)).filter(Boolean);
}

/** Every fight slot of a chapter, by its structure: `{ slot, kind, difficulty, docket }`. */
export function chapterSlots(pkg, chapterId) {
  const chapter = pkg.chapters.get(chapterId);
  const slot = (id, kind, docket = false) => ({ slot: id, kind, difficulty: difficultyOf(pkg, chapter, kind), docket });
  const slots = [];
  for (let n = 1; n <= (chapter.bouts.fights?.count ?? 0); n += 1) slots.push(slot(`fight${n}`, "fight", true));
  if (chapter.bouts.elite) slots.push(slot("elite1", "elite"));
  slots.push(slot("boss", "boss", true));
  carbonSpaces(pkg, chapter).forEach((spaces, index) => { for (let n = 1; n <= spaces; n += 1) slots.push(slot(`lap${index + 1}:carbon${n}`, "carbon")); });
  for (const event of reachableEvents(pkg, chapterId, chapter)) {
    const kinds = eventBouts(event.options);
    if (kinds.length) slots.push(slot(`event:${event.id}`, kinds.includes("elite") ? "elite" : kinds[0]));
  }
  return slots;
}

/** What a Story bout at `difficulty` counts toward the level, played by hand, after the day's first win. */
function countedFor(economy, difficulty, result) {
  const base = { mode: "quick-duel", table: "vs-bots", rounds: 7, difficulty, promotions: 2, opponents: 1, event: "saga", day: "2027-03-02" };
  const warm = economy.applyMatchResult(economy.newCareer({ profileId: "story-credit", createdAt: "2027-03-01T09:00:00Z", rngSeed: 7 }), { ...base, result: "win", matchId: "warm" }).state;
  return economy.applyMatchResult(warm, { ...base, result, matchId: "priced" }).payroll.counted;
}

/** Story's level-credit ceiling over `arcs`: its slots, one play-through, the most it can ever count, and their shares. */
export function storyCreditCeiling(economy, env, { arcs = measuredArcs() } = {}) {
  const slotShares = economy.packs.earnRules.storyReplay.slotShares ?? [1];
  const lifetime = slotShares.at(-1) > 0 ? Infinity : slotShares.reduce((sum, share) => sum + share, 0);
  const prices = new Map();
  const price = (difficulty, result) => { const key = `${difficulty}:${result}`; if (!prices.has(key)) prices.set(key, countedFor(economy, difficulty, result)); return prices.get(key); };
  let chapters = 0;
  let slots = 0;
  let firstPlay = 0;
  let ceiling = 0;
  for (const arc of arcs.map((arcId) => env.pkg.arcs.get(arcId))) {
    for (const chapterId of arc.chapters.filter((id) => env.pkg.chapters.has(id))) {
      chapters += 1;
      for (const entry of chapterSlots(env.pkg, chapterId)) {
        slots += 1;
        if (entry.docket) firstPlay += price(entry.difficulty, "win");
        ceiling += lifetime * (price(entry.difficulty, "win") + price(entry.difficulty, "loss"));
      }
    }
  }
  const top = economy.levels.at(-1).meritTotal;
  return { chapters, slots, firstPlay, ceiling, top, firstPlayShare: firstPlay / top, share: ceiling / top };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { economy } = await import("../../app/career/career.ts");
  const all = process.argv.includes("--all");
  const result = storyCreditCeiling(economy, storyEnv(), { arcs: measuredArcs({ all }) });
  console.log(`Story credit from content (${all ? "every act" : "the arcs live today"})`);
  console.log(`  chapters ${result.chapters}, fight slots ${result.slots}`);
  console.log(`  one play-through (each docket fight and the boss won once): ${result.firstPlay} counted, ${(100 * result.firstPlayShare).toFixed(1)}% of ${result.top}`);
  console.log(`  ceiling (every slot's wins and losses, full then half): ${Math.round(result.ceiling)} counted, ${(100 * result.share).toFixed(1)}%`);
}
