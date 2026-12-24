// The Story Auto floor runs in two shards on CI (decision B44): each plays every second live chapter, and one job judges
// their runs together. The verdict must be the one a whole run gives, byte for byte: the same failures, confirmation,
// near-floor notices and calibration fit. Checked here on made-up bouts for every real job, so it costs no engine time.
import assert from "node:assert/strict";
import test from "node:test";
import { judgeFloor, parseShard, shardChapters } from "../../scripts/story/check-auto-floor.mjs";
import { floorJobs } from "../../scripts/story/auto-floor.mjs";
import { liveArcs, measuredStoryEnv } from "../../scripts/story/auto-floor-env.mjs";

const KINDS = ["fight", "carbon", "elite", "boss"];
const jobs = floorJobs(measuredStoryEnv(), liveArcs());

/** A repeatable number in [0, 1) from the given parts. */
function unit(...parts) {
  let hash = 2166136261;
  for (const char of parts.join(":")) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  return hash / 2 ** 32;
}

/** A made-up run for a job: four bouts, one of each kind, some of them weak, measured on `seeds` odds seeds. */
const run = ({ chapterId, seed }, seeds = 8) => ({ chapterId, seed, won: true, bouts: KINDS.map((kind, at) => {
  const perSeed = Array.from({ length: seeds }, (_, s) => (unit(chapterId, seed, kind, s) < 0.55 + 0.4 * unit(chapterId, kind) ? 1 : 0));
  return { chapterId, runSeed: seed, kind, protagonistId: `hero-${at % 2}`, opponentId: `${kind}-${unit(chapterId, kind) < 0.5 ? "a" : "b"}`, level: 1 + (seed % 5), margin: Math.round(40 * unit(chapterId, seed, kind)) - 10, win: perSeed.reduce((a, b) => a + b, 0) / seeds, perSeed };
}) });

/** What a shard holds: its chapters' runs in its own order, and confirmation replays for some of its chapters. */
function part(shard) {
  const mine = shardChapters(jobs, shard);
  const own = jobs.filter((job) => mine.has(job.chapterId));
  const replayed = own.filter((job) => unit(job.chapterId) < 0.3);
  return { shard, chapters: [...mine], runs: own.map((job) => run(job)), confirmRuns: replayed.map((job) => run(job, 40)), workers: 3, minutes: 1, confirmMinutes: 0.1 };
}

const withoutTimes = ({ minutes: _minutes, confirmation: { minutes: _confirm, ...confirmation }, ...verdict }) => ({ ...verdict, confirmation });

test("two shards cover every live chapter once, each getting every second chapter", () => {
  const [one, two] = [parseShard("1/2"), parseShard("2/2")].map((shard) => shardChapters(jobs, shard));
  const chapters = new Set(jobs.map((job) => job.chapterId));
  assert.equal(one.size + two.size, chapters.size);
  for (const chapter of chapters) assert.ok(one.has(chapter) !== two.has(chapter), `${chapter} is in exactly one shard`);
  assert.throws(() => parseShard("3/2"), /a shard is written like 1\/2/);
});

test("the verdict over two shards is the whole run's, whatever order the shards come in", async () => {
  const whole = withoutTimes(await judgeFloor([part({ index: 1, count: 1 })]));
  assert.ok(whole.failures.length > 0 && whole.confirmation.passed.length + whole.confirmation.failures.length > 0, "the made-up bouts exercise failures and the confirmation");
  for (const order of [["1/2", "2/2"], ["2/2", "1/2"]]) {
    assert.deepEqual(withoutTimes(await judgeFloor(order.map((text) => part(parseShard(text))))), whole, `shards ${order.join(" then ")}`);
  }
});

test("a verdict refuses shards that miss a chapter or hold one twice", async () => {
  await assert.rejects(judgeFloor([part(parseShard("1/2"))]), /the shards hold \d+ runs/);
  await assert.rejects(judgeFloor([part(parseShard("1/2")), part(parseShard("1/2")), part(parseShard("2/2"))]), /the shards hold \d+ runs/);
});
