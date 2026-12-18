// Security follow-ups on the player's own picture and the Founder entitlement (the lead's review of decision 289; the
// owner cares a lot about data safety). Each numbered test answers one item of that review.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";
import { PHOTO_HOSTS } from "../../app/platform/account-identity.ts";
import { cleanPicture, pictureStore, PICTURE_RECORD } from "../../app/platform/picture-store.ts";
import { exportableRecords, resetSaveBackends, saveKey, setSaveBackend } from "../../app/platform/save-store.ts";
import { isExported, isSynced, recordSpec } from "../../app/platform/save-manifest.ts";
import { travelsToCloud } from "../../app/platform/cloud-sync.ts";
import { collectBundle } from "../../app/platform/profile-bundle.ts";
import { PICTURE_HOSTS, contentSecurityPolicy } from "../../scripts/lib/app-shell.mjs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const HASH = "46b06dcd1ce7d8bdf29ce2677575bd21fd7b3879416d5b810dcc78b77e932b02";
const UPLOAD = `data:image/webp;base64,${"A".repeat(400)}`;
function device(entries = {}) {
  const data = new Map(Object.entries(entries));
  const store = { get length() { return data.size; }, key: (index) => [...data.keys()][index] ?? null, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => { data.set(key, String(value)); }, removeItem: (key) => { data.delete(key); }, data };
  setSaveBackend("local", () => store);
  return store;
}
test.afterEach(() => resetSaveBackends());

test("1. the picture has its own record: the cloud save carries it; save files, links, codes and QR codes never do", () => {
  assert.equal(recordSpec(PICTURE_RECORD)?.policy, "account");
  assert.equal(isSynced(PICTURE_RECORD), true, "synced");
  assert.equal(travelsToCloud(PICTURE_RECORD), true, "it rides the cloud save");
  assert.equal(isExported(PICTURE_RECORD), false, "never exported");
  const store = device({ [saveKey(PICTURE_RECORD)]: JSON.stringify({ source: "upload", upload: UPLOAD }), [saveKey("paper-fu-user-profile-v1")]: "{\"avatar\":\"karatesaurus\"}" });
  assert.ok(!(PICTURE_RECORD in exportableRecords(store)), "not in a save file, a #save/ link, a transfer or QR code (all are this list)");
  assert.ok(!(PICTURE_RECORD in collectBundle(store).keys), "not in the profile bundle");
  assert.ok(!(PICTURE_RECORD in collectBundle(store, { light: true }).keys), "not in the transfer code");
  assert.doesNotMatch(read("app/platform/user-preferences.ts"), /picture/i, "the exported profile record no longer carries it");
  assert.match(read("app/platform/profile-bundle.ts"), /exportableRecords\(/, "the profile bundle exports only through exportableRecords");
});

test("2. Gravatar: the small print says the hash is kept and could be matched; switching away drops the hash", () => {
  const store = device();
  pictureStore.set({ source: "gravatar", gravatar: HASH });
  assert.deepEqual(JSON.parse(store.getItem(saveKey(PICTURE_RECORD))), { source: "gravatar", gravatar: HASH });
  pictureStore.set({ source: "built-in" });
  // Back to the avatar keeps nothing but that choice (stored, not removed, so it syncs: decision 307).
  assert.deepEqual(JSON.parse(store.getItem(saveKey(PICTURE_RECORD))), { source: "built-in" }, "back to the avatar: the hash is gone");
  pictureStore.set({ source: "gravatar", gravatar: HASH });
  pictureStore.set({ source: "upload", upload: UPLOAD, gravatar: HASH });
  assert.ok(!store.getItem(saveKey(PICTURE_RECORD)).includes(HASH), "an upload does not keep the old hash");
  pictureStore.set({ source: "sign-in", gravatar: HASH, upload: UPLOAD });
  assert.deepEqual(JSON.parse(store.getItem(saveKey(PICTURE_RECORD))), { source: "sign-in" }, "the sign-in choice keeps nothing else");
  assert.deepEqual(cleanPicture({ source: "gravatar", gravatar: HASH, upload: UPLOAD }), { source: "gravatar", gravatar: HASH });
  assert.match(read("app/platform/picture-settings.tsx"), /The address itself is not kept, but the code is, in your cloud save: anyone who already knows your address could work out the same code and match it\. Choosing another picture deletes it\./);
});

test("3. the sign-in photo is fetched only after the player chooses it", () => {
  const settings = read("app/platform/picture-settings.tsx");
  assert.match(settings, /choice\("sign-in", "My sign-in photo", picture\.source === "sign-in" \? signInPhoto : null,/, "no preview before the choice");
  assert.match(read("app/platform/avatar-picture.ts"), /if \(picture\.source === "sign-in"\) return signInPhoto;/, "drawn only for the sign-in choice");
});

test("4. the Founder SQL is keyed on the user id, merges, returns the row, and has a one-line undo", () => {
  const doc = read("docs/supabase-setup.md");
  const section = doc.slice(doc.indexOf("### 10. Founder"), doc.indexOf("## Security checklist"));
  const blocks = [...section.matchAll(/```sql\n([^`]+)```/g)].map((match) => match[1].trim());
  const writes = blocks.filter((sql) => !sql.startsWith("select "));
  assert.equal(writes.length, 2, "the grant and the undo");
  for (const sql of writes) assert.match(sql, /where id = '0{8}-0{4}-0{4}-0{4}-0{12}' returning id/);
  for (const sql of blocks) assert.match(sql, /where id = '0{8}-0{4}-0{4}-0{4}-0{12}'/, "every statement, the read-only check too, touches one account by id");
  assert.match(section, /Authentication, Users/, "where to find the User UID");
});

test("5. the photo and entitlements are checked again whenever a session is read or synced", () => {
  const client = read("app/platform/cloud-supabase.ts");
  assert.match(client, /if \(session\.photo != null && safePhotoUrl\(session\.photo\) === null\) return false;/);
  assert.match(client, /session\.entitlements\.every\(\(name\) => \(KNOWN_ENTITLEMENTS as readonly string\[\]\)\.includes\(name\)\)/);
  const runtime = read("app/platform/cloud-runtime.ts");
  assert.match(runtime, /entitlements\.set\(session\.verified \? KNOWN_ENTITLEMENTS\.filter\(/);
  assert.match(runtime, /photo: safePhotoUrl\(session\.photo\)/);
});

test("6. an upload is a raster picture of at most about 50 megapixels, measured before it is decoded", () => {
  const settings = read("app/platform/picture-settings.tsx");
  assert.match(settings, /export const PICTURE_TYPES = \["image\/jpeg", "image\/png", "image\/webp", "image\/gif", "image\/avif"\] as const;/);
  assert.doesNotMatch(settings.match(/PICTURE_TYPES = \[[^\]]+\]/)[0], /svg/i, "never SVG");
  assert.match(settings, /accept=\{PICTURE_TYPES\.join\(","\)\}/, "the file picker offers only those");
  assert.match(settings, /export const PIXEL_LIMIT = 50_000_000;/);
  const order = ["await measure(file)", "width * height > PIXEL_LIMIT", "createImageBitmap(file"].map((step) => settings.indexOf(step));
  assert.ok(order.every((at) => at > 0) && order[0] < order[1] && order[1] < order[2], "measured and refused before the full decode");
});

test("7. no picture host is a wildcard, and the privacy notice lists the picture and Gravatar", () => {
  for (const host of PICTURE_HOSTS) {
    assert.doesNotMatch(host, /\*|^\.|\s|\//, host);
    assert.match(host, /^[a-z0-9-]+(\.[a-z0-9-]+)+$/, host);
  }
  assert.ok(PHOTO_HOSTS.every((host) => PICTURE_HOSTS.includes(host)));
  assert.doesNotMatch(contentSecurityPolicy(), /\*/, "no wildcard anywhere in the policy");
  const notice = read("docs/supabase-setup.md").slice(0, read("docs/supabase-setup.md").indexOf("## Steps"));
  assert.match(notice, /\| Your picture \| Only if the player chooses one/);
  assert.match(notice, /Gravatar keeps only the SHA-256 hash of the address, never the address/);
  assert.match(notice, /`paper-fu-picture-v1`/);
});

// The SQL itself, against a scratch Postgres (as tests/platform/supabase-policies.test.mjs does): PAPER_FU_TEST_POSTGRES names
// a psql connection to a superuser on a scratch cluster.
const target = process.env.PAPER_FU_TEST_POSTGRES;
test("4 (live). the grant is idempotent, keeps other metadata, and the undo removes only the Founder", { skip: target ? false : "set PAPER_FU_TEST_POSTGRES to run against a scratch Postgres" }, () => {
  const doc = read("docs/supabase-setup.md");
  const section = doc.slice(doc.indexOf("### 10. Founder"), doc.indexOf("## Security checklist"));
  const [grant, undo] = [...section.matchAll(/```sql\n([^`]+)```/g)].map((match) => match[1].trim());
  const ID = "11111111-1111-1111-1111-111111111111";
  const as = (sql, id = ID) => sql.replaceAll("00000000-0000-0000-0000-000000000000", id);
  const run = (sql, database = "paper_fu_founder_test") => execFileSync("psql", [`${target} dbname=${database}`, "-qAtX", "-v", "ON_ERROR_STOP=1"], { input: `${sql}\n`, encoding: "utf8" }).trim();
  run("drop database if exists paper_fu_founder_test; create database paper_fu_founder_test;", "postgres");
  try {
    run(`create schema auth; create table auth.users (id uuid primary key, email text, raw_app_meta_data jsonb);
      insert into auth.users values ('${ID}', 'owner@example.test', '{"provider": "google", "paper_fu_entitlements": ["tester"]}'), ('22222222-2222-2222-2222-222222222222', 'other@example.test', null);`);
    assert.equal(run(as(grant)), `${ID}|owner@example.test|["founder", "tester"]`, "merged, and the row is shown");
    assert.equal(run(as(grant)), `${ID}|owner@example.test|["founder", "tester"]`, "running it twice changes nothing");
    assert.equal(run(`select raw_app_meta_data ->> 'provider' from auth.users where id = '${ID}'`), "google", "other app_metadata kept");
    assert.equal(run(as(grant, "22222222-2222-2222-2222-222222222222")), "22222222-2222-2222-2222-222222222222|other@example.test|[\"founder\"]", "an account with no app_metadata yet");
    assert.equal(run(as(grant, "33333333-3333-3333-3333-333333333333")), "", "a wrong id changes nothing and shows no row");
    assert.equal(run(as(undo)), `${ID}|["tester"]`, "the undo leaves the other entitlement");
  } finally {
    run("drop database if exists paper_fu_founder_test;", "postgres");
  }
});
