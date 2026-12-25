// What the nightly Auto soak plays (docs/decisions/soak/auto-soak.md), each through the real UI at 390x844 on Auto:
// every live Story chapter with Auto-continue on, one Ladder run on auto-continue, one Daily Bout, one Job Board
// contract and one Quick Duel. Each scenario says how to seed its browser, how to start Auto, the player's answers to
// the stops Auto leaves to a person, when it is done, and the part of the nightly run it plays in: one part per Story
// act, read from the package, and one for the Ladder with the mat bouts (B46, B47 in docs/decisions/speed-battle.md). Never branches on a chapter, fighter or
// contract ID: the chapters come from the package's own live flags, and every answer is read off the screen's words.
// Each night plays one variant (a run seed, a page seed and a day), chosen by the date, so nights cover different paths.
import { indexPackage } from "../../engine/story/package.mjs";
import { arcLive } from "../../engine/story/availability.mjs";
import { loadPackage } from "../lib/story-package-fs.mjs";
import { openStoryChapter, seedCareer } from "./story-auto-fixture.mjs";
import { press, pressWhenShown } from "./auto-soak-driver.mjs";

const STORY_PACKAGE = "act-one-invoices";
/** Every bout is watched at 4×: Auto's real reel, at the fastest speed a player can pick. */
const SPEED = 4;
const REEL = "dialog.bout-reel[open]";
const DAY_MS = 86_400_000;
/** How many times a start button is pressed before the soak says it does not start. */
const START_TRIES = 3;

/**
 * The soak's variants. `seed` deals each Story chapter's board, `random` seeds the page (Ladder, desks, mats) and `day`
 * is the clock's start (the Daily Bout and the Job Board deal from it). Both days are before the save's own Daily
 * results, so the day's bout is still open.
 */
export const SOAK_VARIANTS = Object.freeze([
  Object.freeze({ seed: 1, random: 20261218, day: "2026-12-14T15:00:00Z" }),
  Object.freeze({ seed: 2, random: 20261219, day: "2026-12-16T15:00:00Z" }),
]);

/** The variant a night plays: its UTC day number, round the list. */
export const variantIndexFor = (date) => Math.floor(date.getTime() / DAY_MS) % SOAK_VARIANTS.length;
const SHEET = "dialog[open]:not(.bout-reel)";

/** Every live chapter, in the Saga's order. */
export function soakChapters() {
  const pkg = indexPackage(loadPackage(STORY_PACKAGE));
  const order = pkg.meta.saga.arcs ?? [...pkg.arcs.keys()];
  const chapters = order.filter((arcId) => pkg.arcs.has(arcId) && arcLive(pkg, arcId))
    .flatMap((arcId) => pkg.arcs.get(arcId).chapters.map((chapterId) => ({ arcId, chapterId, act: pkg.arcs.get(arcId).act })));
  // No live chapter would drop every Story part without a word.
  if (!chapters.length) throw new Error("no live Story chapter to soak");
  return chapters;
}

/** A finished reel that waits for the player ("See the report →"); "Carry on" closes itself, so it is left alone. */
const reelFinish = { name: "close the finished reel", reply: (page) => press(page, /See the report|Back to the board|Carry on/, REEL) };
/** A reel's Finish it offer: the Auto player lets it play. */
const letItPlay = { name: "Let it play", reply: (page) => press(page, /^Let it play$/) };

/** The player's answers on the Story board, in order: skip a scene, watch an elite or boss, take Auto's pick. */
const STORY_ANSWERS = [
  reelFinish,
  { name: "skip the scene", reply: (page) => press(page, /^Skip (scene|to choice)$/, SHEET) },
  { name: "watch the bout in Ringside", reply: (page) => press(page, /^Watch in Ringside/, SHEET) },
  { name: "take Auto's pick", reply: (page) => press(page, /^Auto's pick/, SHEET) },
  { name: "close the report", reply: (page) => press(page, /^Back to the board$/, SHEET) },
  { name: "answer the sheet", reply: answerFocusedSheet },
];

/** A sheet Auto stopped on with focus on a choice: Enter on it, as the fixture's keyboard player does. */
async function answerFocusedSheet(page) {
  const inSheet = await page.evaluate((sheet) => Boolean(document.activeElement?.closest(sheet)), SHEET);
  if (!inSheet) return false;
  await page.keyboard.press("Enter");
  return true;
}

const storyDone = (page) => page.locator(".saga-receipt, .saga-arc-complete").first().isVisible();

/** A Story act's part of the nightly run: its chapters, under the part's own ceiling. */
const storyPart = (act) => ({ key: `story-act-${act.toLowerCase()}`, name: `Story Act ${act}` });
/** The Ladder run and the mat bouts share one part: together about 12 minutes. */
const LADDER_AND_MAT = Object.freeze({ key: "ladder-mat", name: "Ladder and the mat" });

/** One Story chapter from its first space, Auto-continue on, every bout watched. */
export const storyScenario = ({ arcId, chapterId, act }, variant) => ({
  name: `Story Act ${act} ${chapterId}`,
  part: storyPart(act),
  hash: "#campaigns/story/board",
  seed: (context) => openStoryChapter(context, SPEED, { arcId, chapterId, seed: variant.seed }, variant.random),
  start: async () => {},
  answers: STORY_ANSWERS,
  done: storyDone,
  limitMs: 8 * 60_000,
});

/** Handed back after a knockout (a Spare Uniform used): the Auto player sends Auto-continue back in. */
const goBackIn = { name: "Auto-continue back in", reply: (page) => press(page, /^Auto-continue$/, ".view-stage") };

/** One Ladder run on auto-continue, from clocking in to the run's end. */
export const ladderScenario = (variant) => ({
  name: "Ladder run on auto-continue",
  part: LADDER_AND_MAT,
  hash: "#ladder",
  seed: (context) => seedCareer(context, [], variant.random),
  start: async (page) => {
    await pressWhenShown(page, /^Clock in as/);
    // Clocking in lands focus on the page's heading a moment later; a press that lost its focus to it is pressed again.
    const fast = page.getByRole("radio", { name: `${SPEED}×`, exact: true }).first();
    for (let tries = 0; tries < START_TRIES && !(await fast.isVisible()); tries += 1) {
      await pressWhenShown(page, /^Auto-continue/);
      await fast.waitFor({ state: "visible", timeout: 5000 }).then(() => true, () => false);
    }
    // The chain's reel opens at 2× and keeps the speed picked for the visit: the player picks 4×, as on Story.
    await fast.click();
  },
  answers: [reelFinish, letItPlay, goBackIn],
  done: (page) => page.locator(".field-end").first().isVisible(),
  limitMs: 20 * 60_000,
});

/** On the mat: ring the Face-off's bell, then hand the bout to Auto (from the opening scene card, or the mat's Auto). */
const MAT_ANSWERS = [
  { name: "ring the bell", reply: (page) => press(page, /^Fight! →$/, ".face-off") },
  { name: "Let Auto play", reply: (page) => press(page, /^Let Auto play/) },
  { name: "Start Auto (its style as offered)", reply: (page) => press(page, /^Start Auto$/) },
  { name: "press Auto", reply: (page) => press(page, /^Auto$/) },
];
/** The mat's remembered Auto speed (app/mat/auto-battle-controls.ts), 4× as on Story and the Ladder. */
const MAT_SPEED = { key: "paper-fu:auto-speed", value: String(SPEED) };
const matDone = (page) => page.locator(".mr-dock .mr-btn-primary").first().isVisible();

/** A bout opened from its page's own Fight or Start button and played on Auto to its result. */
const matScenario = (name, hash, fight, variant) => ({
  name,
  part: LADDER_AND_MAT,
  hash,
  seed: (context) => seedCareer(context, [MAT_SPEED], variant.random),
  start: (page) => pressWhenShown(page, fight, ".view-stage"),
  answers: MAT_ANSWERS,
  done: matDone,
  limitMs: 8 * 60_000,
});

/** Every scenario of `variant`, in the order the soak plays them. */
export const soakScenarios = (variant = SOAK_VARIANTS[0]) => [
  ...soakChapters().map((chapter) => storyScenario(chapter, variant)),
  ladderScenario(variant),
  matScenario("Daily Bout on Auto", "#today/daily", /^Fight →$/, variant),
  matScenario("Job Board contract on Auto", "#today/jobs", /^Fight$/, variant),
  matScenario("Quick Duel on Auto", "#play", /^Start duel →$/, variant),
];

/** The parts of the nightly run, in play order, each once: the workflow runs one job per part. */
export function soakParts(variant = SOAK_VARIANTS[0]) {
  const parts = new Map(soakScenarios(variant).map(({ part }) => [part.key, part]));
  return [...parts.values()];
}
