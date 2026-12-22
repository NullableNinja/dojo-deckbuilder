// The Ladder's reels show their payoff beat before the bout files (it files when the reel closes, so Take over stays
// open), from the filing's forecast (docs/decisions/gold-stars/reel-payoff.md GS-36). Over seeded bouts from a career two
// Merit short of a Gold Star level, the forecast payoff is exactly the payoff of what then files, level run and Gold Star
// count included: on the stop's reel watched and skipped, and on the Auto-continue chain paid, unpaid, watched and not.
import "../equivalence/base-roster-pin.mjs"; // first: pins the roster before any app module copies it
import test from "node:test";
import assert from "node:assert/strict";
import "../helpers/tsx-hooks.mjs";

const { setSaveBackend } = await import("../../app/platform/save-store.ts");
const memory = () => { const data = new Map(); return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key), key: (index) => [...data.keys()][index] ?? null, get length() { return data.size; } }; };
const local = memory();
setSaveBackend("local", () => local);

const { economy, crc32, normalizeState, CAREER_KEY, GOLD_STAR_REWARD, careerStore } = await import("../../app/career/career.ts");
const { readPersonnel, recordPersonnel, sealStepOf } = await import("../../app/career/personnel.ts");
const { filedPayoff } = await import("../../app/career/reel-payoff.ts");
const { autoBattle } = await import("../../app/ladder/ladder-bout.ts");
const { newRun } = await import("../../app/ladder/ladder-run.ts");
const { withEdition } = await import("../../app/play/editions.ts");
const { reelPlannedSeconds } = await import("../../app/mat/reel-timing.ts");
const { settleAutoBout, stopReelForecast } = await import("../../app/ladder/ladder-auto-battle.ts");
const { chainReelPayoff } = await import("../../app/mat/use-auto-continue.ts");
const { fileChainBout } = await import("../../app/mat/auto-continue.ts");

const NAME = "the fighter";
/** A fighter new to the Personnel Files for each seed, so every bout that files a record moves its Bronze Seal. */
const fighterFor = (seed) => `DDB-CHR-CORE-${String(1 + (seed % 30)).padStart(3, "0")}`;
const AT = "2026-12-01T08:00:00Z";
const TABLE = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "second-printing");
const top = economy.levels.at(-1).level;
const starLevel = economy.levels.filter((entry) => entry.level < top && entry.rewards.some((reward) => reward.kind === GOLD_STAR_REWARD)).at(-1);

/** Back to a career two Merit short of the Gold Star level (as scripts/probes/near-star-save.mjs), before each bout. */
function nearStar() {
  let state = economy.newCareer({ profileId: "near-star", createdAt: "2026-12-01T00:00:00.000Z", rngSeed: 7 });
  state = normalizeState({ ...state, merit: starLevel.meritTotal - 2, claimedLevels: economy.levels.filter((entry) => entry.level < starLevel.level).map((entry) => entry.level), levelFloor: starLevel.level - 1, curveRevision: economy.curveRevision });
  local.setItem(CAREER_KEY, JSON.stringify({ checksum: crc32(JSON.stringify(state)), data: state }));
  careerStore.reload();
  assert.equal(careerStore.get().status, "career");
}

const watchedTo = (bout) => { const planned = reelPlannedSeconds(bout.reel.beats, bout.reel.maxHp); return { watched: true, speed: 2, seconds: planned / 2, planned, beats: bout.reel.beats.length }; };
const SKIPPED = { watched: false, speed: 1 };
const seen = { moved: 0, stars: 0, levelUps: 0, seals: 0 };
const tally = (payoff) => { if (!payoff) return; seen.moved += 1; seen.stars += payoff.stars; seen.levelUps += payoff.level && payoff.level.to.level > payoff.level.from.level ? 1 : 0; seen.seals += payoff.seal ? 1 : 0; };

test("the stop's reel: its forecast payoff is the payoff of what files when it closes, watched or skipped", () => {
  for (let seed = 1; seed <= 12; seed += 1) {
    const run = newRun(fighterFor(seed), seed, AT);
    const bout = autoBattle(run, { table: TABLE, style: "balanced", names: String });
    const watch = seed % 3 === 0 ? SKIPPED : watchedTo(bout);
    nearStar();
    const forecast = stopReelForecast(bout, false, watch, NAME);
    const before = readPersonnel();
    const settled = settleAutoBout(run, bout, watch, () => {});
    assert.ok(settled, `seed ${seed}: the bout filed`);
    const filed = filedPayoff(NAME, settled.report.payroll, sealStepOf(before, readPersonnel()));
    assert.deepEqual(forecast.payoff, filed, `seed ${seed}: forecast and filing agree`);
    assert.equal(forecast.merit, settled.report.payroll?.eligible && settled.report.payroll.merit > 0 ? settled.report.payroll.merit : null, `seed ${seed}: and so does the Merit stamp`);
    tally(filed);
  }
});

test("the Auto-continue chain: its forecast payoff is the payoff of what files, paid or unpaid, watched or not", () => {
  const ways = [{ unpaid: false, watch: "watched" }, { unpaid: false, watch: "skipped" }, { unpaid: true, watch: "skipped" }, { unpaid: true, watch: "watched" }];
  for (let seed = 101; seed <= 112; seed += 1) {
    const way = ways[seed % ways.length];
    const run = newRun(fighterFor(seed + 15), seed, AT);
    const bout = autoBattle(run, { table: TABLE, style: "balanced", names: String });
    const watch = way.watch === "watched" ? watchedTo(bout) : SKIPPED;
    nearStar();
    const forecast = chainReelPayoff({ played: bout, unpaid: way.unpaid }, watch, NAME);
    let payroll = null;
    let step = null;
    // As fileStep files it (app/mat/use-auto-continue.ts): a bout watched to its end is paid, whatever the room says.
    fileChainBout(bout, way.unpaid && !watch.watched, {
      fileResult: (receipt, source, options) => (payroll = careerStore.fileResult(receipt, source, options)),
      recordPersonnel: (entry) => { step = recordPersonnel(entry); },
    }, AT, watch);
    assert.deepEqual(forecast, filedPayoff(NAME, payroll, step), `seed ${seed} (${JSON.stringify(way)}): forecast and filing agree`);
    if (way.unpaid && !watch.watched) assert.equal(step, null, `seed ${seed}: an unpaid bout goes in no Personnel File`);
    else assert.ok(forecast?.seal, `seed ${seed}: a filed bout moves its new fighter's Bronze Seal, and the forecast says so`);
    tally(forecast);
  }
});

test("the seeded bouts cover the payoff's every line: a Gold Star, a level-up and a seal tick", () => {
  assert.ok(seen.moved > 0 && seen.stars > 0 && seen.levelUps > 0 && seen.seals > 0, JSON.stringify(seen));
});
