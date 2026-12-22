// Supporting the game (app/platform/support.ts, app/platform/support-links.tsx; the owner, Dec 12: "Buy me a coffee ... easily stumbled
// across"). Only a buymeacoffee.com page is used; while none is set every entry is hidden. The owner's page
// (Dec 12) is https://buymeacoffee.com/nullableninja, so every entry shows. Plain links, no script,
// no tracking, no policy change. The Home slip is gentle: never the first visit, after a few matches, once a fortnight.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { COFFEE_AFTER_MATCHES, COFFEE_GAP_DAYS, SUPPORT_URL, coffeeSlipDue, coffeeUrl, parseCoffeeRecord } from "../../app/platform/support.ts";
import { recordSpec } from "../../app/platform/save-manifest.ts";
import { contentSecurityPolicy } from "../../scripts/lib/app-shell.mjs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const DAY = 86_400_000;

test("only a Buy Me a Coffee page counts; anything else (or nothing) hides every entry", () => {
  assert.equal(coffeeUrl("https://buymeacoffee.com/paperfu"), "https://buymeacoffee.com/paperfu");
  assert.equal(coffeeUrl("https://www.buymeacoffee.com/paper_fu/"), "https://buymeacoffee.com/paper_fu");
  for (const bad of ["", "   ", null, 42, "http://buymeacoffee.com/paperfu", "https://buymeacoffee.com/", "https://buymeacoffee.com/a/b", "https://buymeacoffee.com.evil.example/paperfu", "https://evil.example/buymeacoffee.com/paperfu", "https://buymeacoffee.com/paperfu?ref=x", "https://buymeacoffee.com/paperfu#x", "https://user@buymeacoffee.com/paperfu", "javascript:alert(1)", "https://ko-fi.com/paperfu"]) {
    assert.equal(coffeeUrl(bad), null, String(bad));
  }
  const json = JSON.parse(read("content/support.json"));
  assert.equal(SUPPORT_URL, coffeeUrl(json.buyMeACoffeeUrl), "the build reads content/support.json");
  assert.equal(SUPPORT_URL, "https://buymeacoffee.com/nullableninja", "the owner's page (Dec 12): every entry shows");
});

test("every entry is gated on the support page: the Desk, the ID card, the Field Manual, Home and search", () => {
  const links = read("app/platform/support-links.tsx");
  assert.match(links, /export function CoffeeLink\([^)]*\) \{\n  if \(!SUPPORT_URL\) return null;/, "the link (Desk, ID card, Field Manual) draws nothing without a page");
  assert.match(links, /if \(!SUPPORT_URL\) return;/);
  assert.match(links, /if \(!shown \|\| !SUPPORT_URL\) return null;/, "the Home slip too");
  assert.match(read("app/shell/desk.tsx"), /\{!searching && <CoffeeLink variant="desk" \/>\}/, "a permanent row at the foot of the Desk");
  assert.match(read("app/shell/companion-app.tsx"), /<InstallAppRow \/><CoffeeLink variant="card" \/>/, "a small line on the ID card");
  assert.match(read("app/shell/companion-app.tsx"), /<CoffeeSlip \/>/);
  assert.match(read("app/learn/field-manual-page.tsx"), /function AboutTheDojo\(\) \{\n  if \(!SUPPORT_URL\) return null;\n  return <aside className="manual-about"/, "the Field Manual's About note");
  const search = read("app/shell/search.ts");
  assert.match(search, /\.\.\.\(SUPPORT_URL \? \[\{ title: "Buy the dojo a coffee"/);
  for (const word of ["coffee", "support", "donate"]) assert.match(search.slice(search.indexOf("Buy the dojo a coffee")), new RegExp(`"${word}"`), word);
});

test("plain links: a new tab with no opener or referrer; no widget, script or tracking; no policy change", () => {
  const links = read("app/platform/support-links.tsx");
  const anchors = links.match(/<a [^>]*href=\{SUPPORT_URL\}[^>]*>/g);
  assert.equal(anchors.length, 2);
  for (const anchor of anchors) assert.match(anchor, /target="_blank" rel="noopener noreferrer"/);
  assert.doesNotMatch(links, /<script|<iframe|createElement\("script"\)|fetch\(|sendBeacon/);
  assert.doesNotMatch(contentSecurityPolicy(), /buymeacoffee/, "nothing loads from the coffee site");
  assert.doesNotMatch(read("index.html"), /buymeacoffee/);
});

test("the Home slip: never in the first visit, only after a few matches, at most once every 14 days", () => {
  const url = "https://buymeacoffee.com/paperfu";
  const now = 100 * DAY;
  const seenBefore = { firstSeen: now - 3 * DAY, lastShown: null };
  const due = (overrides) => coffeeSlipDue({ url, record: seenBefore, visitStart: now - 60_000, finishedMatches: COFFEE_AFTER_MATCHES, now, ...overrides });
  assert.equal(due({}), true);
  assert.equal(due({ url: null }), false, "no support page");
  assert.equal(due({ record: null }), false, "a profile seen for the first time now");
  assert.equal(due({ record: { firstSeen: now - 30_000, lastShown: null } }), false, "first seen in this very visit");
  assert.equal(due({ finishedMatches: COFFEE_AFTER_MATCHES - 1 }), false, "not before a few finished matches");
  assert.equal(due({ record: { ...seenBefore, lastShown: now - (COFFEE_GAP_DAYS - 1) * DAY } }), false, "13 days after it showed");
  assert.equal(due({ record: { ...seenBefore, lastShown: now - COFFEE_GAP_DAYS * DAY } }), true, "14 days after");
  assert.equal(parseCoffeeRecord("{oops"), null);
  assert.deepEqual(parseCoffeeRecord('{"firstSeen":5}'), { firstSeen: 5, lastShown: null });
  const links = read("app/platform/support-links.tsx");
  assert.match(links, /writeCoffee\(\{ \.\.\.record, lastShown: now \}\); \/\/ shown once/, "showing it counts, so it never comes back the same fortnight");
  assert.match(links, /onClick=\{\(\) => setShown\(false\)\}>Not now<\/button>/, "one tap puts it away");
  assert.match(read("app/shell/companion-app.tsx").slice(read("app/shell/companion-app.tsx").indexOf("function HomeView")), /<CoffeeSlip \/>/, "on Home, never on the mat or the result page");
});

test("its memory is a device record and a visit record, both listed", () => {
  assert.equal(recordSpec("paper-fu-coffee-v1")?.policy, "device");
  assert.ok(recordSpec("coffee-visit-start", "visit"));
  assert.ok(JSON.parse(read("tests/fixtures/shipped-save-records.json")).local.includes("paper-fu-coffee-v1"));
});
