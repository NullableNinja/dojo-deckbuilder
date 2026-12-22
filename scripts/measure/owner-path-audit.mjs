// The owner-path pay audit (lead, Dec 22): one 30-minute session played four ways on today's rules, seeded, through the
// real Story engine and the real payroll: (a) Story on Auto, watched at 1x; (b) Story on Auto at 2x; (c) Story by hand;
// (d) the Ladder's auto-continue, watched at 1x. Each reports Merit, level progress (Merit counted toward the level),
// Booster Tickets and Gold Stars. Story plays the live chapters in order from a Level 10 career; each chapter run is the
// engine's autopilot (engine/story/sim.mjs autoAction), and each bout files the receipt the game files for it.
// Time model (minutes): a bout by hand takes progression-measure's matchMinutes; on Auto it takes its reel's seconds
// at the speed watched (seeded Story reels, timed as the reel times itself: app/mat/reel-timing.ts); every bout also
// takes progression-measure's storyBoardMinutes of board play. The Ladder row is auto-pacing-measure's chain way.
//
//   node scripts/measure/owner-path-audit.mjs
import { pathToFileURL } from "node:url";
import { boutSetup, createChapterRun, step } from "../../engine/story/chapter-run.mjs";
import { autoAction } from "../../engine/story/sim.mjs";
import { boutChapter } from "../../app/story/story-chapter.ts";
import { sagaBoutSession, playOnTape } from "../../app/story/story-bout-play.ts";
import { reelBeats } from "../../app/mat/bout-reel.ts";
import { reelPlannedSeconds } from "../../app/mat/reel-timing.ts";
import { withEdition } from "../../app/play/editions.ts";
import { SESSION } from "./progression-measure.mjs";
import { careerAt, sessionYield } from "./auto-pacing-measure.mjs";
import { measuredArcs, storyEnv } from "./story-credit-measure.mjs";

export const SESSION_MINUTES = 30;
const TURNS = 12;
const DAY = "2027-03-02";
const TABLE = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "second-printing");
const FIGHTERS = ["DDB-CHR-CORE-001", "DDB-CHR-CORE-004", "DDB-CHR-CORE-011", "DDB-CHR-CORE-020"];

/** The ways a Story bout can be played in the audit. */
export const STORY_WAYS = {
  auto1: { label: "(a) Story on Auto, watched at 1x", speed: 1 },
  auto2: { label: "(b) Story on Auto, watched at 2x", speed: 2 },
  hand: { label: "(c) Story by hand", speed: null },
};

let reels = null;
/** Seeded Story reels' seconds at 1x (fights against three opponents' HP, four seeds each). */
export function storyReelSeconds() {
  if (reels) return reels;
  reels = [];
  for (const protagonistId of FIGHTERS) for (const [opponentId, hp] of [["DDB-CHR-CORE-006", 14], ["DDB-CHR-CORE-030", 20], ["DDB-CHR-CORE-009", 34]]) for (let seed = 1; seed <= 4; seed += 1) {
    const { session, game } = sagaBoutSession({ protagonistId, opponentId, difficulty: "student", seed, seats: [{ hp: 25, maxHp: 25 }, { hp, maxHp: hp }], kind: "fight", chapterId: "parry-1" }, TABLE, { kind: "saga", id: `audit-${seed}` });
    const snapshots = [];
    const hpNow = () => [game.players[0].hp, game.players[1].hp];
    const start = hpNow();
    playOnTape(session, game, () => snapshots.push({ events: game.events.length, hp: hpNow() }));
    reels.push(reelPlannedSeconds(reelBeats({ events: game.events, snapshots, start, winner: game.winner, reason: game.reason }), [game.players[0].maxHp, game.players[1].maxHp]));
  }
  return reels;
}

/** The receipt a Story bout files, played `way`. */
function storyReceipt(serial, setup, won, way) {
  const control = way.speed === null ? {} : { control: { turns: TURNS, autoTurns: TURNS, ...(way.speed > 1 ? { watchedSpeeds: { [way.speed]: TURNS } } : {}) } };
  return { matchId: `audit-${serial}`, mode: "quick-duel", table: "vs-bots", result: won ? "win" : "loss", rounds: 7, difficulty: setup.difficulty, promotions: SESSION.promotions, opponents: 1, event: "saga", day: DAY, ...boutChapter(setup), ...control };
}

/** The Gold Stars a chapter's first clear pays (its forgeMaterial rewards). */
const firstClearStars = (chapter) => (chapter.rewards?.firstClear ?? []).filter((reward) => reward.kind === "forgeMaterial").reduce((sum, reward) => sum + (reward.amount ?? 0), 0);

/** One Story session played `way`: Merit, level progress, Tickets, Gold Stars, bouts and the minutes they took. */
export function storySession(economy, wayId, { minutes = SESSION_MINUTES } = {}) {
  const way = STORY_WAYS[wayId];
  const env = storyEnv();
  const seconds = storyReelSeconds();
  let state = careerAt(economy, 10);
  const start = { merit: state.merit, paid: economy.lifetimeMerit(state) };
  // Against the same bout filed by hand from the same career: the most any bout's Merit or Tickets differ (`payGap`)
  // and the most its level progress differs (`levelGap`).
  const totals = { tickets: 0, stars: 0, chaptersWon: 0, bouts: 0, wins: 0, payGap: 0, levelGap: 0 };
  let used = 0;
  const boutMinutes = () => (way.speed === null ? SESSION.matchMinutes : seconds[totals.bouts % seconds.length] / way.speed / 60) + SESSION.storyBoardMinutes;
  const chapters = measuredArcs().flatMap((arcId) => env.pkg.arcs.get(arcId).chapters.map((chapterId) => ({ arcId, chapterId })));
  for (let index = 0; used + boutMinutes() <= minutes && index < chapters.length * 4; index += 1) {
    const { arcId, chapterId } = chapters[index % chapters.length];
    let run = createChapterRun(env, { arcId, chapterId, seed: 101 + index });
    for (let guard = 0; guard < 4000 && run.status === "active" && used + boutMinutes() <= minutes; guard += 1) {
      const setup = boutSetup(env, run);
      const fought = run.bouts.length;
      run = step(env, run, autoAction(env, run)).state;
      if (!setup || run.bouts.length === fought) continue;
      const won = run.bouts.at(-1).won;
      used += boutMinutes();
      const filed = economy.applyMatchResult(state, storyReceipt(totals.bouts, setup, won, way));
      const byHand = economy.applyMatchResult(state, storyReceipt(totals.bouts, setup, won, STORY_WAYS.hand)).payroll;
      totals.payGap = Math.max(totals.payGap, Math.abs(filed.payroll.merit - byHand.merit), Math.abs(filed.payroll.tickets - byHand.tickets));
      totals.levelGap = Math.max(totals.levelGap, Math.abs(filed.payroll.counted - byHand.counted));
      state = filed.state;
      totals.bouts += 1;
      totals.wins += won ? 1 : 0;
      totals.tickets += filed.payroll.tickets;
    }
    if (run.status === "won" && index < chapters.length) { totals.chaptersWon += 1; totals.stars += firstClearStars(env.pkg.chapters.get(chapterId)); }
  }
  return { label: way.label, minutes: Math.round(used * 10) / 10, merit: economy.lifetimeMerit(state) - start.paid, level: state.merit - start.merit, ...totals };
}

/** The Ladder's auto-continue, watched at 1x, for the same session (auto-pacing-measure's chain way; no Gold Stars). */
export function ladderSession(economy, { minutes = SESSION_MINUTES } = {}) {
  const { counted, paid, tickets, bouts } = sessionYield(economy, "ladder-chain-watched", { sessionMinutes: minutes });
  return { label: "(d) Ladder auto-continue, watched at 1x", minutes, merit: paid, level: counted, tickets, stars: 0, bouts };
}

/** The four rows, and Merit per bout for (a) against (c). */
export function ownerPathAudit(economy, options = {}) {
  const rows = { auto1: storySession(economy, "auto1", options), auto2: storySession(economy, "auto2", options), hand: storySession(economy, "hand", options), ladder: ladderSession(economy, options) };
  return rows;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { economy } = await import("../../app/career/career.ts");
  const rows = ownerPathAudit(economy);
  console.log(`Owner-path audit: one ${SESSION_MINUTES}-minute session from Level 10, live Story chapters`);
  console.log("| Way | Bouts | Merit | Level progress | Tickets | Gold Stars | Same bout by hand: Merit/Tickets apart, level apart |");
  console.log("|---|---|---|---|---|---|---|");
  for (const row of Object.values(rows)) console.log(`| ${row.label} | ${row.bouts} | ${row.merit} | ${row.level} | ${row.tickets} | ${row.stars} | ${row.payGap ?? "-"}, ${row.levelGap ?? "-"} |`);
}
