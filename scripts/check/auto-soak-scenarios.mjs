// What the nightly Auto soak plays (docs/decisions/soak/auto-soak.md), each through the real UI at 390x844 on Auto:
// every live Story chapter of Act I and Act II with Auto-continue on, one Ladder run on auto-continue, one Daily Bout
// and one Job Board contract. Each scenario says how to seed its browser, how to start Auto, the player's answers to
// the stops Auto leaves to a person, and when it is done. Never branches on a chapter, fighter or contract ID: the
// chapters come from the package's own live flags, and every answer is read off the screen's words.
import { indexPackage } from "../../engine/story/package.mjs";
import { arcLive } from "../../engine/story/availability.mjs";
import { loadPackage } from "../lib/story-package-fs.mjs";
import { openStoryChapter, seedCareer } from "./story-auto-fixture.mjs";
import { press } from "./auto-soak-driver.mjs";

const STORY_PACKAGE = "act-one-invoices";
const SOAK_ACTS = new Set(["I", "II"]);
/** Every bout is watched at 4×: Auto's real reel, at the fastest speed a player can pick. */
const SPEED = 4;
const REEL = "dialog.bout-reel[open]";
const SHEET = "dialog[open]:not(.bout-reel)";

/** The live chapters of the soak's acts, in the Saga's order. */
export function soakChapters() {
  const pkg = indexPackage(loadPackage(STORY_PACKAGE));
  const order = pkg.meta.saga.arcs ?? [...pkg.arcs.keys()];
  return order.filter((arcId) => pkg.arcs.has(arcId) && arcLive(pkg, arcId) && SOAK_ACTS.has(pkg.arcs.get(arcId).act))
    .flatMap((arcId) => pkg.arcs.get(arcId).chapters.map((chapterId) => ({ arcId, chapterId, act: pkg.arcs.get(arcId).act })));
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

/** One Story chapter from its first space, Auto-continue on, every bout watched. */
export const storyScenario = ({ arcId, chapterId, act }) => ({
  name: `Story Act ${act} ${chapterId}`,
  hash: "#campaigns/story/board",
  seed: (context) => openStoryChapter(context, SPEED, { arcId, chapterId, seed: 1 }),
  start: async () => {},
  answers: STORY_ANSWERS,
  done: storyDone,
  limitMs: 8 * 60_000,
});

/** One Ladder run on auto-continue, from clocking in to the run's end. */
export const ladderScenario = () => ({
  name: "Ladder run on auto-continue",
  hash: "#ladder",
  seed: (context) => seedCareer(context),
  start: async (page) => {
    if (!(await press(page, /^Clock in as/))) throw new Error("no Clock in button on the Ladder");
    await page.waitForTimeout(1500);
    if (!(await press(page, /^Auto-continue/))) throw new Error("no Auto-continue button on the Ladder");
    // The chain's reel opens at 2× and keeps the speed picked for the visit: the player picks 4×, as on Story.
    await page.getByRole("radio", { name: `${SPEED}×`, exact: true }).first().click();
  },
  answers: [reelFinish, letItPlay],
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
const matDone = (page) => page.locator(".mr-dock .mr-btn-primary").first().isVisible();

/** A bout opened from a desk's own Fight button and played on Auto to its result. */
const matScenario = (name, hash, fight) => ({
  name,
  hash,
  seed: (context) => seedCareer(context),
  start: async (page) => { if (!(await press(page, fight, ".view-stage"))) throw new Error(`no ${fight} button on ${hash}`); },
  answers: MAT_ANSWERS,
  done: matDone,
  limitMs: 5 * 60_000,
});

/** Every scenario, in the order the soak plays them. */
export const soakScenarios = () => [
  ...soakChapters().map(storyScenario),
  ladderScenario(),
  matScenario("Daily Bout on Auto", "#today/daily", /^Fight →$/),
  matScenario("Job Board contract on Auto", "#today/jobs", /^Fight$/),
];
