// The cloud save's pre-flight (app/platform/cloud-save-rules.ts) against the database's own checks (docs/supabase-setup.md).
//
// Dec 12, decision 309: the owner's ID card read "NEEDS A LOOK" and the Badge Office "The save service refused this
// save." Auto kept its style as `auto-style:<profile>`, the colon broke the database's record-name pattern, and that one
// record made every upload fail. These tests keep the site's rules equal to the SQL, check that the site never sends a
// save the database would refuse, and run a veteran's whole device through a sync.
import test from "node:test";
import assert from "node:assert/strict";
import {
  CLOUD_RECORD_NAME, CLOUD_SAVE_FIELDS, CLOUD_SAVE_FORMAT, CLOUD_SAVE_MAX_BYTES, CLOUD_SAVE_MAX_RECORDS, CLOUD_SAVE_MAX_STAMPS,
  CLOUD_SAVE_VERSION, CLOUD_WRITE_GAP_SECONDS, cloudSaveBytes, cloudSaveProblem,
} from "../../app/platform/cloud-save-rules.ts";
import { cloudSaveOf, mergeSaves, syncMessage, syncOnce, travelsToCloud } from "../../app/platform/cloud-sync.ts";
import { failureOf } from "../../app/platform/cloud-supabase.ts";
import { autoStyleRecord, isHeavy, isSynced, SAVE_RECORDS } from "../../app/platform/save-manifest.ts";
import { listRecords, readStamps, runSaveMigrations, saveKey } from "../../app/platform/save-store.ts";
import { readAutoStyle, writeAutoStyle } from "../../app/mat/auto-battle-controls.ts";
import { boundarySaves, databaseRefusal, DB, jsonbText, SHAPE_CLAUSES, SHAPE_CONSTRAINT } from "../fixtures/cloud-database.mjs";
import { memoryStorage, NEW_STYLE_RECORD, PROFILE_ID, uploadedPicture, veteranStorageEntries } from "../fixtures/veteran-device.mjs";

// ---------- The site's rules are the database's ----------

test("every number, the record-name pattern and the field list match the setup SQL", () => {
  assert.equal(CLOUD_SAVE_MAX_BYTES, DB.maxBytes, "the trigger's size limit");
  assert.equal(CLOUD_SAVE_MAX_BYTES, DB.constraintMaxBytes, "the constraint's size limit");
  assert.equal(CLOUD_SAVE_FORMAT, DB.format);
  assert.equal(CLOUD_SAVE_FORMAT, DB.constraintFormat);
  assert.equal(CLOUD_SAVE_VERSION, DB.version);
  assert.deepEqual([...CLOUD_SAVE_FIELDS], DB.fields);
  assert.equal(CLOUD_SAVE_MAX_RECORDS, DB.maxRecords);
  assert.equal(CLOUD_SAVE_MAX_STAMPS, DB.maxStamps);
  assert.equal(CLOUD_RECORD_NAME.source, DB.recordName.source);
  assert.equal(CLOUD_WRITE_GAP_SECONDS, DB.writeGapSeconds);
});

test("the database checks nothing about a save's shape that the pre-flight does not know", () => {
  // A new clause in the SQL fails here until app/platform/cloud-save-rules.ts (and tests/fixtures/cloud-database.mjs) mirror it.
  assert.deepEqual(SHAPE_CLAUSES, [
    "jsonb_typeof(new.save) <> 'object'",
    "new.save ->> 'format' is distinct from 'paper-fu-profile'",
    "new.save -> 'version' is distinct from '1'::jsonb",
    "jsonb_typeof(new.save -> 'keys') is distinct from 'object'",
    "(new.save ? 'savedAt' and jsonb_typeof(new.save -> 'savedAt') <> 'string')",
    "(new.save ? 'stamps' and jsonb_typeof(new.save -> 'stamps') <> 'object')",
    "exists (select 1 from jsonb_object_keys(new.save) as field where field not in ('format', 'version', 'savedAt', 'keys', 'stamps'))",
    "(select count(*) from jsonb_object_keys(new.save -> 'keys')) > 200",
    "exists (select 1 from jsonb_each(new.save -> 'keys') as rec where jsonb_typeof(rec.value) <> 'string' or rec.key !~ '^[a-z0-9][a-z0-9._-]{0,79}$')",
    "(select count(*) from jsonb_object_keys(coalesce(new.save -> 'stamps', '{}'::jsonb))) > 200",
    "exists (select 1 from jsonb_each(coalesce(new.save -> 'stamps', '{}'::jsonb)) as stamp where jsonb_typeof(stamp.value) <> 'string')",
  ]);
  assert.deepEqual(SHAPE_CONSTRAINT.trim().split(/\n\s*and /).map((clause) => clause.trim()), [
    "jsonb_typeof(save) = 'object'",
    "save ->> 'format' = 'paper-fu-profile'",
    "save -> 'version' = '1'::jsonb",
    "jsonb_typeof(save -> 'keys') = 'object'",
    "octet_length(save::text) <= 1000000",
  ]);
});

test("the size is counted the way the database counts it: bytes of its own text, spaces included", () => {
  const save = { format: "paper-fu-profile", version: 1, keys: { "paper-fu-user-profile-v1": "José 🥋", b: "" }, stamps: {} };
  assert.equal(jsonbText(save), '{"format": "paper-fu-profile", "version": 1, "keys": {"paper-fu-user-profile-v1": "José 🥋", "b": ""}, "stamps": {}}');
  assert.equal(cloudSaveBytes(save), Buffer.byteLength(jsonbText(save), "utf8"));
  assert.ok(cloudSaveBytes(save) > JSON.stringify(save).length, "larger than the JavaScript length the site used to compare");
});

test("the pre-flight and the database give the same answer at every edge of every rule", () => {
  for (const [label, save] of Object.entries(boundarySaves())) {
    const database = databaseRefusal(save), problem = cloudSaveProblem(save);
    assert.equal(problem === null, database === null, `${label}: database ${database ?? "takes it"}, pre-flight ${problem?.words ?? "takes it"}`);
    if (database === "paper_fu_save_too_large") assert.equal(problem.rule, "size", label);
  }
});

test("every refusal is named in plain words", () => {
  const saves = boundarySaves();
  assert.equal(cloudSaveProblem(saves["a colon in a record name (the Dec 12 auto-style record)"]).words, 'The record "auto-style:c985fe8bbc61c3537c78a92e3be4d320" has a name the cloud does not accept.');
  assert.equal(cloudSaveProblem(saves["201 records"]).words, "The save has 201 records; the cloud keeps at most 200.");
  assert.equal(cloudSaveProblem(saves["201 change times"]).words, "The save has 201 change times; the cloud keeps at most 200.");
  assert.equal(cloudSaveProblem(saves["1,000,001 bytes"]).words, "The save is 1.00 MB; the cloud keeps at most 1.00 MB.");
  assert.equal(cloudSaveProblem(saves["an extra field"]).words, "The save carries a part the cloud does not keep (evil).");
});

// ---------- What travels ----------

test("every record that travels to the cloud has a name the database accepts, families included", () => {
  const listed = SAVE_RECORDS.filter((spec) => spec.area === "local" && !spec.family).map((spec) => spec.name).filter((name) => isSynced(name) && !isHeavy(name));
  for (const name of listed) assert.match(name, CLOUD_RECORD_NAME, name);
  for (const player of [PROFILE_ID, "guest", "", "imported", "agent-1", "Laminated Tiger: #4821", "ÉQUIPE", "x".repeat(200)]) {
    const name = autoStyleRecord(player);
    assert.match(name, CLOUD_RECORD_NAME, `${player} -> ${name}`);
    assert.equal(travelsToCloud(name), true, name);
  }
  assert.equal(autoStyleRecord(PROFILE_ID), `auto-style.${PROFILE_ID}`, "a real profile id is kept as it is");
  assert.notEqual(autoStyleRecord("Laminated Tiger: #4821"), autoStyleRecord("Laminated Tiger: #4822"));
  assert.equal(travelsToCloud(`auto-style:${PROFILE_ID}`), false, "the old name never travels");
  assert.equal(travelsToCloud("Paper-Fu-Theme"), false, "nor does any name the database would refuse");
});

test("a record with a name the database refuses stays on the device instead of blocking the save", () => {
  const save = cloudSaveOf({ "paper-fu-theme": "dark", [`auto-style:${PROFILE_ID}`]: "tempo" }, { "paper-fu-theme": "2026-12-12T06:04:00Z", [`auto-style:${PROFILE_ID}`]: "2026-12-12T06:04:00Z" });
  assert.deepEqual(Object.keys(save.keys), ["paper-fu-theme"]);
  assert.deepEqual(Object.keys(save.stamps), ["paper-fu-theme"]);
  assert.equal(cloudSaveProblem(save), null);
});

// ---------- The veteran's phone ----------

/** The database for a sync: the SQL's checks (fixture), one row, the revision moving forward by one. */
function database() {
  const db = { row: null, writes: 0, refused: [] };
  return {
    db,
    async load() { return db.row && structuredClone(db.row); },
    async store(save, expected) {
      const refusal = databaseRefusal(save);
      if (refusal) { db.refused.push(refusal); return failureOf(400, JSON.stringify({ code: "22023", message: refusal }), save); }
      if ((db.row?.revision ?? 0) !== expected) return { ok: false, reason: "conflict" };
      db.writes += 1;
      db.row = { save: structuredClone(save), revision: expected + 1, updatedAt: new Date().toISOString() };
      return { ok: true, row: structuredClone(db.row) };
    },
  };
}
const phoneOf = (storage) => ({ read: () => ({ records: listRecords(storage), stamps: readStamps(storage) }), apply: (records) => { for (const [name, value] of Object.entries(records)) storage.setItem(saveKey(name), value); } });

test("what the Dec 12 client sent for a veteran: only the auto-style record broke a rule", () => {
  const storage = memoryStorage(veteranStorageEntries());
  const records = listRecords(storage), stamps = readStamps(storage);
  // The old client let every synced record travel, colon or not.
  const sent = mergeSaves(cloudSaveOf(records, stamps), null);
  for (const name of [`auto-style:${PROFILE_ID}`, "auto-style:guest"]) { sent.keys[name] = records[name]; sent.stamps[name] = stamps[name]; }
  assert.deepEqual(Object.keys(sent).sort(), [...CLOUD_SAVE_FIELDS].sort());
  assert.ok(Object.keys(sent.keys).length < 100, `${Object.keys(sent.keys).length} records`);
  assert.ok(cloudSaveBytes(sent) < CLOUD_SAVE_MAX_BYTES / 2, `${cloudSaveBytes(sent)} bytes`);
  assert.deepEqual(Object.keys(sent.keys).filter((name) => !CLOUD_RECORD_NAME.test(name)).sort(), [`auto-style:${PROFILE_ID}`, "auto-style:guest"]);
  assert.equal(databaseRefusal(sent), "paper_fu_save_invalid");
  assert.match(cloudSaveProblem(sent).words, /^The record "auto-style:/);
  const withoutStyle = structuredClone(sent);
  for (const name of [`auto-style:${PROFILE_ID}`, "auto-style:guest"]) { delete withoutStyle.keys[name]; delete withoutStyle.stamps[name]; }
  assert.equal(databaseRefusal(withoutStyle), null, "everything else was always fine");
});

test("a veteran's phone (Level 12 career, uploaded picture, old auto-style record) syncs, before and after the rename", async () => {
  const storage = memoryStorage(veteranStorageEntries({ picture: uploadedPicture() }));
  const cloud = database();
  // Before the migration runs (a tab still open on the old build's records): the old record stays home.
  assert.equal((await syncOnce(cloud, phoneOf(storage))).status, "synced");
  assert.deepEqual(cloud.db.refused, []);
  assert.equal(Object.keys(cloud.db.row.save.keys).some((name) => name.includes(":")), false);
  assert.ok(cloud.db.row.save.keys["paper-fu-picture-v1"].includes("data:image/webp;base64,"), "the uploaded picture travels in its account-only record");

  runSaveMigrations(storage);
  assert.equal(storage.getItem(saveKey(`auto-style:${PROFILE_ID}`)), null, "the old name is gone");
  assert.equal(storage.getItem(saveKey(NEW_STYLE_RECORD)), "tempo");
  assert.equal(readStamps(storage)[NEW_STYLE_RECORD], "2026-12-12T06:04:00.000Z", "its change time came along");
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal((await syncOnce(cloud, phoneOf(storage))).status, "synced");
  const save = cloud.db.row.save;
  assert.equal(save.keys[NEW_STYLE_RECORD], "tempo", "the style now follows the player");
  assert.equal(save.keys["auto-style.guest"], "balanced");
  assert.equal(cloudSaveProblem(save), null);
  assert.equal(databaseRefusal(save), null);
  assert.ok(cloudSaveBytes(save) < CLOUD_SAVE_MAX_BYTES / 2, `${cloudSaveBytes(save)} bytes, a wide margin`);
  assert.ok(Object.keys(save.keys).length <= CLOUD_SAVE_MAX_RECORDS / 2 && Object.keys(save.stamps).length <= CLOUD_SAVE_MAX_STAMPS / 2);
  for (const name of ["cloud-session-v1", "paper-fu-replays-v1", "paper-fu-mat-layout"]) assert.equal(name in save.keys, false, `${name} stays home`);
});

test("the client never sends a save the database would refuse, and says which rule it breaks", async () => {
  const crowded = { read: () => ({ records: Object.fromEntries(Array.from({ length: 201 }, (_, index) => [`ddb-reloaded-${index}`, "x"]).concat([["paper-fu-theme", "dark"]])), stamps: {} }), apply() {} };
  // Only listed, synced names travel, so a flood of stray records never reaches the cloud at all.
  const cloud = database();
  assert.equal((await syncOnce(cloud, crowded)).status, "synced");
  assert.deepEqual(Object.keys(cloud.db.row.save.keys), ["paper-fu-theme"]);

  const huge = { read: () => ({ records: { "paper-fu-living-dojo-v1": "é".repeat(600_000) }, stamps: {} }), apply() {} };
  const empty = database();
  const result = await syncOnce(empty, huge);
  assert.equal(result.status, "too-large", "600,000 accented letters are 1.2 MB, over the limit though under a million characters");
  assert.equal(result.problem, "The save is 1.20 MB; the cloud keeps at most 1.00 MB.");
  assert.equal(empty.db.writes + empty.db.refused.length, 0, "nothing was sent");
});

// ---------- The database's answers, in the sync's words ----------

test("each database refusal maps to its own reason; only an unexpected answer reads as refused", () => {
  const bad = boundarySaves()["a colon in a record name (the Dec 12 auto-style record)"];
  const body = (message, code = "P0001") => JSON.stringify({ code, details: null, hint: null, message });
  assert.deepEqual(failureOf(400, body("paper_fu_save_invalid", "22023"), bad), { ok: false, reason: "refused", problem: 'The record "auto-style:c985fe8bbc61c3537c78a92e3be4d320" has a name the cloud does not accept.' });
  assert.deepEqual(failureOf(400, body("paper_fu_save_invalid", "22023")), { ok: false, reason: "refused", problem: "The save service said the save is not in the shape it keeps." });
  assert.deepEqual(failureOf(400, body("paper_fu_save_conflict")), { ok: false, reason: "conflict" }, "a revision jump is a conflict, not a refusal");
  assert.deepEqual(failureOf(400, body("paper_fu_save_rate_limited")), { ok: false, reason: "rate-limited" });
  assert.deepEqual(failureOf(429, ""), { ok: false, reason: "rate-limited" }, "the gateway's own limit");
  assert.deepEqual(failureOf(400, body("paper_fu_save_too_large", "22023")), { ok: false, reason: "too-large" });
  assert.deepEqual(failureOf(403, body("paper_fu_save_not_yours", "42501")), { ok: false, reason: "signed-out" });
  assert.deepEqual(failureOf(409, body("duplicate key value violates unique constraint")), { ok: false, reason: "conflict" });
  assert.deepEqual(failureOf(503, "upstream"), { ok: false, reason: "offline" }, "a service outage is not the save's fault");
  assert.deepEqual(failureOf(400, body("something new")), { ok: false, reason: "refused", problem: "The save service turned the save down (answer 400)." });
});

test("the Badge Office names the reason in plain words", () => {
  assert.equal(syncMessage({ status: "refused" }), "The save service refused this save. Your progress is safe on this device.");
  assert.equal(syncMessage({ status: "refused", problem: 'The record "auto-style:abc" has a name the cloud does not accept.' }), 'The cloud did not take this save: The record "auto-style:abc" has a name the cloud does not accept. Your progress is safe on this device.');
  assert.equal(syncMessage({ status: "too-large", problem: "The save is 1.20 MB; the cloud keeps at most 1.00 MB." }), "The save is 1.20 MB; the cloud keeps at most 1.00 MB. Your progress is safe on this device; use a save file for now.");
  assert.equal(syncMessage({ status: "rate-limited", problem: "ignored" }), "Saving a little too often. Trying again shortly.");
});

// ---------- The Auto style record ----------

test("Auto keeps its style under the new name and moves an old copy the first time it is read", () => {
  const storage = memoryStorage({ [saveKey(`auto-style:${PROFILE_ID}`)]: "tempo" });
  assert.equal(readAutoStyle(PROFILE_ID, storage).id, "tempo");
  assert.equal(storage.getItem(saveKey(`auto-style:${PROFILE_ID}`)), null);
  assert.equal(storage.getItem(saveKey(`auto-style.${PROFILE_ID}`)), "tempo");
  writeAutoStyle(PROFILE_ID, "defensive", storage);
  assert.deepEqual([...storage.map.keys()], [saveKey(`auto-style.${PROFILE_ID}`)]);
  assert.equal(readAutoStyle(PROFILE_ID, storage).id, "defensive");
});

test("save migration 2 renames every old Auto style record and never overwrites a newer one", () => {
  const storage = memoryStorage({
    [saveKey(`auto-style:${PROFILE_ID}`)]: "tempo",
    [saveKey("auto-style:guest")]: "balanced",
    [saveKey("auto-style:Odd Import")]: "defensive",
    [saveKey("auto-style.guest")]: "combo-hunter",
    [saveKey("save-format")]: "1",
    [saveKey("save-stamps")]: JSON.stringify({ [`auto-style:${PROFILE_ID}`]: "2026-12-11T09:00:00.000Z" }),
  });
  assert.equal(runSaveMigrations(storage), 2);
  assert.equal(storage.getItem(saveKey(`auto-style.${PROFILE_ID}`)), "tempo");
  assert.equal(storage.getItem(saveKey(autoStyleRecord("Odd Import"))), "defensive");
  assert.equal(storage.getItem(saveKey("auto-style.guest")), "combo-hunter", "a style already under the new name wins");
  assert.equal(storage.getItem(saveKey("auto-style:guest")), "balanced", "and the differing old copy stays on the device rather than being dropped");
  assert.deepEqual(readStamps(storage), { [`auto-style.${PROFILE_ID}`]: "2026-12-11T09:00:00.000Z" });
  assert.equal(Object.keys(listRecords(storage)).filter(travelsToCloud).every((name) => CLOUD_RECORD_NAME.test(name)), true);
});
