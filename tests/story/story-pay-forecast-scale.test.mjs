// Story's act pay scale reaches every forecast (code desk, Dec 23, on #657): earnRules.storyActs scales a Story bout's
// Merit inside the payroll (applyMatchResult), so a forecast that priced a bout any other way would silently disagree
// once an act's scale moves off 1. Every Story pay forecast reads the receipt the filing files (setupReceipt, or the
// Watch and Quick-file receipt built from it) through the reward door's read-only forecast. With a fixture act at a
// scale of 0.5 (changed in this process only), each forecast here equals what the door then files, and is half pay.
import assert from "node:assert/strict";
import test from "node:test";
import { createCareerStore, economy } from "../../app/career/career.ts";
import { setupReceipt } from "../../app/career/career-match.ts";
import { storyBoutEvent } from "../../app/story/story-chapter.ts";
import { sagaTable } from "../../app/story/story-table.ts";
import { forecastWinPay } from "../../app/result/win-pay.ts";
import { replayWords } from "../../app/replay/replay-merit.ts";

const NOW = new Date("2027-03-02T15:00:00Z");
const ACT = "I";
const SCALE = 0.5;
const acts = economy.packs.earnRules.storyActs.acts;

function memoryStorage() {
  const map = new Map();
  return { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
}
const storeOn = () => { const storage = memoryStorage(); return createCareerStore({ storage: () => storage, now: () => NOW, random: () => 0.42 }); };

/** A chapter's bout as the engine sets it up (engine/story/bouts.mjs setupFor): its chapter, its fight and its act. */
const bout = (overrides = {}) => ({ kind: "fight", protagonistId: "DDB-CHR-CORE-001", opponentId: "DDB-CHR-CORE-002", difficulty: "student", seed: 7, chapterId: "ch-002-1", slot: "fight1", act: ACT, chapterWon: false, ...overrides });
/** The mat launch Story sends (app/story/story-launch.ts launchSagaBout). */
const launchOf = (fight, key) => ({ fighterId: fight.protagonistId, opponentId: fight.opponentId, seed: fight.seed, table: sagaTable(), difficulty: fight.difficulty, event: storyBoutEvent(fight, key) });
/** The receipt the mat files for that launch, won in the paid minimum of rounds; `control` for a bout Auto played. */
function receiptOf(fight, key, control = null) {
  const launch = launchOf(fight, key);
  const setup = { mode: "quick-duel", seed: launch.seed, fighters: [launch.fighterId, launch.opponentId], humanSeats: [0], rulesVersion: "", table: launch.table, difficulty: launch.difficulty, event: launch.event };
  return { ...setupReceipt(setup), played: {}, result: "win", rounds: economy.packs.earnRules.eligibility.minimumCompletedRounds, promotions: 0, opponents: 1, ...(control ? { control } : {}) };
}

/** Runs `body` with the fixture act at `scale`, then puts the act's scale back. */
function atScale(scale, body) {
  const before = acts[ACT].payScale;
  acts[ACT].payScale = scale;
  try { return body(); } finally { acts[ACT].payScale = before; }
}
const forecastThenFile = (store, receipt, source) => [store.forecastResult(receipt, source), store.fileResult(receipt, source)];

test("the receipt Story files carries its act, so the payroll can price it", () => {
  assert.equal(receiptOf(bout(), "k-act").act, ACT);
  assert.equal(receiptOf(bout(), "k-act").event, "saga");
});

test("at an act scale of 0.5, every Story pay forecast equals what the door files, and is half the full pay", () => {
  const full = storeOn().fileResult(receiptOf(bout(), "k-full"));
  assert.ok(full.merit > 0, "a Story win pays Merit");
  atScale(SCALE, () => {
    // Fought on the mat by hand: the reel's and the result's forecast (careerStore.forecastResult) of the mat's receipt.
    const [handForecast, handFiled] = forecastThenFile(storeOn(), receiptOf(bout(), "k-hand"), "hand");
    assert.deepEqual(handForecast, handFiled, "by hand");
    assert.ok(Math.abs(handFiled.merit - full.merit * SCALE) <= 2, `by hand at ${SCALE}: ${handFiled.merit} against ${full.merit}`);
    // Watched or Quick-filed: Auto played every turn (app/story/story-bout-play.ts storyReceipt, filed by payStoryAuto).
    const control = { turns: 8, autoTurns: 8 };
    const [autoForecast, autoFiled] = forecastThenFile(storeOn(), receiptOf(bout(), "k-auto", control), "hand");
    assert.deepEqual(autoForecast, autoFiled, "on Auto");
    assert.ok(autoFiled.merit > 0 && autoFiled.merit < full.merit, `on Auto at ${SCALE}: ${autoFiled.merit}`);
    // The win's pay said before the fight (app/result/win-pay.ts forecastWinPay), from the same launch.
    const store = storeOn();
    const before = forecastWinPay(launchOf(bout(), "k-win"), null, null, store);
    const filed = store.fileResult(receiptOf(bout(), "k-win"));
    assert.equal(before.merit, filed.merit, "the win's pay before the fight");
  });
});

test("at an act scale of 0.5, a replay's forecast still equals its filing, and the card's words match its share", () => {
  atScale(SCALE, () => {
    const store = storeOn();
    const boss = bout({ kind: "boss", slot: "boss" });
    store.fileResult(receiptOf(boss, "k-first"));
    // Each Story bout is dealt its own seed, which names its match: a replay is a new bout, never the one already paid.
    const replay = receiptOf({ ...boss, chapterWon: true, seed: boss.seed + 1 }, "k-replay");
    const share = economy.chapterReplayShare(store.get().state, "saga", boss.chapterId, 1, boss.slot);
    const [forecast, filed] = forecastThenFile(store, replay, "hand");
    assert.deepEqual(forecast, filed, "the replay");
    const line = filed.lines.find((entry) => entry.id === "story-replay");
    assert.ok(share < 1, "a finished chapter's boss replays below full pay");
    assert.equal(line?.share, share, "the share the chapter card words is the share the payroll files");
    assert.equal(replayWords(share), replayWords(line.share));
  });
});
