// The Wardrobe is a place (the owner, Dec 12: "I don't know how to access the wardrobe ... it's buried and search
// doesn't find it"): its own address, a Desk tile in Collect, a search result that opens it, and a door on the ID card.
// It opens with the Collection, so it stays out of view while the Collection is closed (the hidden-modes rule).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parseRoute, serializeRoute } from "../../app/shell/routing.ts";
import { PLACES, placeById, placeIsHere, placeRoute } from "../../app/shell/site-navigation.ts";
import { drawerContent, sealedResult } from "../../app/shell/desk-drawers.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const wardrobe = placeById("wardrobe");
const collectionOpenAt = (open) => (place) => (place.mode === "collection" && !open ? { level: 2 } : null);

test("the Wardrobe has an address of its own: #wardrobe lands on #collection/wardrobe", () => {
  assert.deepEqual(parseRoute("#wardrobe"), { page: "collection", tab: "wardrobe" });
  assert.equal(serializeRoute(placeRoute(wardrobe)), "#collection/wardrobe");
  assert.match(read("app/shell/routing.ts"), /const SHORT_HASH = \/\^#\\\/\*wardrobe\\\/\*\$\/i;/, "the bar is rewritten to the full address");
});

test("it is a Collect tile and a search place, found by the words players use", () => {
  assert.equal(wardrobe.drawer, "collect");
  assert.equal(wardrobe.mode, "collection", "it opens with the Collection");
  for (const word of ["cosmetics", "card back", "mat frame", "title"]) assert.ok(wardrobe.aliases.includes(word), word);
  assert.ok(drawerContent("collect", collectionOpenAt(true)).open.some((place) => place.id === "wardrobe"));
  const search = read("app/shell/search.ts");
  assert.match(search, /SITE_PLACES\.filter\(\(place\) => place\.page !== "home" && place\.page !== "search"\)/, "every place (the Wardrobe too) is a search result");
});

test("while the Collection is closed the Wardrobe is out of view everywhere", () => {
  assert.ok(!drawerContent("collect", collectionOpenAt(false)).open.some((place) => place.id === "wardrobe"));
  assert.equal(sealedResult({ type: "place", title: "Wardrobe", route: { page: "collection" } }, collectionOpenAt(false)), true);
  assert.equal(sealedResult({ type: "place", title: "Wardrobe", route: { page: "collection" } }, collectionOpenAt(true)), false);
  assert.match(read("app/shell/companion-app.tsx"), /onWardrobe=\{hidden\(modeAccessNow\.forMode\("collection"\)\) \? undefined : \(\) => goRoute\(\{ page: "collection", tab: "wardrobe" \}\)\}/, "the ID card's door appears only once it is open");
});

test("\"You are here\" names the Wardrobe on its tab and the Collection on its others", () => {
  const collection = placeById("collection");
  assert.equal(placeIsHere(wardrobe, { page: "collection", tab: "wardrobe" }), true);
  assert.equal(placeIsHere(collection, { page: "collection", tab: "wardrobe" }), false);
  assert.equal(placeIsHere(collection, { page: "collection" }), true);
  assert.equal(placeIsHere(collection, { page: "collection", tab: "record" }), true);
  assert.equal(placeIsHere(wardrobe, { page: "collection" }), false);
  assert.equal(placeIsHere(placeById("playtest"), { page: "playtest" }), true);
  assert.equal(placeIsHere(placeById("boss-blitz"), { page: "playtest" }), false, "Quick Duel alone on Play");
  assert.equal(PLACES.filter((place) => placeIsHere(place, { page: "collection", tab: "wardrobe" })).length, 1);
});
