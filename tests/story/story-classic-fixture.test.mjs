// The tests' Classic fixture (tests/helpers/story-fixtures.mjs) is still a Classic arc: four chapters, coming soon.
import test from "node:test";
import assert from "node:assert/strict";
import { CLASSIC, demoEnv } from "../helpers/story-fixtures.mjs";
import { arcLive } from "../../engine/story/availability.mjs";

test("the Classic fixture is a coming-soon four-chapter arc (move it to another Act VI arc when this one becomes a case)", () => {
  const { pkg } = demoEnv();
  const arc = pkg.arcs.get(CLASSIC.arcId);
  assert.ok(arc, `${CLASSIC.arcId} is in the package`);
  assert.deepEqual(arc.chapters, CLASSIC.chapters);
  assert.equal(arc.protagonistId, CLASSIC.fighterId);
  assert.notEqual(arc.format, "case");
  assert.equal(arcLive(pkg, CLASSIC.arcId), false);
});
