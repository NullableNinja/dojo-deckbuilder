// The Story Auto path the accessibility checks play (scripts/check/reel-watch.mjs, scripts/check/sr-path.mjs): a
// Level 30 career, a seeded Story save stopped just before a chapter's second fight, Autopilot on Auto-continue with
// Ringside watched, and a keyboard player who answers the sheets Auto stops on. The nightly Auto soak
// (scripts/check/auto-soak.mjs) seeds the same career and Autopilot at the first space of any chapter.
import { loadCatalog, loadPackage } from "../lib/story-package-fs.mjs";
import { indexPackage } from "../../engine/story/package.mjs";
import { createChapterRun, step } from "../../engine/story/chapter-run.mjs";
import { autoAction, simBout } from "../../engine/story/sim.mjs";
import { SAGA_KEY, carryFor, emptySaga } from "../../engine/story/saga.mjs";
import { saveEntries, veteranSave } from "../measure/perf-audit.mjs";
import { notesFiledAsRead, SEEDED_RANDOM } from "../probes/shots.mjs";

const STORY = { packageId: "act-one-invoices", arcId: "arc-006", chapterId: "ch-006-1" };
const prefs = (speed) => ({ key: "paper-fu:paper-fu-story-play-v1", value: JSON.stringify({ autoRoll: true, autoSteer: true, autoFight: true, fightView: "watch", fast: false, speeds: { fight: speed, elite: speed, boss: speed, carbon: speed }, version: 2 }) });

/** A Story save stopped just before the chapter's second fight, so the check watches one bout chain into the next. */
function storySave() {
  const env = { pkg: indexPackage(loadPackage(STORY.packageId)), catalog: loadCatalog() };
  const saga = emptySaga(env.pkg);
  const carry = { ...carryFor(env.pkg, saga, STORY.arcId, undefined, STORY.chapterId), outcomeScenes: true };
  for (let seed = 1; seed < 200; seed += 1) {
    let state = createChapterRun(env, { arcId: STORY.arcId, chapterId: STORY.chapterId, seed, carry });
    const actions = [], fights = [];
    while (state.status === "active" && actions.length < 2000) {
      const bout = state.queue[0]?.kind === "bout" ? state.queue[0] : null;
      if (bout && (bout.boutKind === "fight" || bout.boutKind === "carbon")) fights.push(actions.length);
      const action = bout ? simBout(env, state) : autoAction(env, state);
      actions.push(action);
      state = step(env, state, action).state;
    }
    if (state.status === "won" && fights.length >= 3) return { key: SAGA_KEY, value: JSON.stringify({ ...saga, run: { arcId: STORY.arcId, chapterId: STORY.chapterId, seed, actions: actions.slice(0, fights[1]), carry, bout: null } }) };
  }
  throw new Error("no seed wins the chapter with three fights");
}

/** A Story save at the first space of a chapter (`seed` deals its board), as a player who opens it finds it. */
function chapterStart({ arcId, chapterId, seed }) {
  const pkg = indexPackage(loadPackage(STORY.packageId));
  const saga = emptySaga(pkg);
  const carry = { ...carryFor(pkg, saga, arcId, undefined, chapterId), outcomeScenes: true };
  return { key: SAGA_KEY, value: JSON.stringify({ ...saga, run: { arcId, chapterId, seed, actions: [], carry, bout: null } }) };
}

/** The shots' page seed (scripts/probes/shots.mjs). */
const PAGE_SEED = 20261218;

/** Seeds `context` with the Level 30 career, any `more` records, and seeded randomness (`random`), once a tab. */
export async function seedCareer(context, more = [], random = PAGE_SEED) {
  const entries = [...saveEntries(veteranSave()), ...more, ...notesFiledAsRead()];
  await context.addInitScript(SEEDED_RANDOM, random);
  await context.addInitScript((list) => { if (sessionStorage.getItem("story-auto")) return; sessionStorage.setItem("story-auto", "1"); for (const { key, value } of list) localStorage.setItem(key, value); }, entries);
}

/** Seeds `context` with the career, `story` and Auto-continue watched at `speed`. */
const seedStory = (context, speed, story, random) => seedCareer(context, [story, prefs(speed)], random);

/** The Story save and Auto-continue prefs openStoryAuto seeds, as a storage map (the accessibility probe's reel state). */
export const storyAutoStorage = (speed) => Object.fromEntries([storySave(), prefs(speed)].map(({ key, value }) => [key, value]));

/** Seeds `context` with the save, Auto-continue watched at `speed` (1, 2 or 4) and the seeded random the shots use. */
export const openStoryAuto = (context, speed) => seedStory(context, speed, storySave());

/** Seeds `context` as openStoryAuto does, but at the first space of `chapter` ({ arcId, chapterId, seed }), with the
 *  page's randomness seeded by `random`. */
export const openStoryChapter = (context, speed, chapter, random) => seedStory(context, speed, chapterStart(chapter), random);

/** A keyboard player answers whatever sheet Auto stops on: Enter on the focused choice, then on the sheet's main button. */
export async function answerSheet(page) {
  const focused = await page.evaluate(() => Boolean(document.activeElement?.closest("dialog[open]:not(.bout-reel)")));
  if (!focused) return;
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  const take = page.locator("dialog[open]:not(.bout-reel) .saga-primary:visible").first();
  if (await take.count()) { await take.focus(); await page.keyboard.press("Enter"); }
  await page.waitForTimeout(300);
}

/** The player has used the page (one key press). Focus landing leaves a page nobody has touched alone, so its first Tab
 *  still reaches the site header (app/ui/focus-landing.ts); since #496 Auto takes the sheets, so nothing else on this
 *  path is pressed. */
export const touchPage = (page) => page.keyboard.press("Shift");
