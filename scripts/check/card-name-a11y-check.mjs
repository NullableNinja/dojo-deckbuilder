#!/usr/bin/env node
// Browser check that every card face's name is read once, as the plain name (docs/decisions/card-name-soft-hyphens.md).
// A face prints a name whose breaks differ by face width in three copies and shows one, and its soft hyphens
// (U+00AD) are there for line breaking only. On the built site, for each face type (standard and two-faces in the Card
// Library, the character card on #play), at the face's own width and forced to the width of each other copy (under 90 px,
// and 101 to 139 px: docs/decisions/card-name-nine-letter-breaks.md), the check reads Chromium's accessibility tree:
// - the name heading's computed name is the plain card name: no soft hyphen, nothing doubled;
// - the heading holds the name's text once: the hidden copy is display: none, so it is not in the tree at all (a
//   visually hidden copy would still be read in browse mode);
// - a named control around the face (a Library tile, a fighter pick) carries the name once and without soft hyphens.
//   A decorative face (aria-hidden inside such a control) is not read itself; only its control is checked.
// npm run a11y:check runs it after axe, in the same browser on the same built site (scripts/probes/a11y-axe.mjs).
//   npm run build && npm run cards:name-check -- [--dist dist]   (on its own)
import { resolve } from "node:path";
import { loadPlaywright, serveDist, veteranSave } from "../measure/perf-audit.mjs";
import { SIZES, parseArgs, settle, shotContext } from "../probes/shots.mjs";

const SOFT_HYPHEN = "\u00ad";
/** Each face type and where the built site shows it; `face` is the player's chosen face (app/cards/card-style.ts). */
const FACES = [
  { face: "standard", route: "cards" },
  { face: "two-faces", route: "cards" },
  { face: "character", route: "play", size: "phone-390" },
];
const FACE_RECORD = "paper-fu:paper-fu-card-face-v1";
/** One width in each band card-face.css shows another copy in: eight-letter breaks, then no nine-letter breaks. */
const FORCED_WIDTHS = [82, 117];

/** Each name heading, marked with its control, and its name as the eye reads it: the shown copy without soft hyphens. */
const VISIBLE_NAMES = () => [...document.querySelectorAll(".pf-face h3")].map((heading, index) => {
  heading.dataset.nameCheck = String(index);
  const control = heading.closest("button, a[href], [role='button'], [role='link']");
  if (control) control.dataset.nameControl = String(index);
  const shown = [...heading.querySelectorAll(":scope > span")].find((copy) => getComputedStyle(copy).display !== "none") ?? heading;
  return { index, face: heading.closest(".pf-face").dataset.face, visible: shown.textContent.replaceAll("\u00ad", ""), decorative: Boolean(heading.closest("[aria-hidden='true']")), hasControl: Boolean(control) };
});

async function nodeOf(cdp, selector) {
  const { result } = await cdp.send("Runtime.evaluate", { expression: `document.querySelector(${JSON.stringify(selector)})` });
  const { node } = await cdp.send("DOM.describeNode", { objectId: result.objectId });
  return node.backendNodeId;
}

/** What the accessibility tree says about one name heading. */
async function readHeading(cdp, { index, hasControl }) {
  const backendNodeId = await nodeOf(cdp, `[data-name-check="${index}"]`);
  const [heading] = (await cdp.send("Accessibility.getPartialAXTree", { backendNodeId, fetchRelatives: false })).nodes;
  const texts = (await cdp.send("Accessibility.queryAXTree", { backendNodeId, role: "StaticText" })).nodes.map((node) => node.name?.value ?? "");
  let controlName = null;
  if (hasControl) {
    const controlId = await nodeOf(cdp, `[data-name-control="${index}"]`);
    const [control] = (await cdp.send("Accessibility.getPartialAXTree", { backendNodeId: controlId, fetchRelatives: false })).nodes;
    // A control that is not rendered (a list the layout hides) is not read at all.
    if (control && !control.ignored) controlName = control.name?.value ?? "";
  }
  const rendered = !heading?.ignoredReasons?.some((reason) => reason.name === "notRendered");
  return { rendered, name: heading?.name?.value ?? "", texts, controlName };
}

const count = (text, part) => text.split(part).length - 1;

function problemsOf({ visible, face, decorative }, { rendered, name, texts, controlName }, where) {
  const problems = [];
  if (!rendered) return problems;
  const label = `${where} ${face} "${visible}"`;
  if (!decorative && name !== visible) problems.push(`${label}: the heading is read as ${JSON.stringify(name)}`);
  const read = texts.join("").replaceAll(SOFT_HYPHEN, "");
  if (!decorative && count(read, visible) !== 1) problems.push(`${label}: the heading's text in the tree is ${JSON.stringify(texts)}`);
  if (controlName !== null && (controlName.includes(SOFT_HYPHEN) || count(controlName, visible) !== 1)) problems.push(`${label}: its control is read as ${JSON.stringify(controlName)}`);
  return problems;
}

async function checkFace(browser, origin, { face, route, size: sizeName = "desktop" }) {
  const size = SIZES.find((entry) => entry.name === sizeName);
  const context = await shotContext(browser, { size, theme: "light", saved: veteranSave(), opts: { ...parseArgs(["--routes", route]), scale: 1 } });
  if (face !== "character") await context.addInitScript(([key, face]) => localStorage.setItem(key, JSON.stringify({ face, caseFileGranted: true, noticeShown: true })), [FACE_RECORD, face]);
  const page = await context.newPage();
  await page.goto(`${origin}#${route}`);
  await settle(page);
  const cdp = await context.newCDPSession(page);
  await cdp.send("DOM.getDocument");
  await cdp.send("Accessibility.enable");
  const problems = [];
  let checked = 0;
  for (const width of [null, ...FORCED_WIDTHS]) {
    const where = width === null ? "own width" : `${width} px`;
    if (width !== null) await page.evaluate((width) => { for (const card of document.querySelectorAll(".pf-face")) card.style.setProperty("width", `${width}px`, "important"); }, width);
    const headings = (await page.evaluate(VISIBLE_NAMES)).filter((heading) => heading.face === face);
    let read = 0;
    for (const heading of headings) {
      const tree = await readHeading(cdp, heading);
      problems.push(...problemsOf(heading, tree, where));
      if (tree.rendered && !heading.decorative) read += 1;
    }
    if (!read) problems.push(`${where}: no ${face} face read on #${route}`);
    checked += read;
  }
  await context.close();
  return { face, checked, problems };
}

/** Checks every face type with an already open browser and served site; prints a line per face and returns the problems. */
export async function checkCardNames(browser, origin) {
  let failing = 0;
  for (const entry of FACES) {
    const { face, checked, problems } = await checkFace(browser, origin, entry);
    console.log(`${problems.length ? "✗" : "✓"} card names, ${face}: ${checked} name headings read once, as the plain name`);
    for (const problem of problems.slice(0, 20)) console.log(`    ${problem}`);
    failing += problems.length;
  }
  return failing;
}

async function main() {
  const args = process.argv.slice(2);
  const distAt = args.indexOf("--dist");
  const server = await serveDist(resolve(distAt >= 0 ? args[distAt + 1] : "dist"));
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch();
  try {
    if (await checkCardNames(browser, `${server.origin}${server.base}`)) process.exitCode = 1;
  } finally {
    await browser.close();
    server.close();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((error) => { console.error(error); process.exit(1); });
