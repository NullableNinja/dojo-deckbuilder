// Tag Team and Free-for-All on the Play mat in the Second Printing (cut-over plan M9, screens): the edition policy
// deals the Second Printing for both formats to a player who picked it, the mat's launch builds the Second Printing
// game, a Free-for-All save with the player's target picks restores exactly, and the fight log says who tagged in,
// who is out and whom you target.
import assert from "node:assert/strict";
import test from "node:test";
import { EDITION_POLICY, editionFor, secondPrintingRuns, withSwitch } from "../../app/play/edition-policy.ts";
import { withEdition } from "../../app/play/editions.ts";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { matSetup } from "../../app/mat/mat-session.ts";
import { fightLog } from "../../app/mat/fight-log.ts";

const TABLE = withEdition({ tempo: true, locations: true, balancedMarket: true, houseRules: [] }, "second-printing");
const DEFAULTS = { rulesVersion: "test", table: TABLE, difficulty: "certified" };
const newcomer = { pick: null, firstPrintingCleared: false };
const picksSecond = { pick: "second-printing", firstPrintingCleared: false };
const FIGHTERS = ["DDB-CHR-CORE-001", "DDB-CHR-CORE-006", "DDB-CHR-CORE-010", "DDB-CHR-CORE-012", "DDB-CHR-CORE-014", "DDB-CHR-CORE-016"];

test("the policy deals the Second Printing for Tag Team and Free-for-All to everyone (the switch is on)", () => {
  for (const mode of ["tag-team", "standard-clash"]) {
    assert.ok(EDITION_POLICY.secondPrintingModes.includes(mode), mode);
    assert.ok(secondPrintingRuns(mode), mode);
    assert.equal(editionFor("play", picksSecond, EDITION_POLICY, mode), "second-printing", mode);
    assert.equal(editionFor("play", newcomer, EDITION_POLICY, mode), "second-printing", mode);
    assert.equal(editionFor("play", newcomer, withSwitch(true), mode), "second-printing", mode);
  }
  assert.equal(EDITION_POLICY.secondPrintingPlayable, true, "the switch is on (cut-over M11)");
});

test("the mat's Tag Team and Free-for-All launches build the Second Printing game", () => {
  const tag = new EngineSession(matSetup({ mode: "tag-team", fighterId: FIGHTERS[0], opponentId: FIGHTERS[3], team: FIGHTERS.slice(0, 3), opponentTeam: FIGHTERS.slice(3), seed: 5 }, DEFAULTS));
  assert.equal(tag.setup.edition, "second-printing");
  assert.equal(tag.game.constructor.name, "SecondPrintingGame");
  assert.deepEqual(tag.game.players.map((seat) => seat.roster.length), [3, 3]);
  const brawl = new EngineSession(matSetup({ mode: "standard-clash", fighterId: FIGHTERS[0], opponentId: FIGHTERS[1], opponents: FIGHTERS.slice(1), seed: 5 }, DEFAULTS));
  assert.equal(brawl.setup.edition, "second-printing");
  assert.equal(brawl.game.players.length, 6);
});

test("a 2v2 setup seats its teams", () => {
  const war = new EngineSession({ mode: "tag-team", seed: 6, fighters: FIGHTERS.slice(0, 4), rosters: [0, 1, 2, 3].map((seat) => [FIGHTERS[seat], FIGHTERS[(seat + 4) % 6], FIGHTERS[(seat + 5) % 6]]), teams: [[0, 2], [1, 3]], humanSeats: [0], rulesVersion: "test", table: TABLE, difficulty: "certified" });
  assert.deepEqual(war.game.players.map((seat) => seat.team), [0, 1, 0, 1]);
  assert.deepEqual(war.game.legalTargets(war.game.players[0]).map((seat) => seat.id), [1, 3]);
});

/** Play a Six-Fighter Brawl with the person in seat 0 switching targets every turn, as the mat's chips do. */
function brawlWithTargetPicks(seed) {
  const session = new EngineSession(matSetup({ mode: "standard-clash", fighterId: FIGHTERS[0], opponentId: FIGHTERS[1], opponents: FIGHTERS.slice(1), seed }, DEFAULTS));
  const { game } = session;
  let picks = 0, logged = 0;
  for (let guard = 0; guard < 4000 && !session.over; guard += 1) {
    session.stepBots(200);
    if (session.over) break;
    if (game.pendingChoice?.playerId === 0) { session.choose(game.defaultChoice().optionId); continue; }
    if (game.activePlayer !== 0 || game.phase === "Honor") continue;
    const foes = game.legalTargets(game.players[0]).map((seat) => seat.id);
    const pick = foes[(game.round + picks) % foes.length];
    if (foes.length > 1 && game.players[0].targetId !== pick && session.act({ type: "set-target", playerId: 0, targetId: pick })) {
      picks += 1;
      if (fightLog(game, 0, 1)[0] === `You target ${game.players[pick].character.name}.`) logged += 1;
    }
    const legal = session.legalFor(0);
    if (legal.length) session.act(game.defaultAction(legal));
  }
  return { session, picks, logged };
}

test("a Free-for-All save with the player's target picks restores exactly", () => {
  const { session, picks, logged } = brawlWithTargetPicks(7);
  assert.ok(picks > 0, "the person changed targets");
  assert.ok(session.decisions.some((decision) => decision.kind === "action" && decision.action.type === "set-target"));
  const restored = EngineSession.restore(JSON.parse(JSON.stringify(session.save())));
  assert.ok(restored, "the save replays");
  assert.deepEqual(restored.game.events, session.game.events);
  assert.equal(restored.game.winner, session.game.winner);
  assert.equal(logged, picks, "the log says whom you target, each time");
});

test("the fight log names a tag, a replacement and an elimination", () => {
  const session = new EngineSession(matSetup({ mode: "tag-team", fighterId: FIGHTERS[0], opponentId: FIGHTERS[3], team: FIGHTERS.slice(0, 3), opponentTeam: FIGHTERS.slice(3), seed: 8 }, DEFAULTS));
  session.runToEnd();
  for (let guard = 0; guard < 2000 && !session.over; guard += 1) {
    const { game } = session;
    if (game.pendingChoice?.playerId === 0) session.choose(game.defaultChoice().optionId);
    else { const legal = session.legalFor(0); if (legal.length) session.act(legal.find((action) => action.type === "tag") ?? game.defaultAction(legal)); }
    session.runToEnd();
  }
  assert.ok(session.over);
  const log = fightLog(session.game, 0, 2000).join("\n");
  assert.match(log, /You tag in /);
  assert.match(log, /steps in/);
  assert.match(log, /is out of the match|are out of the match/);
});
