// A pinned fight (a board tile naming its opponent) resolves its opponent's HP as any bout does: the tile's own
// `opponentHp` when it has one, else its kind's per-chapter `opponentHp`, else the package's scaling.
import test from "node:test";
import assert from "node:assert/strict";
import { CATALOG, demoRaw } from "../helpers/story-fixtures.mjs";
import { indexPackage } from "../../engine/story/package.mjs";
import { createChapterRun } from "../../engine/story/chapter-run.mjs";
import { boutSetup } from "../../engine/story/bouts.mjs";

const PINNED_TILE = "t10";

function pinnedSetup({ tileHp, fightsHp }) {
  const raw = demoRaw();
  const entry = raw.chapters.find(({ chapter }) => chapter.id === "bento-1");
  const tile = entry.board.tiles.find((candidate) => candidate.id === PINNED_TILE);
  assert.ok(tile.bout?.opponentId, "the fixture tile pins an opponent");
  if (tileHp === undefined) delete tile.bout.opponentHp; else tile.bout.opponentHp = tileHp;
  if (fightsHp === undefined) delete entry.chapter.bouts.fights.opponentHp; else entry.chapter.bouts.fights.opponentHp = fightsHp;
  const env = { pkg: indexPackage(raw), catalog: CATALOG };
  const state = createChapterRun(env, { arcId: "arc-bento", chapterId: "bento-1", seed: 3 });
  state.queue.unshift({ kind: "bout", boutKind: "fight", tile: PINNED_TILE, attempt: 0, opponentId: tile.bout.opponentId });
  return { setup: boutSetup(env, state), rules: env.pkg.rules, state };
}

test("a pinned fight's own opponentHp sets its opponent's HP", () => {
  const { setup } = pinnedSetup({ tileHp: 6, fightsHp: 11 });
  assert.equal(setup.pinned, true);
  assert.equal(setup.opponentMaxHp, 6);
});

test("without its own, a pinned fight takes the chapter's fight opponentHp, then the scaling", () => {
  assert.equal(pinnedSetup({ fightsHp: 11 }).setup.opponentMaxHp, 11);
  const { setup, rules, state } = pinnedSetup({});
  assert.equal(setup.opponentMaxHp, rules.scaling.fight + rules.scaling.perLevel * state.level + rules.scaling.perLap * state.lapsDone);
});
