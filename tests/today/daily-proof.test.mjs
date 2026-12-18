// The Daily Bout rotation's proof (scripts/lib/daily-proof.ts, docs/design/daily-bout-v2.md), replayed: a spread of entries
// from every cycle, each the exact bout the browser deals, is still won at Certified meeting its challenge. The whole
// rotation is replayed by `npm run daily:check`; an engine change that breaks a proof fails here first.
import test from "node:test";
import assert from "node:assert/strict";
import rotation from "../../content/daily-bout-rotation.json" with { type: "json" };
import { challengeAt } from "../../app/today/daily-challenge.ts";
import { proveChallenge } from "../../scripts/lib/daily-proof.ts";

const SAMPLE = 24;

test("a spread of rotation entries from every cycle still meets its challenge at Certified", () => {
  for (const [cycle, entries] of rotation.cycles.entries()) {
    const step = Math.max(1, Math.floor(entries.length / SAMPLE));
    for (let index = cycle; index < entries.length; index += step) {
      const [catalogId, typeId, attempt] = entries[index];
      const proof = proveChallenge(challengeAt(cycle, index, catalogId, typeId, attempt));
      assert.ok(proof.met, `cycle ${cycle} #${index}: ${catalogId} ${typeId} attempt ${attempt} (${JSON.stringify(proof.parts)})`);
    }
  }
});

test("a failed attempt is not proof: the same card under a goal it cannot meet is reported unmet", () => {
  const [catalogId] = rotation.cycles[0][0];
  const proof = proveChallenge({ ...challengeAt(0, 0, catalogId, "kata-drill", 0), type: { id: "impossible", name: "x", brief: "x", setup: {}, goal: { win: true, byRound: 0 } } });
  assert.equal(proof.met, false);
});
