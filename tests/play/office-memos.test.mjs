// Office Memos on Play (app/play/office-memos/memo-store.ts): saved memos round-trip and are sanitised; applying a memo
// to Quick Duel sets Play's own switches and house rules; a friendly under a memo deals the same table as the options set
// by hand; a memo riding an invite link is cleaned before a table sees it. House memos never pay: nothing here files
// Merit.
import "../equivalence/base-roster-pin.mjs"; // first: pins the roster before any app module copies it
import assert from "node:assert/strict";
import test from "node:test";
import memosJson from "../../content/memos.json" with { type: "json" };
import { memoryStorage } from "../equivalence/harness.mjs";
import { applyMemoToQuickDuel, cleanMemo, fileMemoBook, memoBookRecord, QUICK_DUEL_ROUTE, newMemoId, settingsWithMemo, withMemoRemoved, withMemoSaved, MEMO_BOOK_LIMIT } from "../../app/play/office-memos/memo-store.ts";
import { DEFAULT_SETTINGS } from "../../app/play/play-setup-settings.ts";
import { saveKey } from "../../app/platform/save-manifest.ts";
import { parseRoute, serializeRoute } from "../../app/shell/routing.ts";
import { decodeInvite, encodeInvite, FRIEND_TABLE, friendSetup } from "../../app/play/friend-duel.ts";
import { EngineSession } from "../../app/mat/engine-session.ts";

EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => false;

const preset = (id) => memosJson.presets.find((entry) => entry.id === id);
const FIGHTERS = ["DDB-CHR-CORE-001", "DDB-CHR-CORE-006"];

test("every preset is a memo Play can seat, unchanged by cleaning", () => {
  for (const memo of memosJson.presets) assert.deepEqual(cleanMemo(memo).table, memo.table, memo.id);
});

test("the memo book saves, replaces, caps and removes; a hand-edited record is cleaned", () => {
  const store = memoryStorage();
  let book = memoBookRecord.read(store);
  assert.deepEqual(book, { memos: [], friendMemo: null });
  const mine = { id: newMemoId(book, 1), title: "Quiet Quarter", line: "", table: { tempo: false, houseRules: ["quota"] }, goal: "no-market-buys" };
  book = withMemoSaved(book, mine);
  memoBookRecord.write(book, store);
  assert.deepEqual(memoBookRecord.read(store).memos, [mine]);
  for (let n = 0; n < MEMO_BOOK_LIMIT + 3; n += 1) book = withMemoSaved(book, { ...mine, id: `m${n}`, title: `Memo ${n}` });
  assert.equal(book.memos.length, MEMO_BOOK_LIMIT);
  assert.equal(withMemoRemoved(book, "m14").memos.some((memo) => memo.id === "m14"), false);
  store.setItem(memoBookRecord.key, JSON.stringify({ memos: [{ title: "Hack", table: { cardPool: ["x"], houseRules: ["care-package", "fast-belts"] } }, { title: "" }], friendMemo: "nope" }));
  assert.deepEqual(memoBookRecord.read(store), { memos: [{ id: "house-memo", title: "Hack", line: "", table: { houseRules: ["fast-belts"] } }], friendMemo: null });
});

test("a memo on Quick Duel sets Play's own switches and house rules, and keeps every other setting", () => {
  const settings = { ...DEFAULT_SETTINGS, difficulty: "master", motion: "reduced", houseRuleIds: ["fast-belts"], tempo: false };
  const next = settingsWithMemo(settings, preset("market-shake-up"));
  assert.deepEqual(next, { ...settings, tempo: true, locations: true, balancedMarket: true, houseRuleIds: ["market-scramble"] });
  const key = saveKey("ddb-field-settings");
  const store = memoryStorage({ [key]: JSON.stringify({ difficulty: "student", guided: false, houseRuleIds: ["fast-belts"] }) });
  assert.equal(applyMemoToQuickDuel(preset("quiet-floor"), store), true);
  assert.deepEqual(JSON.parse(store.getItem(key)), { difficulty: "student", guided: false, tempo: false, locations: false, balancedMarket: true, houseRuleIds: [] });
});

test("a friendly under a memo deals exactly the table the same options make by hand", () => {
  const base = { seed: 77, fighters: FIGHTERS, rulesVersion: "test", id: "memo-duel", kind: "hotseat", edition: "second-printing" };
  for (const memo of memosJson.presets) {
    const byMemo = friendSetup({ ...base, memo });
    const byHand = friendSetup(base);
    byHand.table = { ...byHand.table, ...memo.table };
    assert.deepEqual(byMemo, byHand, memo.id);
    const session = new EngineSession(byMemo);
    assert.deepEqual(session.game.tableOptions, new EngineSession(byHand).game.tableOptions, `${memo.id}: the dealt table`);
  }
  assert.deepEqual(friendSetup({ ...base, memo: null }).table.houseRules, FRIEND_TABLE.houseRules);
});

test("a memo on an invite link is cleaned when it is opened", async () => {
  const invite = { id: "i1", seed: 5, host: FIGHTERS[0], hostName: "Host", hostOrders: "auto", rulesVersion: "test", edition: "second-printing", memo: { id: "x", title: "Totally Fair", line: "", table: { houseRules: ["care-package", "quota"], cardPool: ["only-mine"] }, goal: "made-up" } };
  const opened = await decodeInvite(await encodeInvite(invite));
  assert.deepEqual(opened.memo, { id: "x", title: "Totally Fair", line: "", table: { houseRules: ["quota"] } });
  const plain = await decodeInvite(await encodeInvite({ ...invite, memo: undefined }));
  assert.equal("memo" in plain, false);
});

test("a memo book that storage refuses is reported as not stored, and nothing is kept", () => {
  const full = { ...memoryStorage(), setItem: () => { throw new Error("QuotaExceededError"); } };
  const book = withMemoSaved({ memos: [], friendMemo: null }, { id: "m1", title: "Kept?", line: "", table: {} });
  assert.equal(fileMemoBook(book, full).stored, false);
  assert.equal(fileMemoBook(book, null).stored, false);
  const store = memoryStorage();
  assert.equal(fileMemoBook(book, store).stored, true);
  assert.deepEqual(memoBookRecord.read(store).memos.map((memo) => memo.id), ["m1"]);
});

test("\"Use for a Quick Duel\" opens Quick Duel itself, not the format Play remembered", () => {
  assert.deepEqual(QUICK_DUEL_ROUTE, { page: "playtest", format: "quick-duel" });
  assert.equal(serializeRoute(QUICK_DUEL_ROUTE), "#play/quick-duel");
  assert.deepEqual(parseRoute("#play/quick-duel"), QUICK_DUEL_ROUTE);
});
