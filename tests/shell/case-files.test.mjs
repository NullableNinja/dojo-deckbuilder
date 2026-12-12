// Case Files: every case deals the Bosses it names, in ladder order, every Boss appears, and cases open in order.
import test from "node:test";
import assert from "node:assert/strict";
import { CASE_FILES, caseOpen } from "../../app/play/case-files.ts";
import { EngineSession } from "../../app/mat/engine-session.ts";
import secondPrinting from "../../content/editions/second-printing/runtime.json" with { type: "json" };

test("each case deals its chosen Bosses as Rival, Mini-Boss and Final Boss", () => {
  for (const file of CASE_FILES) {
    const session = new EngineSession({ mode: "dojo-drama", seed: 4, fighters: [file.team[0]], rosters: [file.team], humanSeats: [0], rulesVersion: "t", table: file.table, difficulty: "certified", bossProfiles: file.bosses, event: { kind: "case", id: file.id } });
    assert.deepEqual(session.game.setup.bossProfiles, file.bosses, file.id);
    const again = EngineSession.restore(session.save());
    assert.deepEqual(again.game.setup.bossProfiles, file.bosses, "replays keep the ladder");
  }
});

test("all ten Bosses have a case", () => {
  const bosses = secondPrinting.cards.filter((card) => card.subtype === "Boss Profile").map((card) => card.catalogId);
  assert.equal(bosses.length, 10);
  const used = new Set(CASE_FILES.flatMap((file) => file.bosses));
  for (const boss of bosses) assert.ok(used.has(boss), boss);
});

test("cases open in order and the finale waits for the rest", () => {
  assert.equal(caseOpen(0, {}), true);
  assert.equal(caseOpen(1, {}), false);
  assert.equal(caseOpen(1, { [CASE_FILES[0].id]: { closed: true } }), true);
  const allButLast = Object.fromEntries(CASE_FILES.slice(0, -1).map((file) => [file.id, { closed: true }]));
  assert.equal(caseOpen(CASE_FILES.length - 1, allButLast), true);
  assert.equal(caseOpen(CASE_FILES.length - 1, { [CASE_FILES[0].id]: { closed: true } }), false);
});
