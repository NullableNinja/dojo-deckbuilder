// What's new (docs/decisions/whats-new/README.md): content/whats-new.json validates (entries newest first, 1 to 3
// plain sentences each, a tryIt that is a real route), and the Field Agent card's dot clears once the sheet is opened,
// per save, coming back only when a newer entry is filed.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { entryKey, markWhatsNewSeen, WHATS_NEW, whatsNewProblems, whatsNewSeenRecord, whatsNewUnseen } from "../../app/platform/whats-new.ts";
import { movesWithPlayer } from "../../app/platform/save-manifest.ts";
import { parseRoute } from "../../app/shell/routing.ts";

const file = JSON.parse(readFileSync(new URL("../../content/whats-new.json", import.meta.url), "utf8"));
const memoryStore = () => { const map = new Map(); return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) }; };

test("content/whats-new.json validates", () => {
  assert.deepEqual(whatsNewProblems(file), []);
  assert.ok(WHATS_NEW.length > 0);
});

test("every Try it opens a real page, never the fallback", () => {
  for (const entry of WHATS_NEW.filter((each) => each.tryIt)) {
    const route = parseRoute(entry.tryIt);
    assert.ok(route.page !== "home" || entry.tryIt === "#home", `${entry.title}: ${entry.tryIt} is not a route`);
    assert.notEqual(route.page, "lab", "the Design Lab is internal and never linked from player-facing copy");
  }
});

test("the validator names what is wrong", () => {
  const good = { date: "2026-12-22", title: "A change", body: "One sentence." };
  assert.deepEqual(whatsNewProblems({ entries: [good] }), []);
  assert.deepEqual(whatsNewProblems({ entries: [] }), ["the file needs a non-empty entries list"]);
  assert.match(whatsNewProblems({ entries: [{ ...good, date: "Dec 22" }] }).join(), /YYYY-MM-DD/);
  assert.match(whatsNewProblems({ entries: [{ ...good, body: "One. Two. Three. Four." }] }).join(), /more than 3 sentences/);
  assert.match(whatsNewProblems({ entries: [{ ...good, tryIt: "https://example.com" }] }).join(), /route hash/);
  assert.match(whatsNewProblems({ entries: [{ ...good, extra: 1 }] }).join(), /unknown field "extra"/);
  assert.match(whatsNewProblems({ entries: [good, { ...good, date: "2026-12-23" }] }).join(), /newest first/);
});

test("the dot shows until the sheet is opened, then clears", () => {
  const store = memoryStore();
  assert.equal(whatsNewUnseen(WHATS_NEW, store), true);
  markWhatsNewSeen(WHATS_NEW, store);
  assert.equal(whatsNewUnseen(WHATS_NEW, store), false);
  assert.equal(whatsNewSeenRecord.read(store), entryKey(WHATS_NEW[0]));
});

test("a newer entry brings the dot back, even on the same day", () => {
  const store = memoryStore();
  markWhatsNewSeen(WHATS_NEW, store);
  const sameDay = [{ ...WHATS_NEW[0], title: "Another change today" }, ...WHATS_NEW];
  assert.equal(whatsNewUnseen(sameDay, store), true);
  assert.equal(whatsNewUnseen([], store), false, "nothing filed: no dot");
});

test("the mark is per save: it moves with the account slot", () => {
  assert.equal(movesWithPlayer("paper-fu-whats-new-seen-v1"), true);
});
