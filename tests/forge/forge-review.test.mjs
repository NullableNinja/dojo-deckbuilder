// A new phone player's pass over the Card Forge (Dec 12): focus lands on each new screen's heading, a Gold Star spent
// is announced on screen, "Play a Quick Duel with it" goes straight to the player's own match, and no Forge text is
// smaller than 10 px on a phone. Presentation only: no rule, price or record changes.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { focusDropped, landFocus } from "../../app/ui/focus-landing.ts";
import { goldNotice } from "../../app/forge/forge-gold-notice.ts";
import { holdOffer, offerHeld, releaseOffer } from "../../app/learn/tour/offer-hold.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

/** A heading that records whether it was focused, and with which options. */
const heading = () => ({ focused: null, focus(options) { this.focused = options; } });

test("focus lands on the new screen's heading only when the page lost it, and only once the player has used the page", () => {
  const body = { tag: "body" };
  const field = { tag: "input" };
  assert.equal(focusDropped(null, body), true);
  assert.equal(focusDropped(body, body), true);
  assert.equal(focusDropped(field, body), false);

  const lost = heading();
  assert.equal(landFocus(lost, { activeElement: body, body }, true), true);
  assert.deepEqual(lost.focused, { preventScroll: true }, "the heading takes focus without scrolling the page");

  const kept = heading();
  assert.equal(landFocus(kept, { activeElement: field, body }, true), false, "a focus the player still has is never moved");
  assert.equal(kept.focused, null);

  const fresh = heading();
  assert.equal(landFocus(fresh, { activeElement: body, body }, false), false, "a fresh load keeps the browser's own start (Tab reaches the header)");
  assert.equal(landFocus(null, { activeElement: body, body }, true), false);
});

test("every Forge screen's heading can take focus, and the builder, the card, the home and the Gold Star screens land it", () => {
  const card = read("app/forge/forge-card-screen.tsx");
  assert.match(card, /<h1 id="forge-card-title" ref=\{title\} tabIndex=\{-1\}>/);
  assert.match(card, /useLandFocus\(title, \[entry\.uid\]\)/);
  const home = read("app/forge/forge-home.tsx");
  assert.match(home, /<h1 id="forge-title" ref=\{title\} tabIndex=\{-1\}>/);
  assert.match(home, /useLandFocus\(title\)/);
  const builder = read("app/forge/forge-builder.tsx");
  assert.match(builder, /first\.current = false; landFocus\(heading\.current\); return;/);
  const gold = read("app/forge/forge-gold-stars.tsx");
  assert.match(gold, /<h1 ref=\{heading\} tabIndex=\{-1\}>\{title\}<\/h1>/);
  assert.match(gold, /useLandFocus\(heading, \[title, at\]\)/);
  // The how-to hands focus back to one of these when it ends, never to <body> (where a tap on a removed button leaves it).
  assert.match(read("app/forge/forge-how-to.tsx"), /#forge-builder-title, #forge-card-title, #forge-title/);
  assert.match(read("app/learn/tour/spotlight-overlay.tsx"), /before\.current\?\.isConnected && !focusDropped\(before\.current, document\.body\)/);
});

test("a Gold Star spent shows a stamp; a refusal or a browser that would not keep it says why", () => {
  assert.deepEqual(goldNotice({ error: null }, "Backfist improved: Attack Power 3 → 4 on your copies. One Gold Star spent.", true),
    { kind: "stamp", title: "Gold Stars", message: "Backfist improved: Attack Power 3 → 4 on your copies. One Gold Star spent." });
  assert.deepEqual(goldNotice({ error: "You have no Gold Star to spend." }, "unused", true), { kind: "warning", title: "Nothing changed", message: "You have no Gold Star to spend." });
  const notKept = goldNotice({ error: null }, "unused", false);
  assert.equal(notKept.kind, "warning");
  assert.match(notKept.message, /nothing was spent/);
  // The page turns every notice into a toast (which also speaks it in the status region).
  const page = read("app/forge/card-forge-page.tsx");
  assert.match(page, /const goldReport = \(notice: GoldNotice\) => voice\.toast\(/);
  assert.match(page, /<ForgeImproveScreen report=\{goldReport\}/);
  assert.match(page, /<ForgeFighterScreen fighterId=\{route\.fighterId\} report=\{goldReport\}/);
});

test("Play a Quick Duel with it holds the first-match offer for that one visit, without filing it", () => {
  assert.equal(offerHeld("first-match"), false);
  holdOffer("first-match");
  assert.equal(offerHeld("first-match"), true);
  assert.equal(offerHeld("forge-first-card"), false, "a hold names one tour");
  releaseOffer("first-match");
  assert.equal(offerHeld("first-match"), false, "the Play page releases it when it closes, so the next visit offers it");
  const page = read("app/forge/card-forge-page.tsx");
  assert.match(page, /const playQuickDuel = \(\) => \{ holdOffer\(FIRST_MATCH_TOUR\.id\); navigate\(\{ page: "playtest" \}\); \};/);
  assert.match(page, /onPlay=\{playQuickDuel\}/);
  const offer = read("app/learn/tour/guided-tours.tsx");
  assert.match(offer, /useState\(\(\) => firstMatchOfferDue\(\) && !offerHeld\(FIRST_MATCH_TOUR\.id\)\)/);
  assert.match(offer, /useEffect\(\(\) => \(\) => releaseOffer\(FIRST_MATCH_TOUR\.id\), \[\]\)/);
});

test("no Forge text is set under 10 px, the slot and backdrop words included, and the sticky header never covers focus", () => {
  const css = read("app/forge/card-forge.css");
  const sizes = [...css.matchAll(/font(?:-size)?:[^;{}]*?(\d+(?:\.\d+)?)px/g)].map((match) => Number(match[1]));
  assert.ok(sizes.length > 50);
  assert.deepEqual(sizes.filter((size) => size < 10), []);
  // <small> would otherwise shrink these to the browser's "smaller" (about 9 px).
  assert.match(css, /\.forge-five-strip li > small \{ font-size: 11px;/);
  assert.match(css, /\.forge-swatches button small \{ font-size: 11px; \}/);
  assert.match(css, /html\[data-shows-forge-page\] \{ scroll-padding-top: 88px; \}/);
  // A phone sees its saved card and "Play a Quick Duel with it" on the first screen.
  const phone = css.slice(css.indexOf("@media (max-width: 600px) {"), css.indexOf("\n}\n", css.indexOf("@media (max-width: 600px) {")));
  assert.match(phone, /\.forge-card-frame \{ max-width: 180px; \}/);
});

test("the Forge Five strip reads each slot once to a screen reader", () => {
  const home = read("app/forge/forge-home.tsx");
  assert.match(home, /<small aria-hidden="true">Level \{level\}<\/small><span className="sr-only">Slot \{index \+ 1\} opens at Clearance Level \{level\}<\/span>/);
  assert.match(home, /<small aria-hidden="true">Open slot<\/small><span className="sr-only">Slot \{index \+ 1\} is open<\/span>/);
});
