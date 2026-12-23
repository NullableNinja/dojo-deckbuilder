// The Acquisition Desk's Market cards read cleanly and their inspect controls are real targets, run by
// scripts/check/shell-check.mjs or on its own:
//   node scripts/check/desk-market.mjs --base http://localhost:5173/dojo-deckbuilder/
// A seeded Quick Duel is played by the engine's own Auto up to the player's Ascend and queued as a launch, so #play
// opens the mat with the Upgrade desk on its Market. At the tablet sizes (upright and sideways, 768 to 1180) and a
// desktop, in light and dark, for every Market card:
//   - no line of its printed words (name, effect line, rules, rail) runs over another block's (a digital face prints
//     them itself; a raster tile draws its own name and rules strip);
//   - the inspect control is at least 44 x 44 px, inside its own card, on top at its centre, and its lens covers
//     neither the card's name nor its price tag;
//   - the lens is drawn in the ink-panel structure fill, never a green;
//   - a card the player can buy says so in words on the tile ("Buy"), clear of the face's words, its price and the
//     inspect control, so its reach never rests on the border's colour alone.
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { saveEntries, veteranSave } from "../measure/perf-audit.mjs";
import { REPRINT_NOTE_READ, closePassingNotes, passMatchIntro, settle } from "../probes/shots.mjs";
import { newMatSession } from "../../app/mat/mat-session.ts";
import { handToAuto, stepPaced } from "../../app/mat/auto-battle-controls.ts";
import gameDefinition from "../../app/data/game-definition.json" with { type: "json" };

const require = createRequire(import.meta.url);
export const DESK_SIZES = [[768, 1024], [820, 1180], [1024, 768], [1180, 820], [1440, 900]];
const MIN_TARGET = 44;
/** Where a queued launch waits for #play (app/play/launch-queue.ts). */
const LAUNCH_KEY = "paper-fu:paper-fu-launch-v1";
const MAX_AUTO_STEPS = 2000;

/** A seeded Quick Duel at the player's own Ascend in round 2, the seat handed back to the player. */
export function launchAtOwnAscend() {
  const start = { mode: "quick-duel", fighterId: "DDB-CHR-CORE-014", opponentId: "DDB-CHR-CORE-031", seed: 11, table: {}, difficulty: "certified" };
  const session = newMatSession(start, { rulesVersion: gameDefinition.rulesRevision, table: {}, difficulty: "certified", player: "" });
  handToAuto(session, 0, "balanced");
  const atOwnAscend = () => session.game.phase === "Ascend" && session.game.activePlayer === 0 && session.waitingOn() === 0 && session.game.round >= 2;
  for (let step = 0; step < MAX_AUTO_STEPS && !session.over && !atOwnAscend(); step += 1) stepPaced(session);
  if (!atOwnAscend()) throw new Error("the seeded duel never reached the player's Ascend");
  session.setController(0, { kind: "person" });
  return { ...start, restore: session.save() };
}

/** The blocks of printed words on a Market card: a face's name, effect line, rules and rail; a raster tile's strip and
 *  type strip; the move a digital tile offers. */
const NAMES = ".sf-name, .play-card-fallback b";
const OFFER = ".play-card-hint, .play-card-kind";
const WORDS = `${NAMES}, .sf-summary, .sf-rules, .sf-rail, .play-card-fallback small, ${OFFER}`;

/** Runs in the page: each Market card's blocks of words (line boxes), its inspect control, lens and price tag. */
function measureMarket([names, words, offer]) {
  const lineBoxes = (element) => {
    const style = getComputedStyle(element);
    if (style.display === "none" || style.visibility === "hidden") return [];
    const range = document.createRange();
    range.selectNodeContents(element);
    return [...range.getClientRects()].filter((box) => box.width > 0 && box.height > 0).map((box) => ({ left: box.left, top: box.top, right: box.right, bottom: box.bottom }));
  };
  const blocksOf = (card, selector) => [...card.querySelectorAll(selector)].map((element) => ({ label: element.className || element.tagName.toLowerCase(), boxes: lineBoxes(element) })).filter((block) => block.boxes.length);
  const boxOf = (element) => { const box = element?.getBoundingClientRect(); return box ? { left: box.left, top: box.top, right: box.right, bottom: box.bottom } : null; };
  const swatch = document.createElement("i");
  swatch.style.color = "var(--pf-ink-panel)";
  document.body.append(swatch);
  const inkPanel = getComputedStyle(swatch).color;
  swatch.remove();
  return [...document.querySelectorAll(".ascend-market-grid .play-card")].map((card) => {
    // The Market scrolls sideways and the desk body may scroll down: bring the control in, as a player would, so a tap
    // at its centre lands on the screen. Boxes are then read in that scroll position; `shift` puts the target back in
    // the row's own coordinates for comparing neighbours.
    const inspect = card.querySelector(".play-card-inspect");
    // The row snaps each card's start to its edge, so the card comes in at its snap point and the control follows.
    card.scrollIntoView({ behavior: "instant", block: "nearest", inline: "start" });
    inspect?.scrollIntoView({ behavior: "instant", block: "nearest", inline: "nearest" });
    const target = boxOf(inspect);
    const shift = card.closest(".ascend-market-grid")?.scrollLeft ?? 0;
    const lens = inspect?.querySelector(".play-card-inspect-lens");
    const centre = target && document.elementFromPoint((target.left + target.right) / 2, (target.top + target.bottom) / 2);
    return {
      name: card.querySelector(".sf-name")?.getAttribute("aria-label") ?? card.querySelector(".play-card-fallback b")?.textContent ?? card.dataset.cardId,
      names: blocksOf(card, names).flatMap((block) => block.boxes),
      words: blocksOf(card, words),
      buyable: card.querySelector(".play-card-main")?.disabled === false,
      offers: blocksOf(card, offer).map((block) => ({ ...block, text: card.querySelector(offer)?.textContent?.trim() ?? "" })),
      card: boxOf(card), target, lens: boxOf(lens), price: boxOf(card.querySelector(".sf-price, .play-card-meta > b")),
      rowTarget: target && { ...target, left: target.left + shift, right: target.right + shift },
      onTop: Boolean(centre && inspect?.contains(centre)), coveredBy: centre && !inspect?.contains(centre) ? `${centre.tagName.toLowerCase()}.${[...centre.classList].join(".")}` : null,
      lensFill: lens ? getComputedStyle(lens).backgroundColor : null, inkPanel,
    };
  });
}

const overlapArea = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
const inside = (inner, outer) => inner.left >= outer.left - 0.5 && inner.top >= outer.top - 0.5 && inner.right <= outer.right + 0.5 && inner.bottom <= outer.bottom + 0.5;
const sized = (box) => `${Math.round(box.right - box.left)}x${Math.round(box.bottom - box.top)}`;

/** The problems with one measured Market card, each naming the card. */
export function cardProblems(card) {
  const problems = [];
  problems.push(...wordClashes(card));
  if (!card.target) return [...problems, `${card.name}: no inspect control`];
  const width = card.target.right - card.target.left;
  const height = card.target.bottom - card.target.top;
  if (width < MIN_TARGET || height < MIN_TARGET) problems.push(`${card.name}: inspect target ${sized(card.target)}, under ${MIN_TARGET}x${MIN_TARGET}`);
  if (!inside(card.target, card.card)) problems.push(`${card.name}: inspect target reaches outside its card`);
  if (!card.onTop) problems.push(`${card.name}: ${card.coveredBy ?? "nothing on screen"} covers the inspect control's centre`);
  if (card.lens && card.price && overlapArea(card.lens, card.price) > 1) problems.push(`${card.name}: the inspect lens covers the price`);
  if (card.lens && card.names.some((name) => overlapArea(card.lens, name) > 1)) problems.push(`${card.name}: the inspect lens covers the name`);
  problems.push(...offerProblems(card));
  if (card.lensFill !== card.inkPanel) problems.push(`${card.name}: inspect lens fill ${card.lensFill}, not the ink panel ${card.inkPanel}`);
  return problems;
}

/** A card the player can buy names the move in words, clear of its price and of the inspect control. */
function offerProblems(card) {
  if (!card.buyable) return [];
  const offer = card.offers.find((block) => block.text);
  if (!offer) return [`${card.name}: can be bought but the tile shows no word saying so`];
  const boxes = offer.boxes;
  return [
    ...(card.price && boxes.some((box) => overlapArea(box, card.price) > 1) ? [`${card.name}: "${offer.text}" covers the price`] : []),
    ...(boxes.some((box) => overlapArea(box, card.target) > 1) ? [`${card.name}: "${offer.text}" sits under the inspect control`] : []),
  ];
}

/** Two blocks of a card's printed words that run into each other, by their class names. */
function wordClashes(card) {
  return card.words.flatMap((block, index) => card.words.slice(index + 1)
    .filter((other) => block.boxes.some((line) => other.boxes.some((otherLine) => overlapArea(line, otherLine) > 1)))
    .map((other) => `${card.name}: "${block.label}" text runs into "${other.label}" text`));
}

/** Inspect targets of neighbouring cards never meet. */
function neighbourProblems(cards) {
  return cards.slice(1).flatMap((card, index) => {
    const previous = cards[index];
    return card.rowTarget && previous.rowTarget && overlapArea(card.rowTarget, previous.rowTarget) > 0 ? [`${previous.name} and ${card.name}: inspect targets overlap`] : [];
  });
}

async function openDesk(browser, base, launch, { width, height, theme }) {
  const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme, reducedMotion: "reduce", serviceWorkers: "block" });
  await context.addInitScript(([entries, key, request]) => {
    for (const { key: name, value } of entries) localStorage.setItem(name, value);
    if (!sessionStorage.getItem("desk-market:launched")) { sessionStorage.setItem(key, request); sessionStorage.setItem("desk-market:launched", "1"); }
  }, [[...saveEntries(veteranSave()), REPRINT_NOTE_READ], LAUNCH_KEY, JSON.stringify(launch)]);
  const page = await context.newPage();
  await page.goto(`${base}#play`);
  await settle(page);
  await passMatchIntro(page);
  await closePassingNotes(page);
  await page.waitForSelector(".ascend-market-grid .play-card", { timeout: 20_000 });
  return { context, page };
}

/** The gate: pushes one line per problem onto `failures`; returns how many Market cards were measured. */
export async function checkDeskMarket(browser, base, failures) {
  const launch = launchAtOwnAscend();
  let measured = 0;
  for (const [width, height] of DESK_SIZES) for (const theme of ["light", "dark"]) {
    const where = `${width}x${height} ${theme} Acquisition Desk`;
    let opened;
    try {
      opened = await openDesk(browser, base, launch, { width, height, theme });
      const cards = await opened.page.evaluate(measureMarket, [NAMES, WORDS, OFFER]);
      measured += cards.length;
      failures.push(...[...cards.flatMap(cardProblems), ...neighbourProblems(cards)].map((problem) => `${where}: ${problem}`));
    } catch (error) {
      failures.push(`${where}: ${String(error.message ?? error).split("\n")[0]}`);
    } finally {
      await opened?.context.close();
    }
  }
  return measured;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { chromium } = require("playwright");
  const at = process.argv.indexOf("--base");
  const base = at >= 0 ? process.argv[at + 1] : "http://localhost:5173/dojo-deckbuilder/";
  const browser = await chromium.launch();
  const failures = [];
  const measured = await checkDeskMarket(browser, base, failures).finally(() => browser.close());
  if (failures.length) { console.error(failures.join("\n")); process.exit(1); }
  console.log(`desk market: ${measured} Market cards measured at ${DESK_SIZES.length} sizes in both themes, printed words clear of each other, the buyable ones saying so, inspect targets 44px and clear`);
}
