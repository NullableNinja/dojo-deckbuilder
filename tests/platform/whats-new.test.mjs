// What's new (docs/decisions/whats-new/README.md): content/whats-new.json validates (entries newest first, 1 to 3
// plain sentences each, the merged pull requests each describes, a tryIt that is a real route; that the pull requests
// are merged is `npm run whats-new:check`, online), and the Field Agent card's dot clears once the sheet is opened,
// per save (on the badge and the row together), coming back only when a newer entry is filed.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { WHATS_NEW, whatsNewProblems } from "../../app/platform/whats-new.ts";
import { entryKey, newestKey } from "../../app/platform/whats-new-key.ts";
import { markSeenThrough, subscribeWhatsNewSeen, unseenSince, whatsNewSeenRecord } from "../../app/platform/whats-new-seen.ts";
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
  const good = { date: "2026-12-22", title: "A change", body: "One sentence.", prs: [1] };
  assert.deepEqual(whatsNewProblems({ entries: [good] }), []);
  assert.deepEqual(whatsNewProblems({ entries: [] }), ["the file needs a non-empty entries list"]);
  assert.match(whatsNewProblems({ entries: [{ ...good, date: "Dec 22" }] }).join(), /YYYY-MM-DD/);
  assert.match(whatsNewProblems({ entries: [{ ...good, body: "One. Two. Three. Four." }] }).join(), /more than 3 sentences/);
  assert.match(whatsNewProblems({ entries: [{ ...good, tryIt: "https://example.com" }] }).join(), /route hash/);
  assert.match(whatsNewProblems({ entries: [{ ...good, extra: 1 }] }).join(), /unknown field "extra"/);
  for (const prs of [undefined, [], [0], [1, 1], ["12"]]) assert.match(whatsNewProblems({ entries: [{ ...good, prs }] }).join(), /needs prs/, `prs ${JSON.stringify(prs)}`);
  assert.match(whatsNewProblems({ entries: [good, { ...good, date: "2026-12-23" }] }).join(), /newest first/);
});

test("the dot shows until the sheet is opened, then clears, and tells every dot", () => {
  const store = memoryStore();
  const newest = newestKey(WHATS_NEW);
  assert.equal(newest, entryKey(WHATS_NEW[0]));
  assert.equal(unseenSince(newest, store), true);
  let told = 0;
  const stop = subscribeWhatsNewSeen(() => { told += 1; });
  markSeenThrough(newest, store);
  stop();
  assert.equal(unseenSince(newest, store), false);
  assert.equal(told, 1, "the badge and the row hear it once");
  assert.equal(whatsNewSeenRecord.read(store), newest);
});

test("a newer entry brings the dot back, even on the same day", () => {
  const store = memoryStore();
  markSeenThrough(newestKey(WHATS_NEW), store);
  assert.equal(unseenSince(newestKey([{ ...WHATS_NEW[0], title: "Another change today" }, ...WHATS_NEW]), store), true);
  assert.equal(unseenSince(newestKey([]), store), false, "nothing filed: no dot");
});

test("the shell reads the newest key from the build, never the entries", () => {
  const config = readFileSync(new URL("../../vite.config.ts", import.meta.url), "utf8");
  assert.match(config, /JSON\.stringify\(newestKey\(entries\)\)/, "the build names the newest entry with the app's own newestKey");
  const shellSide = ["agent-badge-button.tsx", "use-whats-new-dot.ts", "whats-new-seen.ts", "agent-card.tsx"]
    .map((name) => readFileSync(new URL(`../../app/platform/${name}`, import.meta.url), "utf8"));
  for (const source of shellSide) assert.doesNotMatch(source, /from "[^"]*(whats-new\.json|\/whats-new\.ts)"/);
});

test("the mark is per save: it moves with the account slot", () => {
  assert.equal(movesWithPlayer("paper-fu-whats-new-seen-v1"), true);
});
