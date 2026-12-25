// Story's act pay scale reaches every forecast (code desk, Dec 23, on #657): earnRules.storyActs scales a Story bout's
// Merit inside the payroll (applyMatchResult), so a forecast that priced a bout any other way would silently disagree
// once an act's scale moves off 1. Every Story pay forecast reads the receipt the filing files (setupReceipt, or the
// Watch and Quick-file receipt built from it) through the reward door's read-only forecast, and the chapter card words
// the economy's storyBoutShare (replay share times act scale), as the bout card does. With a fixture act at a scale of
// 0.5 (changed in this process only), each forecast here equals what the door then files, and is half pay.
import assert from "node:assert/strict";
import test from "node:test";
import "../helpers/tsx-hooks.mjs";

// The chapter card reads the device's own career (careerStore): it is kept in memory here.
const { setSaveBackend } = await import("../../app/platform/save-store.ts");
const memory = () => { const data = new Map(); return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key), key: (index) => [...data.keys()][index] ?? null, get length() { return data.size; } }; };
setSaveBackend("local", memory);
const { careerStore, createCareerStore, economy } = await import("../../app/career/career.ts");
const { setupReceipt } = await import("../../app/career/career-match.ts");
const { storyBoutEvent } = await import("../../app/story/story-chapter.ts");
const { sagaTable } = await import("../../app/story/story-table.ts");
const { forecastWinPay } = await import("../../app/result/win-pay.ts");
const { chapterReplayLine, replayWords } = await import("../../app/replay/replay-merit.ts");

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

test("at an act scale of 0.5, a replay's forecast equals its filing, and the chapter card words the share it pays", () => {
  const boss = bout({ kind: "boss", slot: "boss" });
  const won = careerStore.fileResult(receiptOf(boss, "k-first"));
  assert.ok(won.merit > 0, "the chapter's first finish pays");
  atScale(SCALE, () => {
    const forecast = economy.storyBoutShare(careerStore.get().state, "saga", boss.chapterId, 1, undefined, ACT);
    assert.ok(forecast.replay < 1 && forecast.act === SCALE, `a replay in a scaled act: ${JSON.stringify(forecast)}`);
    // The chapter card (app/story/story-home.tsx) for the won chapter, in its act: the replay share times the act's scale.
    assert.equal(chapterReplayLine("saga", boss.chapterId, ACT), replayWords(forecast.share));
    assert.notEqual(chapterReplayLine("saga", boss.chapterId, ACT), replayWords(forecast.replay), "the card no longer words the replay share alone");
    // Each Story bout is dealt its own seed, which names its match: a replay is a new bout, never the one already paid.
    const replay = receiptOf({ ...boss, chapterWon: true, seed: boss.seed + 1 }, "k-replay");
    const [ahead, filed] = forecastThenFile(careerStore, replay, "hand");
    assert.deepEqual(ahead, filed, "the replay");
    const line = filed.lines.find((entry) => entry.id === "story-replay");
    assert.equal(line?.share, forecast.replay, "the replay share the card multiplies is the one the payroll files");
  });
});
