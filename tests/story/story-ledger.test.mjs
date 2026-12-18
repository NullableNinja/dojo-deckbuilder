// The Arc Ledger (framework §6.2, SM2-158): every act in order with its arcs and chapters, the Gold Stars each has paid
// (from the Saga's grant keys: a chapter carried over from v1 is won without stars), the best winning receipt of each
// chapter (fewer rolls first), the Archive shelf for acts still being written, and the finale.
import test from "node:test";
import assert from "node:assert/strict";
import { demoEnv } from "../helpers/story-fixtures.mjs";
import { emptySaga, recordChapterResult } from "../../engine/story/saga.mjs";
import { arcLedger, betterReceipt, receiptLine } from "../../engine/story/ledger.mjs";
import { parseRoute, serializeRoute } from "../../app/shell/routing.ts";

const ENV = demoEnv();
const PKG = ENV.pkg;
const ACTS = ["I", "II", "III", "IV", "V", "VI"].map((id) => ({ id, title: `Act ${id} title` }));
const receipt = (rolls, level, extra = {}) => ({ caseNumber: `${PKG.id}/parry-1/${rolls}${level}`, chapterId: "parry-1", status: "won", rolls, laps: 2, level, bouts: [{ kind: "fight", won: true, how: "hand" }, { kind: "boss", won: true, how: "watched" }], ...extra });
const win = (saga, chapterId, rolls = 15, level = 5) => recordChapterResult(PKG, saga, { arcId: "arc-parry", chapterId, won: true, receipt: { ...receipt(rolls, level), chapterId } }).saga;

test("the best receipt is the win with the fewest rolls, then the higher level, then fewer bouts lost, then fewer laps", () => {
  const a = receipt(16, 5);
  assert.equal(betterReceipt(null, a), a);
  assert.equal(betterReceipt(a, receipt(15, 3)).rolls, 15);
  assert.equal(betterReceipt(a, receipt(16, 6)).level, 6);
  assert.equal(betterReceipt(a, receipt(16, 5)), a, "a tie keeps the record");
  assert.equal(betterReceipt(a, receipt(16, 5, { bouts: [{ won: false }, { won: true }] })), a);
  assert.equal(betterReceipt(a, receipt(16, 5, { laps: 3 })), a);
  assert.deepEqual(receiptLine(a), { caseNumber: a.caseNumber, rolls: 16, laps: 2, level: 5, boutsWon: 2, bouts: 2, how: { hand: 1, watched: 1 } });
});

test("filing wins keeps the best one, not the latest", () => {
  let saga = win(emptySaga(PKG), "parry-1", 14, 5);
  saga = win(saga, "parry-1", 18, 7);
  assert.equal(saga.arcs["arc-parry"].chapters["parry-1"].bestReceipt.rolls, 14);
  saga = win(saga, "parry-1", 13, 4);
  assert.equal(saga.arcs["arc-parry"].chapters["parry-1"].bestReceipt.rolls, 13);
});

test("the Ledger lists every act in order, each arc's chapters with stars paid and possible, and totals", () => {
  const empty = arcLedger(PKG, emptySaga(PKG), { acts: ACTS, finale: { title: "Finale" } });
  assert.deepEqual(empty.acts.map((act) => act.id), ["I", "II", "III", "IV", "V", "VI"]);
  // Every act holds arcs since the Classic boards' chapters became Saga arcs.
  assert.ok(empty.acts.every((act) => act.written && act.arcs.length >= 2));
  assert.equal(empty.finale.title, "Finale");
  assert.equal(empty.totals.starsPaid, 0);
  assert.ok(empty.totals.starsPossible > 0);
  const saga = win(emptySaga(PKG), "parry-1");
  const ledger = arcLedger(PKG, saga, { acts: ACTS });
  const parry = ledger.acts[0].arcs.find((arc) => arc.id === "arc-parry");
  const first = parry.chapters[0];
  assert.ok(first.won && first.stars.paid === first.stars.possible && first.stars.paid > 0);
  assert.equal(first.best.rolls, 15);
  assert.equal(parry.chapters.length, 1, "a case is one chapter");
  const bento = ledger.acts[0].arcs.find((arc) => arc.id === "arc-bento");
  assert.equal(bento.chapters[0].stars.paid, 0);
  // Winning a case completes its arc, so the arc's bundle is paid with it.
  const arcBundle = PKG.arcs.get("arc-parry").rewards.onComplete.reduce((sum, reward) => sum + reward.amount, 0);
  assert.equal(ledger.totals.starsPaid, first.stars.paid + arcBundle);
  assert.equal(ledger.totals.chaptersWon, 1);
  // A second win pays nothing more.
  assert.equal(arcLedger(PKG, win(saga, "parry-1", 12), { acts: ACTS }).totals.starsPaid, first.stars.paid + arcBundle);
});

test("a chapter carried over from v1 is won without stars, and an unwritten act shows its Archive shelf", () => {
  const saga = emptySaga(PKG);
  saga.arcs["arc-parry"] = { chapters: { "parry-1": { won: true, fromV1: true, bestReceipt: null } }, complete: false, keepsake: null, card: null, flags: [] };
  // An act with no arcs yet (here a seventh) shows the Classic shelf.
  saga.archiveShelf = [{ act: "VII", filed: true, pagesFiled: ["p"], chaptersWon: ["n1", "n2"] }];
  const ledger = arcLedger(PKG, saga, { acts: [...ACTS, { id: "VII", title: "Act VII" }] });
  const first = ledger.acts[0].arcs[0].chapters[0];
  assert.ok(first.won && first.fromV1);
  assert.equal(first.stars.paid, 0);
  assert.equal(first.best, null);
  assert.deepEqual(ledger.acts.find((act) => act.id === "VII").archive.chaptersWon, ["n1", "n2"]);
  assert.equal(ledger.acts.find((act) => act.id === "II").archive, null);
});

test("the Ledger has its own Story Mode address", () => {
  assert.equal(serializeRoute({ page: "campaigns", story: { view: "ledger" } }), "#campaigns/story/ledger");
  assert.deepEqual(parseRoute("#campaigns/story/ledger"), { page: "campaigns", story: { view: "ledger" } });
  const linked = { page: "campaigns", story: { view: "ledger", chapterId: "parry-1" } };
  assert.equal(serializeRoute(linked), "#campaigns/story/ledger/parry-1");
  assert.deepEqual(parseRoute(serializeRoute(linked)), linked);
});
