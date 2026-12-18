// Hidden is never watched (lead review of PR #106, M2): an Auto decision made while the page is hidden counts as unwatched,
// on the mat and in the floating pop-up alike, however briefly the page was hidden. Flicking the page back before the
// 3 s away grace (decision 249) no longer keeps the watched credit for what Auto played meanwhile.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { EngineSession } from "../../app/mat/engine-session.ts";

const cards = JSON.parse(readFileSync(new URL("../../app/data/cards.json", import.meta.url), "utf8")).cards;
const fighters = cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId);
const page = { visibilityState: "visible", addEventListener() {}, removeEventListener() {} };

function onAuto(seed) {
  EngineSession.cardPoolSource = () => null;
  EngineSession.careerSource = () => true;
  const session = new EngineSession({ mode: "quick-duel", seed, fighters: [fighters[2], fighters[6]], humanSeats: [0], rulesVersion: "test", difficulty: "certified", career: true });
  session.setController(0, { kind: "auto", style: "offensive" });
  return session;
}

test("the app's session reads the page: Auto decisions made while it is hidden are unwatched", () => {
  globalThis.document = page;
  try {
    const session = onAuto(41);
    let hiddenAuto = 0;
    // Flick: a few decisions on screen, a few hidden (each window far under the 3 s grace), and so on to the end.
    for (let step = 0; step < 5000 && !session.over; step += 1) {
      page.visibilityState = Math.floor(step / 3) % 2 ? "hidden" : "visible";
      const before = session.marks.length;
      session.stepBots({ pace: "decision" });
      for (const mark of session.marks.slice(before)) if (mark.auto && mark.seat === 0 && page.visibilityState === "hidden") hiddenAuto += 1;
    }
    assert.ok(session.over);
    const marks = session.marks.filter((mark) => mark.auto && mark.seat === 0);
    assert.ok(hiddenAuto > 0 && hiddenAuto < marks.length, "some Auto decisions on screen, some hidden");
    assert.equal(marks.filter((mark) => mark.unwatched).length, hiddenAuto, "exactly the hidden ones are unwatched");
    assert.ok(session.turnSplit().unwatchedTurns > 0, "the receipt charges them as unwatched");
    // The save keeps the verdict: a reload replays the same marks.
    const again = EngineSession.restore(session.save());
    assert.deepEqual(again.marks.map((mark) => Boolean(mark.unwatched)), session.marks.map((mark) => Boolean(mark.unwatched)));
  } finally { page.visibilityState = "visible"; delete globalThis.document; }
});

test("on screen the whole bout, nothing is unwatched; headless (no page) is watching", () => {
  globalThis.document = page;
  try {
    const session = onAuto(43);
    for (let step = 0; step < 5000 && !session.over; step += 1) session.stepBots({ pace: "decision" });
    assert.equal(session.turnSplit().unwatchedTurns, undefined);
  } finally { delete globalThis.document; }
  const headless = onAuto(43);
  for (let step = 0; step < 5000 && !headless.over; step += 1) headless.stepBots({ pace: "decision" });
  assert.equal(headless.turnSplit().unwatchedTurns, undefined);
});

test("the floating pop-up plays the same session, so the same rule holds there", async () => {
  const live = readFileSync(new URL("../../app/mat/live-bout.ts", import.meta.url), "utf8");
  assert.match(live, /adopt\(session: EngineSession/, "the pop-up plays the mat's own EngineSession, which reads the page");
  const engine = readFileSync(new URL("../../engine/bout/session.mjs", import.meta.url), "utf8");
  assert.match(engine, /this\.unwatched \|\| !this\.watching\(\)/);
});
