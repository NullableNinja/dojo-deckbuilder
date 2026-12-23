// Story Auto-continue's Brief view files an honest receipt (lead, Dec 22): nobody watches a Brief bout, so it is filed
// as every turn skipped, like Quick-file. Story's one Auto pay rule then pays it Quick-file's Merit and Quick-file's
// unwatched level credit (about 21 on a routine bout), never the full credit of a reel someone watched.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "../helpers/tsx-hooks.mjs";

const { setSaveBackend } = await import("../../app/platform/save-store.ts");
const memory = () => { const data = new Map(); return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key), key: (index) => [...data.keys()][index] ?? null, get length() { return data.size; } }; };
const local = memory();
setSaveBackend("local", () => local);

const { briefBout } = await import("../../app/story/story-watch.tsx");
const { playToEnd, quickFileSagaBout, reelWatchRecord, sagaBoutSession, storyReceipt } = await import("../../app/story/story-bout-play.ts");
const { sagaTable } = await import("../../app/story/story-launch.ts");
const { economy } = await import("../../app/career/career.ts");

const DAY = "2027-03-02";
const fresh = () => economy.newCareer({ profileId: "story-brief", createdAt: "2027-03-01T09:00:00Z", rngSeed: 7 });
const pay = (receipt) => economy.applyMatchResult(fresh(), { ...receipt, day: DAY, at: `${DAY}T10:00:00Z` }).payroll;
const fight = (seed) => ({ kind: "fight", protagonistId: "DDB-CHR-CORE-001", opponentId: "DDB-CHR-CORE-006", difficulty: "student", seed, seats: [{ hp: 25, maxHp: 25 }, { hp: 14, maxHp: 14 }] });

test("a Brief bout is filed unwatched and pays exactly what Quick-file pays, its level credit unwatched", () => {
  for (const seed of [9, 10, 11]) {
    const brief = briefBout(fight(seed), `ch-brief:${seed}`, "The Mailroom");
    const quick = quickFileSagaBout(fight(seed), sagaTable());
    assert.equal(brief.receipt.control.unwatchedTurns, brief.receipt.control.turns, `seed ${seed}: every turn unwatched`);
    assert.deepEqual(brief.receipt.control, quick.receipt.control, `seed ${seed}: the same split as Quick-file`);
    const briefPay = pay(brief.receipt), quickPay = pay(quick.receipt);
    assert.deepEqual({ merit: briefPay.merit, counted: briefPay.counted, tickets: briefPay.tickets, stubs: briefPay.stubs },
      { merit: quickPay.merit, counted: quickPay.counted, tickets: quickPay.tickets, stubs: quickPay.stubs }, `seed ${seed}: Quick-file's pay`);
    assert.equal(briefPay.counted, 21, `seed ${seed}: Quick-file's unwatched level credit on a routine bout`);
    assert.ok(briefPay.merit > briefPay.counted, "the Merit is paid in full; only the level credit counts the watching");
  }
});

test("Watch keeps its own record: the reel files how it was watched, never a skipped note of Brief's", () => {
  const { session, game } = sagaBoutSession(fight(9), sagaTable(), { kind: "saga", id: "watch-record" });
  playToEnd(session, game);
  // Watched to the end at 1x: every Auto turn watched, nothing skipped, nothing fast.
  const whole = storyReceipt(session, reelWatchRecord([[1, 30]], 0, 28)).control;
  assert.equal(whole.autoTurns, whole.turns);
  assert.equal(whole.unwatchedTurns, undefined, "a watched reel is never filed as skipped");
  assert.equal(whole.watchedSpeeds, undefined);
  // Sped up for half of it: the fast half is filed at its speed, still watched.
  const sped = storyReceipt(session, reelWatchRecord([[1, 15], [2, 15]], 0, 21)).control;
  assert.ok(sped.watchedSpeeds?.[2] > 0 && sped.unwatchedTurns === undefined);
  // The reel files its own record, built by reelWatchRecord (Brief files every turn skipped: the test above).
  assert.match(readFileSync(new URL("../../app/story/story-watch.tsx", import.meta.url), "utf8"), /watched\.receipt\(reelWatchRecord\(/);
});
