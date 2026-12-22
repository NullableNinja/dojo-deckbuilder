// Checks Story Mode's data. Prints one line per problem; exits 1 on errors.
//   npm run story:check                 story-mode.json (v1) and every Story Package under content/story/packages
//   npm run story:check -- --sim 200    also plays every playable chapter from 200 seeds and checks the sim bands
import { readAutoOdds } from "./auto-odds-fit.mjs";
import { readFileSync } from "node:fs";
import { loadStoryModeContext, storyModeProblems } from "./story-mode-check.mjs";
import { PACKAGES_DIR, loadCatalog, loadPackage, loadRefs, packageIds } from "../lib/story-package-fs.mjs";
import { checkPackage, topologyReport } from "../../engine/story/package-check.mjs";
import { checkScriptMds } from "./story-script.mjs";
import { indexPackage } from "../../engine/story/package.mjs";
import { liveAssetReport } from "../../engine/story/asset-check.mjs";
import { SIM_FLOORS, bandFailures, diceReport, simulateMany } from "../../engine/story/sim.mjs";
import { LADDER_ONLY, reservedWordProblemsIn } from "../lib/reserved-words.mjs";

const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
let failed = false;

const data = JSON.parse(readFileSync("content/story/story-mode.json", "utf8"));
const v1 = storyModeProblems(data, loadStoryModeContext("."));
for (const line of v1.errors) console.log(`error ${line}`);
for (const line of v1.warnings) console.log(`warning ${line}`);
console.log(`Story Mode data: ${data.campaigns.length} campaigns, ${data.encounters.length} encounters, ${data.specialEvents.length} special events; ${plural(v1.errors.length, "error")}, ${plural(v1.warnings.length, "warning")}.`);
failed ||= v1.errors.length > 0;

// Reserved words: the Corporate Ladder's vocabulary stays out of every Story file (scripts/lib/reserved-words.mjs).
const STORY_DATA = ["content/story/story-mode.json", "content/story/speakers.json", "content/story/campaigns", "content/story/packages"];
const reserved = reservedWordProblemsIn(STORY_DATA, LADDER_ONLY, "Corporate Ladder");
for (const line of reserved.errors) console.log(`error ${line}`);
for (const line of reserved.warnings) console.log(`warning ${line}`);
console.log(`Reserved words: ${plural(reserved.errors.length, "Ladder word")} in Story data, ${plural(reserved.warnings.length, "pending rename")}.`);
failed ||= reserved.errors.length > 0;

const refs = loadRefs(".");
const simAt = process.argv.indexOf("--sim");
const simRuns = simAt >= 0 ? Number(process.argv[simAt + 1]) || 200 : 0;
/**
 * A chapter cut from the Classic boards (`"source": "classic"`, scripts/story/story-classic-plan.mjs: its board and invented
 * copy first drafts) is held to the same bands from fewer seeds, so a full check stays minutes long; the dice are
 * measured on the authored chapters.
 */
const CLASSIC_SEEDS = 24;
for (const id of packageIds(".")) {
  const raw = loadPackage(id, ".");
  const checked = checkPackage(raw, refs);
  // Chapters written as script.md: each parses, and its script.json (what the game reads) is the same script.
  const markdown = checkScriptMds(`${PACKAGES_DIR}/${id}`, ".");
  // A live case's missing pictures each show a declared fallback, listed for the art requests (asset-check.mjs).
  const art = liveAssetReport(raw, refs, JSON.parse(readFileSync("content/story/asset-fallbacks.json", "utf8")).fallbacks);
  for (const { arc, kind, id } of art.missing) console.log(`fallback ${arc}: no ${kind} "${id}" yet; its fallback shows.`);
  const errors = [...checked.errors, ...markdown.errors, ...art.errors];
  const warnings = [...checked.warnings, ...markdown.warnings];
  for (const line of errors) console.log(`error ${line}`);
  for (const line of warnings) console.log(`warning ${line}`);
  const events = (raw.events.global?.length ?? 0) + Object.values(raw.events.acts).flat().length + raw.chapters.reduce((sum, entry) => sum + (entry.events?.length ?? 0), 0);
  console.log(`Story Package ${id}: ${plural(raw.arcs.length, "arc")}, ${plural(raw.chapters.length, "chapter")}, ${plural(events, "event")}; ${plural(errors.length, "error")}, ${plural(warnings.length, "warning")}.`);
  console.log(`  board shapes: ${Object.entries(topologyReport(raw)).map(([shape, chapters]) => `${shape} (${chapters.join(", ")})`).join("; ")}.`);
  failed ||= errors.length > 0;
  if (!simRuns || errors.length) continue;
  const env = { pkg: indexPackage(raw), catalog: loadCatalog("."), autoOdds: readAutoOdds(".") };
  const playable = [];
  for (const arc of env.pkg.arcs.values()) for (const chapterId of arc.chapters) {
    const chapter = env.pkg.chapters.get(chapterId);
    if (!chapter?.board) continue;
    const classic = chapter.source === "classic";
    const runs = classic ? Math.min(simRuns, CLASSIC_SEEDS) : simRuns;
    if (!classic) playable.push({ arcId: arc.id, chapterId });
    const summary = simulateMany(env, { arcId: arc.id, chapterId }, runs);
    const failures = bandFailures(summary);
    const median = (key) => summary[key].median;
    const percent = (value) => `${Math.round(value * 100)}%`;
    console.log(`sim ${id}/${chapterId}: ${summary.runs} seeds, ${summary.reachedGate} reached the gate (${percent(summary.reachRate)}); median rolls ${median("rolls")}, laps ${median("laps")}, bouts ${median("bouts")}, level-ups ${median("levelUps")}, events ${median("events")} (${summary.events.min}-${summary.events.max}); top voice ${summary.voices.top} ${percent(summary.voices.topShare)}; ${summary.offers} perk offers, ${summary.perkRepeats} repeats, ${summary.unlockedOffered} with a stronger version; ${summary.lost} lost, ${summary.lost - summary.wasted} paid a consolation; win rate ${percent(summary.winRate)}; goal done ${percent(summary.objectiveRate)}; laps with nothing uncommon ${summary.plainLaps} of ${summary.lapsPlayed}; board changes a new lap ${summary.lapChanges.median} (under ${SIM_FLOORS.lapChanges}: ${summary.lapChanges.thin} of ${summary.lapChanges.laps}).`);
    for (const failure of failures) console.log(`error sim ${id}/${chapterId}: ${failure}.`);
    failed ||= failures.length > 0;
    // With every event set on (a season's pack layered in), the chapter must stay in band too.
    const sets = [...(env.pkg.eventSets?.keys() ?? [])];
    if (sets.length) {
      const seasonal = bandFailures(simulateMany(env, { arcId: arc.id, chapterId, carry: { eventSets: sets } }, runs));
      for (const failure of seasonal) console.log(`error sim ${id}/${chapterId} with event sets ${sets.join(", ")}: ${failure}.`);
      failed ||= seasonal.length > 0;
    }
  }
  // Dice are build pieces with trade-offs (SM2-229): each die in the starting tray, pooled over every chapter.
  if (env.pkg.dice.size && playable.length) {
    const dice = diceReport(env, playable, Math.max(50, Math.round(simRuns / 2)));
    const percent = (value) => `${Math.round(value * 100)}%`;
    console.log(`dice ${id}: ${Object.entries(dice.measures).map(([die, measure]) => `${die} win ${percent(measure.winRate)}, XP ${measure.xpMean.toFixed(1)}, goal ${percent(measure.objectiveRate)}`).join("; ")}.`);
    for (const { better, worse } of dice.dominated) console.log(`error dice ${id}: the ${better} die beats the ${worse} die on win rate, XP and goal rate; give one of them a trade-off.`);
    failed ||= dice.dominated.length > 0;
  }
}
process.exitCode = failed ? 1 : 0;
