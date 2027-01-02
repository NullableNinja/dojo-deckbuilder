// The bout reel's finish row is always in view (the UX desk, Dec 22): when a reel ends, its row (Carry on, See the
// report) sits fully inside the viewport at every house size and 1180x820, in light and dark, and the button focus lands
// on can be seen. And no row of the reel draws over another, at its top or scrolled to its end (the K.O. line over the
// payoff on a phone held sideways, Dec 23). At every size the reel never scrolls (#630), nor its status strip sideways,
// and none of its words is drawn under 12px. Run by scripts/check/shell-check.mjs on a Story chapter on Auto with
// Ringside watched (the owner's path), skipped to its end; or alone against a running preview:
// `node scripts/check/reel-finish-check.mjs --base URL`.
import { openStoryAuto, openStoryChapter } from "./story-auto-fixture.mjs";
import { REEL_FIGHTER_FLOORS } from "../../app/mat/reel-fighter-floors.ts";

/** `whole`: the reel never scrolls, at any beat or at its finish (#630: a scrolled reel hid its heading and plates under
 *  Story's Stop bar). Stay and the ticker take their room from the stage, and scroll on their own below its floor.
 *  `rowWhole`: its trailing row (Stop, Stay, the ticker) never scrolls inside its own box either.
 *  `rowShown`: a phone on its side, where that row may scroll: each of its controls is still whole on screen (UX desk).
 *  `fighter`: the least its shorter fighter stands while it plays, from the table the reel itself keeps
 *  (app/mat/reel-fighter-floors.ts), so the two never drift. */
export const REEL_FINISH_SIZES = [
  { name: "320x568", width: 320, height: 568, touch: true, short: true, whole: true, fighter: REEL_FIGHTER_FLOORS["320x568"], rowShown: true },
  { name: "360x640", width: 360, height: 640, touch: true, short: true, whole: true, fighter: REEL_FIGHTER_FLOORS["360x640"], rowShown: true },
  { name: "360x800", width: 360, height: 800, touch: true, whole: true, fighter: REEL_FIGHTER_FLOORS["360x800"], rowShown: true },
  { name: "390x844", rowWhole: true, width: 390, height: 844, touch: true, whole: true, fighter: REEL_FIGHTER_FLOORS["390x844"] },
  { name: "412x915", rowWhole: true, width: 412, height: 915, touch: true, whole: true, fighter: REEL_FIGHTER_FLOORS["412x915"] },
  { name: "844x390", width: 844, height: 390, touch: true, short: true, offer: true, whole: true, fighter: REEL_FIGHTER_FLOORS["844x390"], rowShown: true },
  // Phones on their side 861px or wider, phones to Story (coarse pointer): Stop in the reel, whole, never the wide bar's
  // shape (Codex on #671: at 1024x510 the wide bar's width and centring pushed it out of its row; 932x430 clipped it).
  { name: "932x430", width: 932, height: 430, touch: true, whole: true, fighter: REEL_FIGHTER_FLOORS["932x430"], rowShown: true },
  { name: "1024x510", width: 1024, height: 510, touch: true, whole: true, fighter: REEL_FIGHTER_FLOORS["1024x510"] },
  { name: "820x1180", rowWhole: true, width: 820, height: 1180, touch: true, whole: true, fighter: REEL_FIGHTER_FLOORS["820x1180"] },
  { name: "1180x820", rowWhole: true, width: 1180, height: 820, touch: true, whole: true, fighter: REEL_FIGHTER_FLOORS["1180x820"] },
  { name: "1440x900", rowWhole: true, width: 1440, height: 900, touch: false, whole: true, fighter: REEL_FIGHTER_FLOORS["1440x900"] },
];

/** In the page: wait for the reel's finish button, then measure its row and the focused control against the viewport. */
function measureFinish() {
  return new Promise((resolve) => {
    const read = () => {
      const reel = document.querySelector("dialog.bout-reel[open]");
      const finish = reel?.querySelector(".bout-reel__finish");
      if (!finish) { requestAnimationFrame(read); return; }
      requestAnimationFrame(() => {
        const box = (element) => { const rect = element.getBoundingClientRect(); return { top: Math.round(rect.top), bottom: Math.round(rect.bottom) }; };
        const focused = document.activeElement;
        resolve({ row: box(finish.closest(".bout-reel__controls")), buttons: [...finish.parentElement.querySelectorAll("button")].map(box), focus: focused && reel.contains(focused) ? { name: focused.textContent.trim(), ...box(focused) } : null, height: innerHeight });
      });
    };
    read();
  });
}

const inView = (box, height) => box.top >= 0 && box.bottom <= height;

/**
 * In the page, while the reel plays: what the player watches it by (the heading, which takes focus, both HP plates, both
 * fighters, the status strip, the caption and the controls). Each must be whole inside the reel's box and none may cover
 * another (Mobile-2, Dec 23: on a short phone the strip sat under the controls). Also how far the page itself scrolls.
 */
function watchedParts(whole = false) {
  const reel = document.querySelector("dialog.bout-reel[open]");
  const box = (element) => { const rect = element.getBoundingClientRect(); return { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right }; };
  // Every one of the eight must be there with a box: a part that is missing (renamed, not rendered) fails the size by
  // name rather than leaving fewer parts to overlap.
  const stage = reel.querySelector(".bout-reel__stage");
  // A fighter's box where the layout puts it: the lunge and the K.O. fall are motion the clipped stage plays, and a
  // tilted picture's corners are empty paper, so the fit is judged on the untransformed box.
  const placed = (element) => {
    const fighter = element.closest(".reel-fighter");
    let top = 0, left = 0;
    for (let at = element; at && at !== fighter; at = at.offsetParent) { top += at.offsetTop; left += at.offsetLeft; }
    const corner = fighter.getBoundingClientRect();
    top += corner.top + fighter.clientTop; left += corner.left + fighter.clientLeft;
    return { top, bottom: top + element.offsetHeight, left, right: left + element.offsetWidth };
  };
  const plates = reel.querySelectorAll(".reel-hp"), fighters = reel.querySelectorAll(".reel-standee img");
  const expected = [["heading", reel.querySelector(".bout-reel__head h2")], ["HP plate 1", plates[0]], ["HP plate 2", plates[1]], ["fighter 1", fighters[0]], ["fighter 2", fighters[1]],
    ["status strip", reel.querySelector(".reel-status")], ["caption", reel.querySelector(".bout-reel__caption")], ["controls", reel.querySelector(".bout-reel__controls")]];
  const problems = [];
  const parts = [];
  for (const [name, element] of expected) {
    const part = !element ? null : name.startsWith("fighter") ? placed(element) : box(element);
    if (!part || part.bottom - part.top < 1 || part.right - part.left < 1) problems.push(`the ${name} is missing or has no box`);
    else parts.push([name, part]);
  }
  const frame = box(reel);
  if (whole && reel.scrollHeight > reel.clientHeight + 1) problems.push(`the reel scrolls: its rows need ${reel.scrollHeight}px of its ${reel.clientHeight}px`);
  // The status strip shows its facts whole: never squeezed below its own content (a strip that scrolls sideways is a
  // scroll box, which a layout can shrink until its line is cut in half).
  const strip = reel.querySelector(".reel-status");
  if (strip && strip.scrollHeight > strip.clientHeight + 1) problems.push(`the status strip is squeezed to ${strip.clientHeight}px, its facts cut (they need ${strip.scrollHeight}px)`);
  problems.push(...parts.filter(([, part]) => part.top < frame.top - 1 || part.bottom > frame.bottom + 1).map(([name, part]) => `the ${name} (${Math.round(part.top)}-${Math.round(part.bottom)}) is cut off by the reel (${Math.round(frame.top)}-${Math.round(frame.bottom)})`));
  for (let first = 0; first < parts.length; first += 1) for (let second = first + 1; second < parts.length; second += 1) {
    const [a, b] = [parts[first][1], parts[second][1]];
    const overlap = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (overlap > 1 && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1) problems.push(`the ${parts[second][0]} covers the ${parts[first][0]} by ${Math.round(overlap)}px`);
  }
  // Boxes can sit apart while paint still spills (a stage's floor once drew over the strip): what is on top at the middle
  // of each part but the fighters (a pop or a stamp may stand on them by design) is that part.
  for (const [name, element] of expected.filter(([partName, element]) => element && !partName.startsWith("fighter"))) {
    const part = box(element);
    const onTop = document.elementFromPoint((part.left + part.right) / 2, (part.top + part.bottom) / 2);
    if (onTop && !element.contains(onTop)) problems.push(`the ${name} is drawn over by .${String(onTop.className).split(" ")[0] || onTop.tagName.toLowerCase()}`);
  }
  // Each fighter stands inside its stage at every pose (a big pose once outgrew a short stage and was cut).
  if (stage) for (const [name, part] of parts.filter(([partName]) => partName.startsWith("fighter"))) {
    const room = box(stage);
    if (part.top < room.top - 1 || part.bottom > room.bottom + 1) problems.push(`the ${name} (${Math.round(part.top)}-${Math.round(part.bottom)}) spills out of the stage (${Math.round(room.top)}-${Math.round(room.bottom)})`);
  }
  const fighterHeights = parts.filter(([name]) => name.startsWith("fighter")).map(([, part]) => part.bottom - part.top);
  return { problems, pageScroll: Math.max(0, document.scrollingElement.scrollHeight - innerHeight), shortestFighter: Math.round(Math.min(...fighterHeights)) };
}

/**
 * In the page: Story's Stop autopilot while the reel plays (#630). On a phone it is the reel's own: the first stop of
 * its trailing row, 44px or taller, whole inside that row and the reel, never scrolled away. On a tablet or desktop
 * it stays the bar above the reel.
 */
function stopProblems(phone) {
  const reel = document.querySelector("dialog.bout-reel[open]");
  const stop = document.querySelector(".saga-stopbar-button");
  if (!stop) return ["Story's Stop autopilot is missing while Autopilot runs"];
  const row = reel.querySelector(":scope > .bout-reel__after");
  if (!phone) return row?.contains(stop) ? ["Stop autopilot is in the reel's trailing row on a tablet or desktop, not the bar"] : [];
  if (!row?.contains(stop)) return ["Stop autopilot is not in the reel's trailing row on a phone"];
  const problems = [];
  const first = [...row.querySelectorAll("button, [href], input, select, textarea, [tabindex]")].find((element) => element.tabIndex >= 0);
  if (first !== stop) problems.push(`Stop autopilot is not the first stop of the reel's trailing row ("${first?.textContent.trim().slice(0, 30)}" is)`);
  const [box, room, frame] = [stop.getBoundingClientRect(), row.getBoundingClientRect(), reel.getBoundingClientRect()];
  if (box.height < 44) problems.push(`Stop autopilot is ${Math.round(box.height)}px tall, under 44px`);
  if (box.top < Math.max(room.top, frame.top) - 1 || box.bottom > Math.min(room.bottom, frame.bottom) + 1) problems.push(`Stop autopilot (${Math.round(box.top)}-${Math.round(box.bottom)}) is clipped by its row (${Math.round(room.top)}-${Math.round(room.bottom)}) or the reel (${Math.round(frame.top)}-${Math.round(frame.bottom)})`);
  // Side to side too: on a phone on its side 861px or wider the wide bar's centring once pushed it out of its row (#671).
  if (box.left < Math.max(room.left, frame.left) - 1 || box.right > Math.min(room.right, frame.right) + 1) problems.push(`Stop autopilot (x ${Math.round(box.left)}-${Math.round(box.right)}) sticks out of its row (x ${Math.round(room.left)}-${Math.round(room.right)}) or the reel`);
  return problems;
}

/** In the page: how far the reel's trailing row (Stop on a phone, Stay, the ticker) scrolls inside its own box. */
const trailingHidden = () => { const row = document.querySelector("dialog.bout-reel[open] > .bout-reel__after"); return row ? Math.max(0, row.scrollHeight - row.clientHeight) : 0; };

/** In the page: each control of the reel's trailing row whole inside that row and the screen, none scrolled away. */
function trailingControlsCut() {
  const row = document.querySelector("dialog.bout-reel[open] > .bout-reel__after");
  if (!row) return [];
  const room = row.getBoundingClientRect();
  // A control the row folded away (larger text: behind More) has no box; every control that shows must be whole.
  return [...row.querySelectorAll("button")].filter((button) => button.getClientRects().length > 0).filter((button) => {
    const box = button.getBoundingClientRect();
    return box.top < Math.max(room.top, 0) - 1 || box.bottom > Math.min(room.bottom, innerHeight) + 1 || box.left < Math.max(room.left, 0) - 1 || box.right > Math.min(room.right, innerWidth) + 1;
  }).map((button) => `"${button.textContent.trim().slice(0, 30)}" in the trailing row is not whole on screen`);
}

/** In the page: the reel's own drawn words under the 12px floor (UX desk, PR 690), its standee's status tabs and
 *  stickers included (they come from the mat's card effects); a screen reader's own line is left out. */
function wordsUnderFloor() {
  const reel = document.querySelector("dialog.bout-reel[open]");
  const small = new Set();
  const walker = document.createTreeWalker(reel, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const element = node.parentElement, text = node.textContent.trim();
    if (!text || element.closest(".sr-only, [hidden]")) continue;
    const style = getComputedStyle(element);
    if (!element.getBoundingClientRect().width || style.visibility === "hidden") continue;
    if (parseFloat(style.fontSize) < 12) small.add(`"${text.slice(0, 20)}" is drawn at ${style.fontSize}, under the 12px floor`);
  }
  return [...small];
}

/** In the page: the status strip never scrolls sideways (lead, PR 692): its line fits or wraps, every fact it shows
 *  whole. */
function stripScrolls() {
  const strip = document.querySelector("dialog.bout-reel[open] .reel-status");
  if (!strip) return [];
  const problems = strip.scrollWidth > strip.clientWidth + 1 ? [`the status strip scrolls sideways: its facts need ${strip.scrollWidth}px of its ${strip.clientWidth}px`] : [];
  // A short phone's key three (Round, HP, Momentum) keep to one line from 360 wide, in any font (lead, PR 695).
  const compact = matchMedia("(orientation: portrait) and (max-height: 820px), (orientation: landscape) and (max-height: 420px)").matches;
  const shown = [...strip.querySelectorAll(".reel-status__facts > div")].filter((fact) => fact.offsetWidth > 1);
  if (compact && innerWidth >= 360 && new Set(shown.map((fact) => fact.offsetTop)).size > 1) problems.push(`the status strip's key facts wrap to a second line at ${innerWidth}px wide`);
  return problems;
}

/** In the page: a fighter drawn under 160px tall keeps its figure clear (UX desk, PR 695): its effect tabs give way to
 *  one count chip, whole inside its own column. */
function smallFighterCovered() {
  const reel = document.querySelector("dialog.bout-reel[open]");
  const problems = [];
  const standings = [];
  for (const fighter of reel.querySelectorAll(".reel-fighter")) {
    const image = fighter.querySelector(".reel-standee img");
    if (!image?.naturalWidth) continue;
    const standing = Math.min(image.offsetHeight, (image.offsetWidth * image.naturalHeight) / image.naturalWidth);
    standings.push(standing);
    if (standing >= 160) continue;
    if (!("small" in reel.dataset)) problems.push(`a fighter drawn ${Math.round(standing)}px tall is not marked small`);
    const tabs = fighter.querySelector(".fx-tabs");
    if (tabs && getComputedStyle(tabs).display !== "none") problems.push(`a fighter drawn ${Math.round(standing)}px tall still wears its effect tabs over the figure`);
    const chip = fighter.querySelector(".reel-standee-count"), column = fighter.getBoundingClientRect();
    const box = chip?.getBoundingClientRect();
    if (box && box.width > 0 && (box.left < column.left - 1 || box.right > column.right + 1)) problems.push(`a small fighter's effect chip runs out of its column`);
  }
  // Never stale: a reel turned on its side, its fighters grown, lets go of it (code desk, PR 698).
  if ("small" in reel.dataset && standings.length && Math.min(...standings) >= 160) problems.push(`the reel keeps its small-fighter layout with every fighter ${Math.round(Math.min(...standings))}px or taller`);
  return problems;
}

/**
 * A phone turned on its side and back mid-bout (code desk, PR 698): at 320x568 upright, then 844x390, then upright
 * again, the small-fighter layout follows the fighters as drawn each time (never left over, never missing).
 */
async function checkRotation(browser, base, failures) {
  const context = await browser.newContext({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });
  try {
    await openStoryAuto(context, 4);
    const page = await context.newPage();
    await page.goto(`${base}#campaigns/story/board`);
    await page.waitForSelector("dialog.bout-reel[open] .bout-reel__skip", { timeout: 30000 });
    await page.locator("dialog.bout-reel[open] .bout-reel__speeds [role=radio]", { hasText: "Step" }).click();
    for (const [width, height] of [[320, 568], [844, 390], [320, 568]]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(400);
      await drawn(page);
      for (const problem of await page.evaluate(smallFighterCovered)) failures.push(`rotated to ${width}x${height}: ${problem}`);
    }
  } catch (error) {
    failures.push(`rotation: ${String(error.message ?? error).split("\n")[0]}`);
  } finally {
    await context.close();
  }
}

/** In the page: a standee's status tab draws its words whole, at any text size (UX desk, PR 700: "RUSH ORDE"). */
function tabWordsClipped() {
  const problems = [];
  for (const tab of document.querySelectorAll("dialog.bout-reel[open] .reel-standee-status .fx-tab")) {
    const words = tab.querySelector("b");
    if (!words || !words.getClientRects().length) continue;
    const box = words.getBoundingClientRect(), stage = tab.closest(".bout-reel__stage").getBoundingClientRect();
    if (words.scrollWidth > words.clientWidth + 1 || box.left < stage.left - 1 || box.right > stage.right + 1) problems.push(`the status tab "${words.textContent.trim()}" clips its words`);
  }
  return problems;
}

/**
 * In the page: a line held to its lines ends on its result (lead, the caption follow-up): the beat's caption and the
 * finish-it offer give way inside a name ("… for 1", "take over?"), never cut off at their end; and once the beat's line
 * has given way to one (`data-tight`), the offer's line, which gives way first, is one line too where it can be.
 */
function linesEndOnResult() {
  const reel = document.querySelector("dialog.bout-reel[open]");
  const caption = reel?.querySelector(":scope > .bout-reel__caption"), offer = reel?.querySelector(".bout-reel__controls .bout-reel__nudge");
  const drawn = (line) => [...line.querySelectorAll(":scope > [aria-hidden]")].map((part) => part.textContent).join("") || line.textContent;
  const problems = [];
  for (const [name, line] of [["caption", caption], ["finish-it offer", offer]]) {
    if (line && line.scrollHeight > line.clientHeight + 1) problems.push(`the ${name} is cut off at its end ("${drawn(line).trim().slice(-40)}" needs ${line.scrollHeight}px of ${line.clientHeight}px)`);
  }
  // An offer whose question alone runs past one line (larger text) keeps its two (ClippedLine's `data-unfit`).
  // At the finish the result is who won: the winner's name keeps at least its first word (lead, #704).
  for (const kept of caption?.querySelectorAll("[data-keep]") ?? []) {
    const word = kept.dataset.keep.match(/^\S+/)?.[0].replace(/[,.:;]$/, "") ?? "";
    if (!kept.textContent.startsWith(word)) problems.push(`the finish's winner gives way past their first word ("${kept.textContent}" for ${kept.dataset.keep})`);
  }
  if (offer && "tight" in reel.dataset && !("unfit" in offer.dataset) && offer.getBoundingClientRect().height > 1.5 * parseFloat(getComputedStyle(offer).lineHeight)) problems.push("the caption keeps to one line while the finish-it offer still takes two");
  return problems;
}

/** One read of the reel while it plays: its watched parts, Story's Stop autopilot, and from 390x844 up the trailing
 *  row whole (only a smaller phone's may scroll in its own box, code desk on #671). */
async function readWatched(page, size) {
  const watched = await page.evaluate(watchedParts, Boolean(size.whole));
  const problems = [...watched.problems, ...await page.evaluate(stopProblems, isPhone(size)), ...await page.evaluate(wordsUnderFloor), ...await page.evaluate(stripScrolls), ...await page.evaluate(smallFighterCovered), ...await page.evaluate(tabWordsClipped), ...await page.evaluate(linesEndOnResult)];
  const hidden = size.rowWhole ? await page.evaluate(trailingHidden) : 0;
  if (hidden > 1) problems.push(`the trailing row scrolls ${hidden}px inside its own box`);
  if (size.rowShown) problems.push(...await page.evaluate(trailingControlsCut));
  return { ...watched, problems };
}

/** The phones Story hosts Stop autopilot in the reel on (story-stopbar.tsx's PHONE_QUERY). */
const isPhone = (size) => size.width <= 720 || (size.height <= 520 && size.touch);

/** The reel's progress bar width: it moves on with every beat. */
const progressNow = () => document.querySelector("dialog.bout-reel[open] .bout-reel__progress i")?.style.width ?? "";

/** Beats a Step run may take before the check calls the reel stuck: a bout is a few dozen at most. */
const MAX_BEATS = 300;

/**
 * In the page: the reel's Tab stops in the order they are seen (WCAG 2.4.3). A stop that comes earlier in the DOM must
 * not sit wholly below a later one (Stay and the ticker once came before the controls they sit under, sideways). A bar
 * pinned to the screen (Story's Stop autopilot, position: fixed) is outside the reel's flow and left out.
 */
function tabOrderProblems() {
  const reel = document.querySelector("dialog.bout-reel[open]");
  const pinned = (element) => { for (let at = element; at && at !== reel; at = at.parentElement) if (getComputedStyle(at).position === "fixed") return true; return false; };
  const stops = [...reel.querySelectorAll("button, [href], input, select, textarea, [tabindex]")]
    .filter((element) => element.tabIndex >= 0 && !element.disabled && element.getClientRects().length > 0 && !pinned(element));
  const problems = [];
  for (let first = 0; first < stops.length; first += 1) for (let second = first + 1; second < stops.length; second += 1) {
    const [early, late] = [stops[first].getBoundingClientRect(), stops[second].getBoundingClientRect()];
    if (early.top >= late.bottom) problems.push(`Tab reaches "${stops[first].textContent.trim().slice(0, 30)}" before "${stops[second].textContent.trim().slice(0, 30)}", which sits above it`);
  }
  return problems;
}

/** Two frames on, so a resize the beat set off (the stage's room follows the caption and controls) has been drawn. */
const drawn = (page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));

/**
 * The watched parts while the reel plays, then in Step mode at every beat to its end (Step adds a row of controls, and
 * a big pose may come late in the bout). Each problem is reported once, with the first beat that shows it.
 */
async function checkWhileWatching(page, where, size, failures) {
  const decoded = await page.waitForFunction(() => [...document.querySelectorAll("dialog.bout-reel[open] .reel-standee img")].every((image) => image.complete && image.naturalHeight > 0), null, { timeout: 10_000 }).then(() => true, () => false);
  if (!decoded) failures.push(`${where}: the fighters' images did not load within 10 s`);
  const playing = await readWatched(page, size);
  for (const problem of [...new Set(await page.evaluate(tabOrderProblems))]) failures.push(`${where}: while it plays, ${problem}`);
  for (const problem of playing.problems) failures.push(`${where}: while it plays, ${problem}`);
  if (size.short && playing.pageScroll > 0) failures.push(`${where}: the page scrolls ${playing.pageScroll}px behind the reel`);
  const step = page.locator("dialog.bout-reel[open] .bout-reel__speeds [role=radio]", { hasText: "Step" });
  if (!(await step.count())) { failures.push(`${where}: the reel has no Step control to measure`); return { playing, beats: 0, shortestFighter: playing.shortestFighter }; }
  await step.click();
  const seenProblems = new Set();
  let beats = 0, shortestFighter = playing.shortestFighter;
  for (; beats < MAX_BEATS; beats += 1) {
    await drawn(page);
    const stepped = await readWatched(page, size);
    shortestFighter = Math.min(shortestFighter, stepped.shortestFighter);
    for (const problem of stepped.problems) if (!seenProblems.has(problem)) { seenProblems.add(problem); failures.push(`${where}: in Step mode at beat ${beats + 1}, ${problem}`); }
    const next = page.locator("dialog.bout-reel[open] .bout-reel__controls button", { hasText: "Next beat" });
    if (!(await next.count())) break;
    const before = await page.evaluate(progressNow);
    await next.click();
    await page.waitForFunction((width) => (document.querySelector("dialog.bout-reel[open] .bout-reel__progress i")?.style.width ?? "") !== width || !document.querySelector("dialog.bout-reel[open] .bout-reel__controls .button.primary:not(.bout-reel__finish)"), before, { timeout: 5_000 }).catch((error) => failures.push(`${where}: Next beat did not move the reel on at beat ${beats + 1} (${error.message.split("\n")[0]})`));
  }
  if (beats >= MAX_BEATS) failures.push(`${where}: the reel was still going after ${MAX_BEATS} beats in Step mode`);
  return { playing, beats, shortestFighter };
}

/**
 * In the page: the reel's rows beside the stage (the heading, the status strip, the K.O. line, the payoff, the notes),
 * each measured by its drawn text, not its box, since a row squeezed shorter than its text draws over the rows below. Read at
 * the top of the reel and scrolled to its end; the pinned footer is left out, as rows pass under it by design.
 */
function overlappingRows() {
  const reel = document.querySelector("dialog.bout-reel[open]");
  const rows = [...reel.children].filter((row) => !row.matches(".bout-reel__stage, .bout-reel__controls, .sr-only, .saga-stopbar") && row.getBoundingClientRect().height > 0);
  // The row's drawn text: its words' line boxes, leaving out text a screen reader alone gets (.sr-only) or that is hidden.
  const textBox = (row) => {
    const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
    let top = Infinity, bottom = -Infinity, left = Infinity, right = -Infinity;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement;
      if (!node.textContent.trim() || parent.closest(".sr-only, [hidden]") || getComputedStyle(parent).visibility === "hidden") continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const line of range.getClientRects()) if (line.width > 0 && line.height > 0) ({ top, bottom, left, right } = { top: Math.min(top, line.top), bottom: Math.max(bottom, line.bottom), left: Math.min(left, line.left), right: Math.max(right, line.right) });
    }
    // A row that scrolls on its own (Stay and the ticker on a short reel) draws only inside its box.
    if (getComputedStyle(row).overflowY !== "visible") { const own = row.getBoundingClientRect(); ({ top, bottom } = { top: Math.max(top, own.top), bottom: Math.min(bottom, own.bottom) }); }
    return top >= bottom ? { top: 0, bottom: 0, left: 0, right: 0, height: 0 } : { top, bottom, left, right, height: bottom - top };
  };
  const clashes = [];
  for (const scroll of [0, reel.scrollHeight]) {
    reel.scrollTop = scroll;
    const boxes = rows.map((row) => ({ name: row.className.split(" ")[0], box: textBox(row) })).filter(({ box }) => box.height > 0);
    for (let first = 0; first < boxes.length; first += 1) for (let second = first + 1; second < boxes.length; second += 1) {
      const [a, b] = [boxes[first].box, boxes[second].box];
      const overlap = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (overlap > 1 && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1) clashes.push(`${boxes[first].name} and ${boxes[second].name} by ${Math.round(overlap)}px`);
    }
  }
  reel.scrollTop = 0;
  return [...new Set(clashes)];
}

/** The Story deal the reel is also stepped through at a sideways and a tall phone: chapter ch-006-1 dealt on seed 5, a long
 *  bout (sixteen beats in Step) whose finish-it offer comes late and whose lines run long, the worst a sweep of seeds
 *  1-20 found for a reel that scrolls late in a bout (#637). The shots' own deal plays fourteen beats. */
const LONG_DEAL = { arcId: "arc-006", chapterId: "ch-006-1", seed: 5 };
const LONG_DEAL_SIZES = ["844x390", "412x915"];

/** One reel stepped to its end at `size` and `theme` (the Story opened by `open`), its finish row and rows read. */
async function finishCase(browser, base, size, theme, { open, label }, failures) {
  const where = `${size.name} ${theme}${label}`;
  const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, isMobile: size.touch, hasTouch: size.touch, colorScheme: theme, reducedMotion: "reduce", serviceWorkers: "block" });
  try {
    await open(context);
    const page = await context.newPage();
    page.on("pageerror", (error) => failures.push(`${where}: page error ${error.message}`));
    await page.goto(`${base}#campaigns/story/board`);
    await page.waitForSelector("dialog.bout-reel[open] .bout-reel__skip", { timeout: 30000 });
    await page.keyboard.press("Shift");
    const { playing, beats, shortestFighter } = await checkWhileWatching(page, where, size, failures);
    // Stepped to its end, the reel has finished; the finish row and focus are read as after a Skip.
    const result = page.evaluate(measureFinish);
    const skip = page.locator("dialog.bout-reel[open] .bout-reel__skip");
    if (await skip.count()) await skip.click();
    const seen = await result;
    const row = { where, ...seen, playing, beats, shortestFighter };
    if (shortestFighter < size.fighter) failures.push(`${where}: a fighter stands ${shortestFighter}px while the reel plays (needs ${size.fighter})`);
    if (!inView(seen.row, seen.height)) failures.push(`${where}: the reel's finish row is at ${seen.row.top}-${seen.row.bottom} on a ${seen.height}px screen`);
    for (const button of seen.buttons) if (!inView(button, seen.height)) failures.push(`${where}: a finish button is at ${button.top}-${button.bottom} on a ${seen.height}px screen`);
    // The reel is a modal dialog: focus outside it is a failure in itself, and would leave nothing here to check.
    if (!seen.focus) failures.push(`${where}: focus is not in the finished reel, so where it landed was not checked`);
    else if (!inView(seen.focus, seen.height)) failures.push(`${where}: focus landed on "${seen.focus.name}" at ${seen.focus.top}-${seen.focus.bottom}, off a ${seen.height}px screen`);
    // Hold the reel open (its Stay toggle) once the payoff is drawn, then read its rows at the top and scrolled.
    const stay = page.locator("dialog.bout-reel[open] .bout-reel__stay button").first();
    if (await stay.count()) await stay.click();
    await page.waitForTimeout(400);
    const room = await page.evaluate(() => { const reel = document.querySelector("dialog.bout-reel[open]"); return { needs: reel.scrollHeight, has: reel.clientHeight }; });
    if (size.whole && room.needs > room.has + 1) failures.push(`${where}: at its finish the reel scrolls: its rows need ${room.needs}px of its ${room.has}px`);
    row.clashes = await page.evaluate(overlappingRows);
    if (row.clashes.length) failures.push(`${where}: the reel's rows draw over each other (${row.clashes.join("; ")})`);
    return row;
  } catch (error) {
    failures.push(`${where}: ${String(error.message ?? error).split("\n")[0]}`);
    return null;
  } finally {
    await context.close();
  }
}

/** A wide fallback font in every face of the reel (the bundled Barlow Condensed failing to load, say, and DejaVu Sans
 *  standing in): font variation never sneaks a wrap or a short fighter past CI's DejaVu (lead, PR 695). */
const WIDE_FONTS = ':root { --pf-label: "DejaVu Sans", sans-serif; --pf-display: "DejaVu Sans", sans-serif; --pf-sans: "DejaVu Sans", sans-serif; --pf-mono: "DejaVu Sans Mono", monospace; }';
const WIDE_FONT_SIZES = ["360x640"];

/** Larger system text (Android's text scaling enlarges px text too; a root font size would not reach the reel, which
 *  sizes its text in px): every element of the reel draws its text 1.25x as it arrives. The fighters keep their floor
 *  and nothing scrolls inside the reel (lead, PR 695: the trailing row folds to its first line and More). */
const LARGE_TEXT_SIZES = ["360x640"];

/** A reel short of room as the finish-it offer comes up (its heading 30px taller, as a long title or a larger system
 *  font might make it): the offer's line keeps to one first, then the caption, each still ending on its result (lead,
 *  the caption follow-up). The plain runs seldom need either lever, so this is the run that shows them. */
const SHORT_OF_ROOM = 'dialog.bout-reel[open] > .bout-reel__head { padding-bottom: 30px !important; }';
const SHORT_OF_ROOM_SIZES = ["360x640"];

async function largeText(context) {
  await context.addInitScript(() => {
    // Not compounding: each element's own size, read before any is scaled, times 1.25; an element whose size only
    // follows its parent's is left to follow the scaled parent (lead, PR 700).
    const scaled = new WeakSet();
    const scale = (root) => {
      const batch = [root, ...root.querySelectorAll("*")].filter((element) => element instanceof HTMLElement && !scaled.has(element));
      const original = new Map(batch.map((element) => [element, parseFloat(getComputedStyle(element).fontSize)]));
      for (const element of batch) {
        const parent = element.parentElement, size = original.get(element);
        const parentSize = parent ? original.get(parent) ?? parseFloat(getComputedStyle(parent).fontSize) : Number.NaN;
        scaled.add(element);
        if (size !== parentSize) element.style.fontSize = `${size * 1.25}px`;
      }
    };
    addEventListener("DOMContentLoaded", () => new MutationObserver((records) => {
      for (const record of records) for (const node of record.addedNodes) if (node instanceof HTMLElement && node.closest("dialog.bout-reel")) scale(node);
    }).observe(document.body, { childList: true, subtree: true }));
  });
}

/** The page gets `css` as it loads. */
async function addStyle(context, css) {
  await context.addInitScript((rules) => { addEventListener("DOMContentLoaded", () => { const style = document.createElement("style"); style.textContent = rules; document.head.append(style); }); }, css);
}

const wideFonts = (context) => addStyle(context, WIDE_FONTS);

export async function checkReelFinish(browser, base, failures) {
  const measured = [];
  const shots = { open: (context) => openStoryAuto(context, 4), label: "" };
  const wide = { open: async (context) => { await openStoryAuto(context, 4); await wideFonts(context); }, label: " wide font" };
  const large = { open: async (context) => { await openStoryAuto(context, 4); await largeText(context); }, label: " larger text" };
  const long = { open: (context) => openStoryChapter(context, 4, LONG_DEAL), label: " long deal" };
  const squeezed = { open: async (context) => { await openStoryAuto(context, 4); await addStyle(context, SHORT_OF_ROOM); }, label: " short of room" };
  for (const size of REEL_FINISH_SIZES) for (const theme of ["light", "dark"]) {
    const row = await finishCase(browser, base, size, theme, shots, failures);
    if (row) measured.push(row);
  }
  for (const size of REEL_FINISH_SIZES.filter((candidate) => WIDE_FONT_SIZES.includes(candidate.name))) for (const theme of ["light", "dark"]) {
    const row = await finishCase(browser, base, size, theme, wide, failures);
    if (row) measured.push(row);
  }
  for (const size of REEL_FINISH_SIZES.filter((candidate) => LARGE_TEXT_SIZES.includes(candidate.name))) for (const theme of ["light", "dark"]) {
    for (const variant of [large]) {
      const row = await finishCase(browser, base, size, theme, variant, failures);
      if (row) measured.push(row);
    }
  }
  for (const size of REEL_FINISH_SIZES.filter((candidate) => SHORT_OF_ROOM_SIZES.includes(candidate.name))) for (const theme of ["light", "dark"]) {
    const row = await finishCase(browser, base, size, theme, squeezed, failures);
    if (row) measured.push(row);
  }
  for (const size of REEL_FINISH_SIZES.filter((candidate) => LONG_DEAL_SIZES.includes(candidate.name))) for (const theme of ["light", "dark"]) {
    const row = await finishCase(browser, base, size, theme, long, failures);
    if (row) measured.push(row);
  }
  await checkRotation(browser, base, failures);
  for (const size of REEL_FINISH_SIZES.filter((candidate) => candidate.offer)) for (const theme of ["light", "dark"]) {
    measured.push(await checkFinishItOffer(browser, base, size, theme, failures));
  }
  return measured;
}

/**
 * The finish-it offer (the UX desk, Dec 23: sideways, "… is nearly down: finish it yourself?" grew the column beside the
 * stage, the stage grew with it and the fighters and the strip went below the fold). Stepped from the first beat to the
 * offer: the stage keeps the height it had, every watched part still fits, and the offer and each control can be
 * scrolled into view inside the controls, each button at least 44px tall.
 */
async function checkFinishItOffer(browser, base, size, theme, failures) {
  const where = `${size.name} ${theme} offer`;
  const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, isMobile: size.touch, hasTouch: size.touch, colorScheme: theme, reducedMotion: "reduce", serviceWorkers: "block" });
  try {
    await openStoryAuto(context, 1);
    const page = await context.newPage();
    page.on("pageerror", (error) => failures.push(`${where}: page error ${error.message}`));
    await page.goto(`${base}#campaigns/story/board`);
    await page.waitForSelector("dialog.bout-reel[open] .bout-reel__skip", { timeout: 30000 });
    await page.locator("dialog.bout-reel[open] .bout-reel__speeds [role=radio]", { hasText: "Step" }).click();
    await drawn(page);
    const stageHeight = () => page.evaluate(() => Math.round(document.querySelector("dialog.bout-reel[open] .bout-reel__stage").getBoundingClientRect().height));
    const before = await stageHeight();
    // The offer follows the HP bars, which drop once the hit lands, a moment after the beat is drawn.
    const offered = () => page.locator("dialog.bout-reel[open] .bout-reel__nudge").waitFor({ timeout: 1_500 }).then(() => true, () => false);
    let beat = 1;
    for (; beat < MAX_BEATS && !(await offered()); beat += 1) {
      const next = page.locator("dialog.bout-reel[open] .bout-reel__controls button", { hasText: "Next beat" });
      if (!(await next.count())) { failures.push(`${where}: the reel ended without the finish-it offer`); return { where, offerBeat: 0 }; }
      const width = await page.evaluate(progressNow);
      await next.click();
      await page.waitForFunction((was) => (document.querySelector("dialog.bout-reel[open] .bout-reel__progress i")?.style.width ?? "") !== was, width, { timeout: 5_000 });
      await drawn(page);
    }
    if (beat >= MAX_BEATS) { failures.push(`${where}: no finish-it offer within ${MAX_BEATS} beats`); return { where, offerBeat: 0 }; }
    await drawn(page);
    const after = await stageHeight();
    if (Math.abs(after - before) > 1) failures.push(`${where}: at beat ${beat} the stage went from ${before}px to ${after}px`);
    for (const problem of (await readWatched(page, size)).problems) failures.push(`${where}: at beat ${beat}, ${problem}`);
    for (const problem of await page.evaluate(offerReachable)) failures.push(`${where}: at beat ${beat}, ${problem}`);
    return { where, offerBeat: beat, stageHeight: after };
  } catch (error) {
    failures.push(`${where}: ${String(error.message ?? error).split("\n")[0]}`);
    return { where, offerBeat: 0 };
  } finally {
    await context.close();
  }
}

/** In the page: the offer in view as it fires, then the offer and each control, scrolled into view in turn, sit inside the controls and the screen; buttons are 44px or taller. */
function offerReachable() {
  const controls = document.querySelector("dialog.bout-reel[open] .bout-reel__controls");
  const problems = [];
  // Tab reaches the choice first, in the order it is seen (WCAG 2.4.3).
  const firstStop = [...controls.querySelectorAll("button")].find((button) => button.tabIndex >= 0);
  if (!firstStop?.matches(".bout-reel__takeover")) problems.push(`Tab reaches "${firstStop?.textContent.trim()}" before Take over`);
  // The offer is on screen the moment it fires, before anything is scrolled.
  const offer = controls.querySelector(".bout-reel__nudge"), shown = offer.getBoundingClientRect(), frame = controls.getBoundingClientRect();
  if (shown.top < frame.top - 1 || shown.bottom > frame.bottom + 1 || shown.bottom > innerHeight) problems.push(`the offer (${Math.round(shown.top)}-${Math.round(shown.bottom)}) is not in view without scrolling (controls ${Math.round(frame.top)}-${Math.round(frame.bottom)})`);
  // Every control whole as the offer fires, the playback row (Step, the speeds, Next beat) included: nothing to scroll to.
  for (const part of controls.querySelectorAll(".bout-reel__nudge, button")) {
    const seen = part.getBoundingClientRect();
    if (seen.top < frame.top - 1 || seen.bottom > frame.bottom + 1) problems.push(`"${part.textContent.trim().slice(0, 40)}" shows ${Math.max(0, Math.round(Math.min(seen.bottom, frame.bottom) - Math.max(seen.top, frame.top)))} of its ${Math.round(seen.height)}px until the controls are scrolled`);
  }
  for (const part of controls.querySelectorAll(".bout-reel__nudge, button")) {
    part.scrollIntoView({ block: "nearest" });
    const [box, room] = [part.getBoundingClientRect(), controls.getBoundingClientRect()];
    const name = part.textContent.trim().slice(0, 40);
    if (box.top < room.top - 1 || box.bottom > room.bottom + 1 || box.bottom > innerHeight) problems.push(`"${name}" cannot be scrolled into view (${Math.round(box.top)}-${Math.round(box.bottom)}, controls ${Math.round(room.top)}-${Math.round(room.bottom)})`);
    if (part.matches("button") && box.height < 44) problems.push(`"${name}" is ${Math.round(box.height)}px tall, under 44px`);
  }
  controls.scrollTop = 0;
  return problems;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { createRequire } = await import("node:module");
  const { chromium } = createRequire(import.meta.url)("playwright");
  const base = process.argv[process.argv.indexOf("--base") + 1];
  if (!process.argv.includes("--base") || !base) throw new Error("usage: node scripts/check/reel-finish-check.mjs --base http://localhost:4173/<site path>/");
  const browser = await chromium.launch();
  const failures = [];
  const measured = await checkReelFinish(browser, base, failures);
  for (const row of measured.filter((entry) => "offerBeat" in entry)) console.log(`${row.where.padEnd(22)} offer at beat ${row.offerBeat}, stage held at ${row.stageHeight}px`);
  for (const row of measured.filter((entry) => !("offerBeat" in entry))) console.log(`${row.where.padEnd(16)} row ${row.row.top}-${row.row.bottom} of ${row.height}, ${row.beats} beats stepped, fighters ${row.shortestFighter}px or taller${row.focus ? `, focus "${row.focus.name}" ${row.focus.top}-${row.focus.bottom}` : ""}${row.clashes?.length ? `, overlaps: ${row.clashes.join("; ")}` : ", rows clear"}`);
  await browser.close();
  console.log(failures.length ? `\n${failures.join("\n")}` : "\nThe finish row and its focus are in view at every size.");
  process.exitCode = failures.length ? 1 : 0;
}
