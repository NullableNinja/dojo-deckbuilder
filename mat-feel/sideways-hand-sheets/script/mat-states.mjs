// Opens the phone mat, held sideways, in one of the study's states: a hand of 5 or 8 cards in Yell (the attack
// window), or that hand with the attack-zone choice sheet open. A seeded Quick Duel position (engine/positions.mjs)
// launched like tests/fixtures/mat-lock-positions.mjs does, so every run (main and the branch) shows the same deal.
import { createRequire } from "node:module";
export const WORKTREE = process.env.SIDEWAYS_WORKTREE ?? "/tmp/claude-0/s/323206770752/scratchpad/wt-sideways-a";
const { serveDist, veteranSave } = await import(`${WORKTREE}/scripts/measure/perf-audit.mjs`);
const { shotContext, settle, passMatchIntro, closePassingNotes } = await import(`${WORKTREE}/scripts/probes/shots.mjs`);
export const { chromium } = createRequire("/opt/node22/lib/node_modules/")("playwright");
export { serveDist };

const JAB = "DDB-STA-CORE-003", SHIN = "DDB-STA-CORE-004", BODY = "DDB-STA-CORE-002", BREATH = "DDB-STA-CORE-005", FOOT = "DDB-STA-CORE-008", WILD = "DDB-STA-CORE-011", COVER = "DDB-STA-CORE-007", HIGH_GUARD = "DDB-STA-CORE-009";
export const HANDS = { 5: [JAB, WILD, BREATH, FOOT, COVER], 8: [JAB, SHIN, WILD, BREATH, FOOT, BODY, COVER, HIGH_GUARD] };

const launchFor = (hand) => ({ mode: "quick-duel", fighterId: "DDB-CHR-CORE-031", opponentId: "DDB-CHR-CORE-014", seed: 21, difficulty: "certified",
  table: { tempo: true, locations: false, balancedMarket: true, houseRules: [] }, position: { seats: [{ hand }, {}] },
  event: { kind: "forge", id: "lock-position", practice: true } });

/** A page on the mat in `state` ("hand-5", "hand-8", "stand-8", "choice-8", "menu-5", "read-5"; the number is the hand). */
export async function openState(browser, origin, { width, height, theme, state, scale = 2 }) {
  const count = Number(state.split("-")[1]);
  const opts = { scale, seed: 20261218, date: "2026-12-14T15:00:00Z", live: false, motion: false, launch: launchFor(HANDS[count]) };
  const context = await shotContext(browser, { size: { width, height, phone: true }, theme, saved: veteranSave(), opts });
  const page = await context.newPage();
  page.on("pageerror", (error) => console.log("page error:", error.message));
  await page.goto(`${origin}#play`);
  await settle(page); await passMatchIntro(page); await closePassingNotes(page);
  await page.locator('.phone-mat .pm-dock [data-tour="dock-to-yell"]').click({ timeout: 20000 });
  await page.waitForTimeout(1200);
  await passMatchIntro(page);
  if (state.startsWith("choice")) {
    // Wild Swing asks for its zone when declared: the attack-zone sheet, the mat's tallest common choice.
    await page.evaluate(() => document.querySelector('.phone-mat .pm-fan .pm-card[aria-label^="Wild Swing"]').click());
    await page.waitForTimeout(600);
    await page.evaluate(() => document.querySelector('.phone-mat .pm-dock [data-tour="dock-use"]').click());
    await page.locator(".qd-choice").waitFor({ timeout: 10000 });
    // Its play effect (+1 Focus or +1 Power) comes first; the zone sheet follows it.
    await page.locator(".qd-choice__options button").first().click();
    await page.waitForTimeout(900);
    await page.locator(".qd-choice__zones").waitFor({ timeout: 10000 });
  }
  if (state.startsWith("read")) {
    await page.evaluate(() => document.querySelector(".phone-mat .pm-fan .pm-card").click());
    await page.waitForTimeout(600);
    await page.evaluate(() => document.querySelector(".phone-mat .pm-dock-read").click());
  }
  if (state.startsWith("stand")) {
    await page.evaluate(() => document.querySelector('.phone-mat .pm-fan .pm-card[aria-label^="Wild Swing"]').click());
    // The stood card is built in a deferred pass and the fan refits after it: wait for both to settle.
    await page.locator(".phone-mat .pm-stand-card").waitFor({ timeout: 10000 });
    await page.waitForTimeout(2000);
  }
  if (state.startsWith("menu")) await page.locator(".phone-mat .pm-menu-button").click();
  await page.waitForTimeout(900);
  await page.evaluate(() => document.fonts.ready);
  return { context, page };
}

/** Runs in the page: what the study measures (hand card sizes, Hand list's place, the sheet's fold). */
export function measure() {
  const box = (node) => { if (!node) return null; const r = node.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; };
  const hand = document.querySelector(".phone-mat .pm-hand");
  const sheet = document.querySelector(".qd-choice__sheet");
  const buttons = sheet ? [...sheet.querySelectorAll("button")].map((b) => ({ label: b.textContent.trim().replace(/\s+/g, " ").slice(0, 24), ...box(b) })) : [];
  return {
    cardWidth: hand ? getComputedStyle(hand).getPropertyValue("--pm-card-w").trim() : null,
    // Each card's box and the area a finger can land on it (counted every 2px, as scripts/check/idle-hand.mjs does).
    cards: [...document.querySelectorAll(".phone-mat .pm-fan .pm-card")].map((card) => {
      const r = card.getBoundingClientRect(); let hits = 0;
      for (let x = Math.max(0, r.left) + 1; x < Math.min(innerWidth, r.right); x += 2) for (let y = Math.max(0, r.top) + 1; y < Math.min(innerHeight, r.bottom); y += 2) if (card.contains(document.elementFromPoint(x, y))) hits += 1;
      return { ...box(card), tap: hits * 4 };
    }),
    handList: box([...document.querySelectorAll(".phone-mat .pm-hand button")].find((b) => /hand list/i.test(b.textContent))),
    sheet: sheet ? { ...box(sheet), scrollHeight: sheet.scrollHeight, clientHeight: sheet.clientHeight, belowFold: buttons.filter((b) => b.y + b.h > innerHeight || b.y + b.h > box(sheet).y + sheet.clientHeight).map((b) => b.label) } : null,
    sheetButtons: buttons,
    // The mat menu's two ways out, the card detail's foot (Previous, Next, Close), and each fighter name's lines.
    menu: Object.fromEntries([["back", ".pm-menu[open] footer .primary"], ["leave", ".pm-menu[open] .pm-leave"]].map(([key, sel]) => [key, box(document.querySelector(sel))])),
    detail: Object.fromEntries([["previous", ".card-inspector-nav > button:first-child"], ["next", ".card-inspector-nav > button:last-child"], ["close", ".card-inspector-close"]].map(([key, sel]) => [key, box(document.querySelector(sel))])),
    names: [...document.querySelectorAll(".phone-mat .pm-hud-name > b")].map((name) => ({ text: name.textContent, lines: Math.round(name.getBoundingClientRect().height / parseFloat(getComputedStyle(name).lineHeight)), cut: name.scrollHeight > name.clientHeight + 1 || name.scrollWidth > name.clientWidth + 1 })),
  };
}
