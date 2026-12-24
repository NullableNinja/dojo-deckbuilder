// How long an auto-battle reel plays at 1x, per mode (the Ladder's first stop, Story fights), as the reel itself times it:
// the 700 ms face-off, each beat's hold (app/mat/reel-timing.ts) and the K.O. hold when the bout ends by knockout. "Before"
// is the same bouts told the old way, every status and promotion its own beat at the old flat lengths. Seeded and pure;
// the Ladder's watched level credit is calibrated over a seeded sample of these reels (scripts/measure/ladder-reels.mjs,
// earnRules.clearance.watchedReelShare).
//
//   node scripts/measure/reel-seconds.mjs
import { autoBattle } from "../../app/ladder/ladder-bout.ts";
import { newRun } from "../../app/ladder/ladder-run.ts";
import { withEdition } from "../../app/play/editions.ts";
import { sagaBoutSession, playOnTape } from "../../app/story/story-bout-play.ts";
import { reelBeats } from "../../app/mat/bout-reel.ts";
import { reelBeatMs } from "../../app/mat/reel-timing.ts";
import { KO_HOLD_MS } from "../../app/mat/impact.ts";
import { REEL_SAMPLE_DAY } from "./ladder-reels.mjs";

const OLD = { attack: 1050, promotion: 900, status: 950, finish: 0, break: 450 };
const TABLE = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "second-printing");
const FIGHTERS = ["DDB-CHR-CORE-001", "DDB-CHR-CORE-004", "DDB-CHR-CORE-006", "DDB-CHR-CORE-011", "DDB-CHR-CORE-020", "DDB-CHR-CORE-030"];

function seconds(beats, maxHp) {
  const ko = beats.at(-1)?.kind === "finish" && /knockout/.test(beats.at(-1).reason);
  const after = 700 + beats.reduce((sum, beat, index) => sum + reelBeatMs(beat, beats[index + 1], maxHp), 0) + (ko ? KO_HOLD_MS : 0);
  const all = beats.flatMap((beat) => [...(beat.folded ?? []), beat]);
  const before = 700 + all.reduce((sum, beat) => sum + OLD[beat.kind], 0);
  return { after: after / 1000, before: before / 1000, beats: beats.length, beatsBefore: all.length };
}
const mean = (list, key) => list.reduce((sum, item) => sum + item[key], 0) / list.length;
const report = (name, rows) => console.log(`${name}: n ${rows.length}; before ${mean(rows, "before").toFixed(1)} s (${mean(rows, "beatsBefore").toFixed(0)} beats, ${((mean(rows, "before") - 0.7) / mean(rows, "beatsBefore")).toFixed(2)} s a beat); after ${mean(rows, "after").toFixed(1)} s (${mean(rows, "beats").toFixed(0)} beats, ${((mean(rows, "after") - 0.7) / mean(rows, "beats")).toFixed(2)} s a beat); after/before ${(mean(rows, "after") / mean(rows, "before")).toFixed(2)}`);

const ladder = [];
for (const fighter of FIGHTERS) for (let seed = 1; seed <= 6; seed += 1) {
  const bout = autoBattle(newRun(fighter, seed, `${REEL_SAMPLE_DAY}T12:00:00.000Z`), { table: TABLE, names: String });
  ladder.push(seconds(bout.reel.beats, bout.reel.maxHp));
}
report("Ladder, first stop (6 fighters x 6 seeds)", ladder);

const story = [];
for (const fighter of FIGHTERS) for (const [opponent, hp] of [["DDB-CHR-CORE-006", 14], ["DDB-CHR-CORE-011", 20], ["DDB-CHR-CORE-020", 34]]) for (let seed = 1; seed <= 4; seed += 1) {
  if (fighter === opponent) continue;
  const { session, game } = sagaBoutSession({ protagonistId: fighter, opponentId: opponent, difficulty: "student", seed, seats: [{ hp: 25, maxHp: 25 }, { hp, maxHp: hp }], kind: "fight", chapterId: "parry-1" }, TABLE, { kind: "saga", id: `m${seed}` });
  const snapshots = [];
  const hpNow = () => [game.players[0].hp, game.players[1].hp];
  const start = hpNow();
  playOnTape(session, game, () => snapshots.push({ events: game.events.length, hp: hpNow() }));
  story.push(seconds(reelBeats({ events: game.events, snapshots, start, winner: game.winner, reason: game.reason }), [game.players[0].maxHp, game.players[1].maxHp]));
}
report("Story fights (25 HP v 14/20/34, 6 protagonists x 3 opponents x 4 seeds)", story);
