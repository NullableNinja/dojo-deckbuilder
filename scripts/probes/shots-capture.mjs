// The screenshot harness's capture (scripts/probes/shots.mjs): what the page's media queries read while a shot is
// taken, and a whole-page capture that never leaves the size's own window.
//
// Why --full-page is stitched: a capture beyond the window (Playwright's fullPage, or Chrome's captureBeyondViewport)
// drops the touch emulation while it draws, so (pointer: coarse), (hover: none) and (any-pointer: coarse) read false
// and a phone is laid out as a desktop with a mouse; Chrome then leaves them false for the rest of the page. Growing
// the window to the page's height instead (#149) loses the landscape phone's (max-height: 500px). So the page is
// captured a window at a time, scrolled, and the pieces are joined: nothing about the window or its emulation changes.

/** The media queries a shot is checked against: the app's landscape-phone layout and the touch phone's pointer. */
export const LANDSCAPE_PHONE_QUERY = "(orientation: landscape) and (max-height: 500px)";
export const WATCHED_MEDIA = {
  landscapePhone: LANDSCAPE_PHONE_QUERY,
  coarsePointer: "(pointer: coarse)",
  noHover: "(hover: none)",
};

/** An init script: records every change of the watched media queries (a capture that alters emulation trips one). */
export function watchMedia(queries) {
  const flips = [];
  window.__shotsMedia = { flips };
  for (const [name, query] of Object.entries(queries)) matchMedia(query).addEventListener("change", (event) => flips.push(`${name} became ${event.matches}`));
}

/** The window and the watched media as the page reads them now, and the media flips since `clearMediaFlips`. */
export const readWindow = (page) => page.evaluate((queries) => ({
  width: window.innerWidth,
  height: window.innerHeight,
  ...Object.fromEntries(Object.entries(queries).map(([name, query]) => [name, matchMedia(query).matches])),
  flips: [...(window.__shotsMedia?.flips ?? [])],
}), WATCHED_MEDIA);
export const clearMediaFlips = (page) => page.evaluate(() => { if (window.__shotsMedia) window.__shotsMedia.flips.length = 0; });

/**
 * What is wrong with the window a shot was taken in: not the size's own width and height (a window grown to the page
 * renders a different layout), a landscape phone the app does not read as one, a phone without the touch pointer (or a
 * tablet or desktop with it), or any watched media query that changed while the shot was taken.
 */
export function windowProblems(size, seen) {
  const problems = [];
  if (seen.width !== size.width || seen.height !== size.height) problems.push(`the window was ${seen.width}x${seen.height}, not ${size.width}x${size.height}`);
  if (size.name === "phone-landscape" && !seen.landscapePhone) problems.push(`the landscape phone layout did not apply (${LANDSCAPE_PHONE_QUERY} is false)`);
  const touch = Boolean(size.phone || size.touch);
  const device = size.phone ? "a touch phone" : touch ? "a touch tablet" : "a mouse screen";
  if (seen.coarsePointer !== undefined && seen.coarsePointer !== touch) problems.push(`(pointer: coarse) was ${seen.coarsePointer} on ${device}`);
  if (seen.noHover !== undefined && seen.noHover !== touch) problems.push(`(hover: none) was ${seen.noHover} on ${device}`);
  if (seen.flips?.length) problems.push(`the media changed while the shot was taken: ${seen.flips.join(", ")}`);
  return problems;
}

/** Two frames, so whatever the last change set off (a scroll handler, a React render) is on screen. */
const nextFrames = (page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));

/** In the page: how many fixed or sticky parts are on show, and how many of them are not yet marked. */
function fixedParts() {
  const parts = [...document.querySelectorAll("body *")].filter((node) => ["fixed", "sticky"].includes(getComputedStyle(node).position) && node.getClientRects().length);
  return { shown: parts.length, unmarked: parts.filter((node) => !node.dataset.shotsEdge).length };
}
const unmarkedFixedParts = () => [...document.querySelectorAll("body *")].some((node) => ["fixed", "sticky"].includes(getComputedStyle(node).position) && node.getClientRects().length && !node.dataset.shotsEdge);

/** In the page: marks each new fixed or sticky part by the edge it holds, and shows top parts only in the first piece,
 * bottom parts only in the last. */
function markFixedParts({ first, last }) {
  for (const node of document.querySelectorAll("body *")) {
    if (node.dataset.shotsEdge || !["fixed", "sticky"].includes(getComputedStyle(node).position)) continue;
    const box = node.getBoundingClientRect();
    node.dataset.shotsEdge = box.top + box.bottom < window.innerHeight ? "top" : "bottom";
  }
  for (const node of document.querySelectorAll("[data-shots-edge]")) node.style.visibility = (node.dataset.shotsEdge === "top" ? first : last) ? "" : "hidden";
}

/** Waits (up to 2 s) until the fixed and sticky parts on show have held still for 300 ms. */
async function fixedPartsSettled(page) {
  let last = null, still = 0;
  for (const until = Date.now() + 2000; Date.now() < until && still < 3;) {
    await page.waitForTimeout(100);
    const now = JSON.stringify(await page.evaluate(fixedParts));
    still = now === last ? still + 1 : 0;
    last = now;
  }
}

/** Canvas height Chrome draws in one piece (a taller page is captured to here and reported). */
const MAX_CANVAS_PX = 32_000;

/**
 * The whole page as one PNG, taken a window at a time. Fixed and sticky parts would repeat in every piece, so each
 * shows once: one held at the top (a header) in the first piece, one held at the bottom (the bottom bar) in the last,
 * which lands it at the foot of the page, where a reader scrolling the whole page ends. Returns the PNG and whether
 * the page was cut short.
 */
export async function captureWholePage(page, { animations }) {
  const { total, view, scale } = await page.evaluate(() => ({ total: document.scrollingElement.scrollHeight, view: window.innerHeight, scale: window.devicePixelRatio }));
  const height = Math.min(total, Math.floor(MAX_CANVAS_PX / scale));
  const tops = [];
  for (let top = 0; top < height; top += view) tops.push(Math.min(top, Math.max(0, height - view)));
  const pieces = [];
  try {
    for (const [index, top] of tops.entries()) {
      // Scroll and let the page answer it: a part can appear only once the page scrolls (a "Top" button), on its own
      // delay. Once its fixed and sticky parts hold still, each is shown in one piece only; one that turns up during the
      // capture anyway is marked and the piece taken again.
      await page.evaluate((top) => window.scrollTo(0, top), top);
      await fixedPartsSettled(page);
      let png;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        await page.evaluate(markFixedParts, { first: index === 0, last: index === tops.length - 1 });
        await nextFrames(page);
        png = await page.screenshot({ caret: "hide", animations });
        if (!(await page.evaluate(unmarkedFixedParts))) break;
      }
      pieces.push({ top, png: png.toString("base64") });
    }
  } finally {
    await page.evaluate(() => {
      for (const node of document.querySelectorAll("[data-shots-edge]")) { node.style.visibility = ""; delete node.dataset.shotsEdge; }
      window.scrollTo(0, 0);
    });
  }
  const joined = await page.evaluate(async ({ pieces, width, height, scale }) => {
    const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(width * scale), height: Math.round(height * scale) });
    const context = canvas.getContext("2d");
    for (const { top, png } of pieces) {
      const image = new Image();
      image.src = `data:image/png;base64,${png}`;
      await image.decode();
      context.drawImage(image, 0, Math.round(top * scale));
    }
    return canvas.toDataURL("image/png").split(",")[1];
  }, { pieces, width: await page.evaluate(() => window.innerWidth), height, scale });
  return { png: Buffer.from(joined, "base64"), cut: total > height };
}

/** Every font the page has asked for is in: a face still loading would swap in, and move text, after the capture. */
export const fontsSettled = (page) => page.evaluate(() => document.fonts.ready.then(() => document.fonts.status === "loaded"));

/**
 * Lays every line of text out again with the fonts as they are now, before a capture. Text first laid out while a web
 * font was swapping in can keep a baseline one CSS pixel off after the swap, with its boxes, computed style and font all
 * unchanged: which way depended on when the font arrived, so #play's "No Location" plaque came out one of two ways about
 * half the time on one build. Turning an inherited font property off and back within one task re-shapes all text and
 * is never painted, so no observer, focus or scroll position sees it.
 */
export const relayTextOut = (page) => page.evaluate(() => {
  const root = document.documentElement.style;
  const before = root.getPropertyValue("font-synthesis");
  root.setProperty("font-synthesis", "none");
  void document.body.offsetHeight;
  root.setProperty("font-synthesis", before);
  void document.body.offsetHeight;
});

/**
 * The duel on screen when a shot is taken, if any: its seed (from the save the mat keeps before its first move) and
 * the hand in the order the page shows it. A seeded run must deal the same every time, so every shot records the deal:
 * a shot that differs because the deal did can then be told apart from a change (the test-integrity lane, Dec 23).
 */
export const readDuel = (page) => page.evaluate(() => {
  const key = Object.keys(localStorage).find((name) => name.endsWith("ddb-engine-duel"));
  let seed = null;
  try { seed = key ? JSON.parse(localStorage.getItem(key))?.setup?.seed ?? null : null; } catch (error) { seed = `unreadable (${error.message})`; }
  const hand = [...document.querySelectorAll(".pm-card, .qd-hand-card-face")].map((card) => (card.getAttribute("aria-label") || card.textContent || "").split(".")[0].trim()).filter(Boolean);
  return seed === null && !hand.length ? null : { seed, hand };
});

/** A shot's duel as one line for the run's report: "duel seed 123, hand Basic Jab / Cover Up / …". */
export const duelLine = (duel) => (duel ? `duel seed ${duel.seed ?? "none"}${duel.hand.length ? `, hand ${duel.hand.join(" / ")}` : ""}` : "");
