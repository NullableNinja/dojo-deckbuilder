// The player's newest choice wins (decision 307): the owner filed "NullableNinja", a new avatar and an accent, and the
// next page change wrote the profile read at page load back over them, with a fresh change time that also won the
// cloud merge on his other device. These tests hold the rules that stop that, at every layer:
//   - the shell keeps no copy of the profile or the theme and files a choice only from its handler, never an effect,
//   - writing the text a record already holds is not a change (no new change time, no notice),
//   - "Match this device" is stored as a choice, so it syncs instead of losing to the cloud's old theme,
//   - a tie between two copies with no change time goes to the cloud's copy, so devices settle on one,
//   - a record that arrives from the cloud (or another tab) reaches the page that shows it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
import { applyRecords, onSaveChange, readStamps, resetSaveBackends, saveKey, saveStorage, setSaveBackend, setSaveClock } from "../../app/platform/save-store.ts";
import { cloudSaveOf, mergeSaves, syncOnce } from "../../app/platform/cloud-sync.ts";
import { migrateThemeChoice, saveThemeChoice, storedThemeChoice, THEME_STORAGE_KEY, themeChoiceOf } from "../../app/platform/theme-choice.ts";
import { readWatched, watchRecord, writeWatched } from "../../app/result/watched-record.ts";

// app/platform/user-preferences.ts reaches the avatar pictures (.webp) and imports without extensions, as Vite allows: stub the
// pictures and resolve the bare names, so Node can run the real profile module.
register(`data:text/javascript,${encodeURIComponent(`
  export async function resolve(specifier, context, next) {
    if (/^\\.\\.?\\//.test(specifier) && !/\\.[a-z0-9]+$/i.test(specifier)) {
      try { return await next(specifier + ".ts", context); } catch { /* not a .ts module */ }
    }
    return next(specifier, context);
  }
  export async function load(url, context, next) {
    if (/\\.(webp|png|jpe?g|svg|gif)$/i.test(url)) return { format: "module", source: "export default " + JSON.stringify(url), shortCircuit: true };
    return next(url, context);
  }
`)}`);
globalThis.window ??= { addEventListener() {}, removeEventListener() {} };
const { presentationOf, readUserPreferences, readUserProfileText, settleUserProfile, updateUserPreferences, USER_PREFERENCES_STORAGE_KEY, watchUserProfile } = await import("../../app/platform/user-preferences.ts");

function fakeStorage(entries = {}) {
  const data = new Map(Object.entries(entries));
  return { get length() { return data.size; }, key: (index) => [...data.keys()][index] ?? null, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => { data.set(key, String(value)); }, removeItem: (key) => { data.delete(key); }, data };
}
function withDevice(entries = {}) {
  const device = fakeStorage(entries);
  setSaveBackend("local", () => device);
  return device;
}
let minute = 0;
const tick = () => { minute += 1; setSaveClock(() => new Date(Date.UTC(2026, 11, 12, 5, minute))); };
test.beforeEach(() => { minute = 0; tick(); });
test.afterEach(() => { resetSaveBackends(); setSaveClock(() => new Date()); });

const PROFILE = "paper-fu-user-profile-v1";
const profileOf = (device) => JSON.parse(device.getItem(USER_PREFERENCES_STORAGE_KEY));

/** The shell's source with the bodies of its effects, to check what they do. */
function effectBodies(source) {
  const bodies = [];
  for (const match of source.matchAll(/useEffect\(\(\) =>/g)) {
    let depth = 0, index = source.indexOf("(", match.index), start = index;
    for (; index < source.length; index += 1) {
      if (source[index] === "(") depth += 1;
      else if (source[index] === ")" && --depth === 0) break;
    }
    bodies.push(source.slice(start, index + 1));
  }
  return bodies;
}

test("the shell keeps no copy of the profile or theme, and never files a choice from an effect", () => {
  const app = readFileSync(new URL("../../app/shell/companion-app.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(app, /useState<PresentationPreferences>\(\(\) => readUserPreferences\(\)\)/, "a whole profile kept as presentation state carries the load-time name, avatar and accent");
  assert.doesNotMatch(app, /useState<(AccentKey|AvatarKey|AvatarPicture|ThemeChoice)>/, "the accent, avatar, picture and theme are read from storage, not kept");
  assert.match(app, /useSyncExternalStore\(watchUserProfile, readUserProfileText/);
  assert.match(app, /useSyncExternalStore\(watchThemeChoice, storedThemeChoice/);
  const bodies = effectBodies(app);
  assert.ok(bodies.length > 10, "the effects were found");
  for (const body of bodies) {
    assert.doesNotMatch(body, /updateUserPreferences|writeUserPreferences|saveThemeChoice/, `an effect files a choice:\n${body.slice(0, 200)}`);
  }
  for (const handler of ["onAccentChange", "onAvatarChange"]) {
    assert.match(app, new RegExp(`${handler}=\\{\\([^)]*\\) => \\{ updateUserPreferences\\(\\{ (accent|avatar): next \\}\\)`), `${handler} files the choice itself`);
  }
  assert.match(app, /onPictureChange=\{\(next: AvatarPicture\) => \{ pictureStore\.set\(next\)/, "the picture is filed by its handler, in its own record");
});

test("filing a name, avatar and accent survives a later presentation change and a fresh read", () => {
  const device = withDevice();
  settleUserProfile();
  const atLoad = readUserPreferences();
  assert.equal(atLoad.nameSource, "generated");
  tick();
  updateUserPreferences({ displayName: "NullableNinja", nameSource: "custom", agentSeed: atLoad.agentSeed });
  updateUserPreferences({ avatar: "ink-fist" });
  updateUserPreferences({ accent: "plum" });
  const filedAt = readStamps(device)[PROFILE];
  tick();
  // What the shell writes when a presentation choice changes: only those fields, never the profile read at load.
  const presentation = presentationOf(atLoad);
  assert.deepEqual(Object.keys(presentation).sort(), ["density", "displayFace", "effectIntensity", "reducedMotion", "toastDuration"]);
  updateUserPreferences(presentation);
  const stored = profileOf(device);
  assert.equal(stored.displayName, "NullableNinja");
  assert.equal(stored.nameSource, "custom");
  assert.equal(stored.avatar, "ink-fist");
  assert.equal(stored.accent, "plum");
  assert.equal(readStamps(device)[PROFILE], filedAt, "an unchanged profile keeps the change time of the player's last choice");
  assert.equal(readUserPreferences().displayName, "NullableNinja", "the next page load reads the filed name");
});

test("writing the text a record already holds is not a change: no new change time, no notice", () => {
  const device = withDevice();
  saveStorage.setItem(saveKey("paper-fu-sound-v1"), "{\"volume\":3}");
  const first = readStamps(device)["paper-fu-sound-v1"];
  tick();
  const heard = [];
  const stop = onSaveChange((change) => heard.push(change.name));
  saveStorage.setItem(saveKey("paper-fu-sound-v1"), "{\"volume\":3}");
  assert.equal(readStamps(device)["paper-fu-sound-v1"], first, "a page saving what it loaded must not read as newer than another device's choice");
  assert.deepEqual(heard, []);
  saveStorage.setItem(saveKey("paper-fu-sound-v1"), "{\"volume\":4}");
  stop();
  assert.notEqual(readStamps(device)["paper-fu-sound-v1"], first);
  assert.deepEqual(heard, ["paper-fu-sound-v1"]);
});

test("an older profile written again on the phone does not beat the name filed on the desktop", async () => {
  const cloud = { row: null };
  const backend = { async load() { return cloud.row && structuredClone(cloud.row); }, async store(save, expected) { if ((cloud.row?.revision ?? 0) !== expected) return { ok: false, reason: "conflict" }; cloud.row = { save: structuredClone(save), revision: expected + 1, updatedAt: "" }; return { ok: true, row: structuredClone(cloud.row) }; } };
  const deviceOf = (storage) => ({ read: () => ({ records: Object.fromEntries([...storage.data].filter(([key]) => key.startsWith("paper-fu:")).map(([key, value]) => [key.slice("paper-fu:".length), value])), stamps: readStamps(storage) }), apply: (records, stamps) => applyRecords(records, stamps) });
  // The phone filed its generated profile long ago.
  const phone = withDevice();
  saveStorage.setItem(USER_PREFERENCES_STORAGE_KEY, JSON.stringify({ displayName: "Indigo Tonfa", nameSource: "generated", agentSeed: 9318, avatar: "honorable-trash-panda" }));
  const phoneProfile = phone.getItem(USER_PREFERENCES_STORAGE_KEY);
  // The desktop files NullableNinja later and syncs.
  tick();
  const desktop = withDevice();
  saveStorage.setItem(USER_PREFERENCES_STORAGE_KEY, JSON.stringify({ displayName: "NullableNinja", nameSource: "custom", agentSeed: 9318, avatar: "ink-fist" }));
  await syncOnce(backend, deviceOf(desktop));
  // The phone opens a page that saves the profile it loaded, unchanged, then syncs.
  tick();
  setSaveBackend("local", () => phone);
  saveStorage.setItem(USER_PREFERENCES_STORAGE_KEY, phoneProfile);
  await syncOnce(backend, deviceOf(phone));
  assert.equal(JSON.parse(phone.getItem(USER_PREFERENCES_STORAGE_KEY)).displayName, "NullableNinja", "the newer filing reaches the phone");
  assert.equal(JSON.parse(cloud.row.save.keys[PROFILE]).displayName, "NullableNinja", "and stays in the cloud");
});

test("Match this device is stored as a choice, so a newer one beats the cloud's old theme", () => {
  const device = withDevice({ [THEME_STORAGE_KEY]: "dark" });
  tick();
  saveThemeChoice("system");
  assert.equal(device.getItem(THEME_STORAGE_KEY), "system");
  assert.equal(storedThemeChoice(), "system");
  const local = cloudSaveOf({ "paper-fu-theme": "system" }, readStamps(device));
  const remote = cloudSaveOf({ "paper-fu-theme": "dark" }, { "paper-fu-theme": "2026-12-01T00:00:00Z" });
  assert.equal(mergeSaves(local, remote).keys["paper-fu-theme"], "system");
  assert.equal(themeChoiceOf("system"), "system");
  assert.equal(themeChoiceOf(null), "system");
  assert.equal(themeChoiceOf("sepia"), "system");
  assert.equal(migrateThemeChoice(fakeStorage({ [THEME_STORAGE_KEY]: "system", "paper-fu-theme": "dark" })), "system", "a stored device choice is newer than the pre-Dec-3 record");
});

test("a tie between two copies with no change time goes to the cloud's copy, so both devices settle on it", () => {
  const phone = cloudSaveOf({ [PROFILE]: "phone" }, {});
  const desktop = cloudSaveOf({ [PROFILE]: "desktop" }, {});
  const afterDesktop = mergeSaves(desktop, phone);
  assert.equal(afterDesktop.keys[PROFILE], "phone");
  assert.equal(mergeSaves(phone, afterDesktop).keys[PROFILE], "phone");
});

test("a profile that arrives from the cloud reaches the page showing it", () => {
  withDevice();
  settleUserProfile();
  let heard = 0;
  const stop = watchUserProfile(() => { heard += 1; });
  const arrived = JSON.stringify({ ...readUserPreferences(), displayName: "NullableNinja", nameSource: "custom" });
  applyRecords({ [PROFILE]: arrived }, { [PROFILE]: "2026-12-12T06:00:00Z" });
  stop();
  assert.equal(heard, 1);
  assert.equal(readUserProfileText(), arrived);
  applyRecords({ [PROFILE]: "{}" });
  assert.equal(heard, 1, "unsubscribed");
});

test("back to the built-in avatar is stored as a choice, so it beats the cloud's older picture", async () => {
  const device = withDevice({ [saveKey("paper-fu-picture-v1")]: JSON.stringify({ source: "sign-in" }) });
  const { pictureStore } = await import("../../app/platform/picture-store.ts");
  tick();
  pictureStore.set({ source: "built-in" });
  assert.equal(device.getItem(saveKey("paper-fu-picture-v1")), JSON.stringify({ source: "built-in" }), "stored, not removed: a sync never removes a record");
  const local = cloudSaveOf({ "paper-fu-picture-v1": device.getItem(saveKey("paper-fu-picture-v1")) }, readStamps(device));
  const remote = cloudSaveOf({ "paper-fu-picture-v1": JSON.stringify({ source: "sign-in" }) }, { "paper-fu-picture-v1": "2026-12-01T00:00:00Z" });
  assert.equal(JSON.parse(mergeSaves(local, remote).keys["paper-fu-picture-v1"]).source, "built-in");
});

test("a choice the browser refuses to store is held for the visit, and the watchers hear it", () => {
  setSaveBackend("local", () => null);
  const key = saveKey("paper-fu-theme");
  let heard = 0;
  const stop = watchRecord(key, () => { heard += 1; });
  writeWatched(key, "dark");
  stop();
  assert.equal(heard, 1);
  assert.equal(readWatched(key), "dark");
  withDevice();
  writeWatched(key, "light");
  assert.equal(readWatched(key), "light", "a stored write replaces the held one");
});
