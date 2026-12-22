// Keeping a save safe on this device (app/platform/save-safety.ts; docs/qa/save-portability-2026-12-22.md): the browser is
// asked once to keep storage and its answer recorded; Saves says when this device last made a backup; and a player with
// no cloud copy and 7+ days of play since their last backup sees a "Back up" badge on the Field Agent card's Saves
// button, quieted for 7 days by a tap. (Save safety across loads and syncs: tests/platform/save-safety.test.mjs.)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { resetSaveBackends, setSaveBackend } from "../../app/platform/save-store.ts";
import { askToKeepStorage, backupDue, lastBackupWords, markBackedUp, notePlayDays, playDaysSince, QUIET_DAYS, quietBackupBadge, saveSafety } from "../../app/platform/save-safety.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
function memoryStorage() {
  const map = new Map();
  return { get length() { return map.size; }, key: (index) => [...map.keys()][index] ?? null, getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
}
/** A fresh device: one storage for the test (the backend is asked for it on every read and write). */
const freshDevice = () => { const device = memoryStorage(); setSaveBackend("local", () => device); };
test.beforeEach(freshDevice);
test.afterEach(() => resetSaveBackends());

/** A fake navigator.storage that counts its requests. */
function storageManager({ persisted = false, grants = true, throws = false } = {}) {
  const calls = { persist: 0 };
  return { calls, persisted: async () => persisted, persist: async () => { calls.persist += 1; if (throws) throw new Error("no"); return grants; } };
}

test("the browser is asked once to keep storage; its answer is recorded and never asked for again", async () => {
  const manager = storageManager();
  assert.equal(await askToKeepStorage(manager), "granted");
  assert.equal(saveSafety().persist, "granted");
  assert.equal(await askToKeepStorage(manager), "granted");
  assert.equal(manager.calls.persist, 1, "never asked twice");
});

test("a refusal, a browser without the request, a throw, and storage already kept", async () => {
  assert.equal(await askToKeepStorage(storageManager({ grants: false })), "denied");
  const again = storageManager();
  assert.equal(await askToKeepStorage(again), "denied", "a refusal is remembered: no prompt again");
  assert.equal(again.calls.persist, 0);
  freshDevice();
  assert.equal(await askToKeepStorage(undefined), "unsupported");
  freshDevice();
  assert.equal(await askToKeepStorage(storageManager({ throws: true })), "denied", "never throws");
  freshDevice();
  const kept = storageManager({ persisted: true });
  assert.equal(await askToKeepStorage(kept), "granted");
  assert.equal(kept.calls.persist, 0, "already kept: no request");
});

test("Saves says when this device last made a backup", () => {
  assert.equal(lastBackupWords(null), "Not backed up yet");
  assert.equal(lastBackupWords("not a date"), "Not backed up yet");
  assert.match(lastBackupWords("2026-12-20T10:00:00.000Z", "en-GB"), /^Last backed up: 20 Dec 2026$/);
  markBackedUp(new Date("2026-12-21T09:00:00Z"));
  assert.equal(saveSafety().lastBackupAt, "2026-12-21T09:00:00.000Z");
});

const playedOn = (days) => days.map((day, index) => ({ at: `2026-12-${String(day).padStart(2, "0")}T1${index % 10}:00:00.000Z` }));

test("days of play count distinct local days with a filed result after the last backup", () => {
  // One local day, early morning and late evening, whatever this machine's time zone: in UTC-6 (Chicago) the evening
  // falls on the next UTC date, and it still counts as the same day of play.
  const morning = new Date(2026, 11, 4, 0, 30).toISOString(), evening = new Date(2026, 11, 4, 23, 30).toISOString();
  assert.equal(playDaysSince([{ at: morning }, { at: evening }], null), 1, "one local day");
  assert.equal(playDaysSince(playedOn([1, 1, 2, 3]), null), 3);
  assert.equal(playDaysSince(playedOn([1, 2, 3, 4]), "2026-12-02T23:00:00.000Z"), 2, "only after the backup");
  assert.equal(playDaysSince([{ at: null }, {}], null), 0);
});

test("the badge: no cloud copy and 7 days of play since the last backup; a tap quiets it for 7 days", () => {
  const seven = playedOn([1, 2, 3, 4, 5, 6, 7]);
  const today = 20_000;
  assert.equal(backupDue({ cloudCopy: false, receipts: playedOn([1, 2, 3, 4, 5, 6]), today }), false, "6 days: not yet");
  assert.equal(backupDue({ cloudCopy: false, receipts: seven, today }), true, "7 days with no backup");
  assert.equal(backupDue({ cloudCopy: true, receipts: seven, today }), false, "a signed-in player has the cloud copy");
  quietBackupBadge(today);
  assert.equal(backupDue({ cloudCopy: false, receipts: seven, today }), false, "tapped: quiet");
  assert.equal(backupDue({ cloudCopy: false, receipts: seven, today: today + QUIET_DAYS - 1 }), false, "all week");
  assert.equal(backupDue({ cloudCopy: false, receipts: seven, today: today + QUIET_DAYS }), true, "back after the week");
  markBackedUp(new Date("2026-12-08T00:00:00Z"));
  assert.equal(backupDue({ cloudCopy: false, receipts: seven, today: today + QUIET_DAYS }), false, "a backup resets the count");
});

test("a busy week: more than 100 results over 7 days still counts all 7 days (the career keeps only 100 receipts)", () => {
  const today = 30_000;
  let receipts = [];
  for (let day = 1; day <= 7; day += 1) {
    // 20 results a day, the career's rolling window of its latest 100, and the card seeing the career as they arrive.
    for (let match = 0; match < 20; match += 1) receipts = [...receipts, { at: new Date(2026, 11, day, 9, match).toISOString() }].slice(-100);
    notePlayDays(receipts);
  }
  assert.equal(playDaysSince(receipts, null), 5, "the receipts alone have lost two days");
  assert.equal(saveSafety().playDays.length, 7, "the record kept them (never more than 7)");
  assert.equal(backupDue({ cloudCopy: false, receipts, today }), true, "so the badge is due");
  notePlayDays([...receipts, { at: new Date(2026, 11, 8, 9).toISOString() }]);
  assert.equal(saveSafety().playDays.length, 7, "still at most 7 days kept");
  markBackedUp(new Date(2026, 11, 8, 12));
  assert.deepEqual(saveSafety().playDays, [], "a backup clears them");
  assert.equal(backupDue({ cloudCopy: false, receipts, today }), false);
});

test("the card wires the badge and the request; Saves marks every backup and shows the line", () => {
  const card = read("app/platform/agent-card.tsx");
  assert.match(card, /cloudCopy: props\.account === "in" \|\| props\.account === "attention"/);
  assert.match(card, /const openSaves = \(\) => \{ if \(remind\) quietBackupBadge\(today\); props\.onSaves\(\); \};/);
  assert.match(card, /\{remind && <em className="agent-card-due">Back up<\/em>\}/, "the badge is inside the Saves button: its words are the button's");
  assert.match(card, /useEffect\(\(\) => \{ if \(filedOnce\) void askToKeepStorage\(\); \}, \[filedOnce\]\);/);
  assert.match(card, /useEffect\(\(\) => \{ if \(props\.career\) notePlayDays\(props\.career\.receipts\); \}, \[lastFiled\]\);/, "days are kept as results arrive");
  const css = read("app/platform/agent-card.css");
  assert.match(css, /\.agent-card-quick \.agent-card-due \{[^}]*color: var\(--pf-ink\); background: var\(--pf-brass-soft\);[^}]*font: 700 12px/, "tokens only, 12px text");
  const save = read("app/platform/profile-save.tsx");
  assert.match(save, /link\.click\(\);\n  onBackedUp\(\);/, "a download is a backup");
  assert.match(save, /await navigator\.share\(\{ files: \[file\], title: "Dojo Deckbuilder save" \}\); onBackedUp\(\);/, "a share that went through is a backup");
  assert.match(save, /setCode\(next\);\n      backedUp\(\);/, "a transfer code (with its QR and link) is a backup");
  assert.match(save, /<p className="save-last-backup">\{lastBackupWords\(lastBackup\)\}<\/p>/);
});
