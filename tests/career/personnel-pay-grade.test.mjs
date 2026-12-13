// The Personnel record's Pay Grade field (version 2): a version 1 save keeps every match, seal and favourite and gains
// payGrade 0; a cleared grade is filed once, highest kept; the storage key never changes.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { emptyPersonnel, filePayGrade, fileMatch, migratePersonnel, sealsFor } from "../../app/career/personnel.ts";

const V1 = {
  version: 1,
  fighters: {
    "DDB-CHR-CORE-001": { matches: 14, wins: 12, damage: 210, biggest: 11, fastestWin: 5, cards: { "SP:DDB-ATK-CORE-023": 9 }, lastPlayed: "2026-12-01T10:00:00Z" },
    "DDB-CHR-CORE-002": { matches: 2, wins: 0, damage: 7, biggest: 4, fastestWin: null, cards: {}, lastPlayed: "2026-12-02T10:00:00Z" },
  },
  filed: ["m1", "m2"],
};

test("save migration: a version 1 record loses nothing and gains payGrade 0", () => {
  const migrated = migratePersonnel(structuredClone(V1));
  assert.equal(migrated.version, 2);
  assert.deepEqual(migrated.filed, V1.filed);
  for (const [id, record] of Object.entries(V1.fighters)) assert.deepEqual(migrated.fighters[id], { ...record, payGrade: 0 });
  assert.ok(sealsFor(migrated.fighters["DDB-CHR-CORE-001"]).find((seal) => seal.id === "gold").earned, "the Gold Seal survives");
  assert.deepEqual(migratePersonnel(migrated), migrated, "a version 2 record reads back as is");
  assert.deepEqual(migratePersonnel(null), emptyPersonnel());
  assert.deepEqual(migratePersonnel({ version: 9 }), emptyPersonnel());
});

test("a cleared grade is filed on the fighter's record, highest kept", () => {
  let p = migratePersonnel(structuredClone(V1));
  p = filePayGrade(p, "DDB-CHR-CORE-001", 3);
  assert.equal(p.fighters["DDB-CHR-CORE-001"].payGrade, 3);
  assert.equal(filePayGrade(p, "DDB-CHR-CORE-001", 2), p, "a lower grade changes nothing");
  assert.equal(filePayGrade(p, "DDB-CHR-CORE-001", 0), p);
  assert.equal(p.fighters["DDB-CHR-CORE-001"].wins, 12, "the match record is untouched");
  const fresh = filePayGrade(emptyPersonnel(), "DDB-CHR-CORE-003", 1);
  assert.equal(fresh.fighters["DDB-CHR-CORE-003"].payGrade, 1);
  assert.equal(fresh.fighters["DDB-CHR-CORE-003"].matches, 0);
});

test("filing a match keeps the fighter's Pay Grade", () => {
  const p = filePayGrade(emptyPersonnel(), "F1", 4);
  const next = fileMatch(p, { id: "x", winner: 0, rounds: 7, seat: 0, at: "2026-12-12T00:00:00Z", events: [], saved: { format: 1, setup: { mode: "quick-duel", seed: 1, fighters: ["F1", "F2"], humanSeats: [0], rulesVersion: "t" }, decisions: [] } });
  assert.equal(next.fighters.F1.payGrade, 4);
  assert.equal(next.fighters.F1.matches, 1);
});

test("the storage key is unchanged", () => {
  assert.match(readFileSync(new URL("../../app/career/personnel.ts", import.meta.url), "utf8"), /saveKey\("paper-fu-personnel-v1"\)/);
});
