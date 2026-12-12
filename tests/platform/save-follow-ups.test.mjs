// Two save follow-ups from the bug-hunt-13/14 merge review:
// - a ledger career stored as schema 2 is written back once as the current schema when it loads, so a pre-ledger build
//   stops at it even before it next changes;
// - a browser that still holds Auto style records under their pre-Dec-12 name (`auto-style:<profile>`, save migration 2
//   never ran) makes a save file that loads: the old names are filed under the new ones, as the migration would.
import assert from "node:assert/strict";
import test from "node:test";
import { CAREER_KEY, createCareerStore, crc32, economy } from "../../app/career/career.ts";
import { CAREER_SCHEMA } from "../../engine/economy/collection.mjs";
import { collectBundle, isBundle } from "../../app/platform/profile-bundle.ts";
import { autoStyleRecord, legacyAutoStyleRecord, SAVE_PREFIX } from "../../app/platform/save-manifest.ts";
import { memoryStorage, NEW_STYLE_RECORD, PROFILE_ID, veteranStorageEntries } from "../fixtures/veteran-device.mjs";

const record = (state) => JSON.stringify({ checksum: crc32(JSON.stringify(state)), data: state });

test("a ledger career stored under an older schema is marked with the current one as it loads, once", () => {
  const settled = economy.settle({ ...economy.migrateToOneCollection(economy.newCareer({ profileId: "p", createdAt: "2026-12-01T00:00:00Z", rngSeed: 3 })).state, ledgerSource: "device:a" }).state;
  const { ledgerSource: _device, ...career } = settled;
  assert.ok(career.ledger, "a ledger career");
  const storage = memoryStorage({ [CAREER_KEY]: record({ ...career, schema: CAREER_SCHEMA - 1 }) });
  const store = () => createCareerStore({ storage: () => storage, now: () => new Date("2026-12-12T12:00:00Z"), random: () => 0.5 });
  store().get();
  const written = storage.getItem(CAREER_KEY);
  assert.equal(JSON.parse(written).data.schema, CAREER_SCHEMA);
  store().get();
  assert.equal(storage.getItem(CAREER_KEY), written, "a second load writes nothing new");
});

test("a save file from a browser that still holds the old Auto style names loads: they are filed under the new names", () => {
  const entries = veteranStorageEntries();
  const bundle = collectBundle(memoryStorage(entries));
  assert.ok(isBundle(bundle), "the save is one loadBundle accepts");
  assert.equal(Object.keys(bundle.keys).some((name) => name.includes(":")), false);
  assert.equal(bundle.keys[NEW_STYLE_RECORD], entries[SAVE_PREFIX + legacyAutoStyleRecord(PROFILE_ID)]);
  assert.equal(bundle.keys[autoStyleRecord("")], entries[SAVE_PREFIX + legacyAutoStyleRecord("")]);
  const both = collectBundle(memoryStorage({ ...entries, [SAVE_PREFIX + NEW_STYLE_RECORD]: "newer" }));
  assert.equal(both.keys[NEW_STYLE_RECORD], "newer", "a style already kept under the new name wins, as in the migration");
});
