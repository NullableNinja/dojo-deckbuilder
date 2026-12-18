// The Card Forge's short share link (app/forge/forge-code.ts) and its routes: designs round-trip through the byte codec,
// links stay under 200 characters or drop only the flavor, and old full links still open.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { blankDesign, cleanDesign, DESIGN_CODE_LIMIT, effectsFor, encodeDesign, FORGE_KINDS, FORGE_MENU, randomName } from "../../app/forge/card-forge.ts";
import { decodeShared, LINK_BUDGET, shortCode, SHORT_PREFIX } from "../../app/forge/forge-code.ts";
import { parseRoute, serializeRoute } from "../../app/shell/routing.ts";

const words = JSON.parse(readFileSync(new URL("../../content/forge-code-words.json", import.meta.url), "utf8"));
/** A Pages-sized prefix: the link a player copies is this plus the code. */
const PREFIX = "https://paper-fu-agent.github.io/dojo-deckbuilder/#forge/";
const CAST = ["alice", "bob", "dummy", "form"];
const PROPS = readdirSync(new URL("../../app/assets/forge/props-runtime/", import.meta.url)).filter((file) => file.endsWith(".webp")).map((file) => file.replace(/\.webp$/, ""));

let seed = 42;
const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const pick = (list) => list[Math.floor(random() * list.length)];
const round = (value) => Math.round(value * 1000) / 1000;

/** A random legal design: any kind, zone, power, up to two effects, up to six layers, a backdrop, foil and flavor. */
function randomDesign() {
  const kind = pick(FORGE_KINDS);
  const offered = effectsFor(kind);
  const effects = Array.from({ length: Math.floor(random() * (FORGE_MENU.maxEffects + 1)) }, () => { const effect = pick(offered); return { id: effect.id, amount: effect.min + Math.floor(random() * (effect.max - effect.min + 1)) }; });
  const layers = Array.from({ length: Math.floor(random() * 7) }, () => {
    const prop = random() < 0.5;
    return { kind: prop ? "prop" : "cast", id: prop ? pick(PROPS) : pick(CAST), pose: !prop && random() < 0.6 ? pick(["ready", "block-high", "block-low"]) : null, x: round(random()), y: round(random()), scale: round(0.3 + random() * 2.2), flip: random() < 0.5 };
  });
  const flavor = random() < 0.7 ? "Clocked out. Swung anyway. ".repeat(1 + Math.floor(random() * 5)).trim() : "";
  return cleanDesign({ name: randomName(kind, random), kind, zone: pick(FORGE_MENU.zones), power: 1 + Math.floor(random() * 5), effects, flavor, scene: { layers, ...(random() < 0.5 ? { backdrop: pick(FORGE_MENU.backdrops).id } : {}) }, foil: random() < 0.3 });
}

test("500 random legal designs round-trip; every link is under 200 characters or drops only the flavor", () => {
  let dropped = 0;
  for (let index = 0; index < 500; index += 1) {
    const design = randomDesign();
    const short = shortCode(design, PREFIX);
    assert.ok(short, `${design.name}: a short link exists`);
    assert.ok(short.code.startsWith(SHORT_PREFIX));
    assert.ok((PREFIX + short.code).length < LINK_BUDGET, `${(PREFIX + short.code).length} characters`);
    const back = decodeShared(short.code);
    const expected = { ...design, picture: null, flavor: short.flavorDropped ? "" : design.flavor };
    assert.deepEqual(back, expected, `${design.name} round-trips`);
    if (short.flavorDropped) { dropped += 1; assert.ok(design.flavor, "only a flavor is ever dropped"); }
  }
  assert.ok(dropped < 500, "most cards keep their flavor");
});

test("a typical card's short link is far shorter than its old full link, and an uploaded picture never travels", () => {
  const design = { ...blankDesign(), picture: "data:image/jpeg;base64,AAAA" };
  const short = shortCode(design, PREFIX);
  assert.equal(short.flavorDropped, false);
  assert.ok(short.code.length < 120, `${short.code.length} characters of code`);
  assert.ok(encodeDesign(design).length > short.code.length * 3);
  assert.equal(decodeShared(short.code).picture, null);
});

test("old full links still open, and a broken short code opens nothing", () => {
  const design = cleanDesign({ ...blankDesign(), name: "Stapler Parry", kind: "Defense" });
  assert.deepEqual(decodeShared(encodeDesign(design)), { ...design, picture: null });
  const f1 = `f1.${Buffer.from(JSON.stringify({ name: "Old Card", designType: "Attack" })).toString("base64url")}`;
  assert.equal(decodeShared(f1).name, "Old Card");
  assert.equal(decodeShared("c/AAAA"), null);
  assert.equal(decodeShared("c/!!"), null);
  assert.equal(decodeShared("nonsense"), null);
});

test("a word outside the dictionary still travels, spelled out", () => {
  const design = cleanDesign({ ...blankDesign(), scene: { layers: [{ kind: "prop", id: "a-prop-from-next-year", pose: null, x: 0.5, y: 1, scale: 1, flip: false }] } });
  assert.equal(decodeShared(shortCode(design, PREFIX).code).scene.layers[0].id, "a-prop-from-next-year");
});

test("the dictionary holds every menu effect and backdrop once (append only)", () => {
  assert.equal(new Set(words.words).size, words.words.length);
  for (const effect of FORGE_MENU.effects) assert.ok(words.words.includes(effect.id), effect.id);
  for (const backdrop of FORGE_MENU.backdrops) assert.ok(words.words.includes(backdrop.id), backdrop.id);
  assert.deepEqual(words.kinds, FORGE_KINDS);
  for (const zone of FORGE_MENU.zones) assert.ok(words.zones.includes(zone));
});

test("routes: every Forge screen has an address, #forge/c/<code> is a short link, #forge/<code> a full one", () => {
  const screens = [
    ["#forge", { page: "forge" }],
    ["#forge/binder", { page: "forge", screen: "binder" }],
    ["#forge/recipes", { page: "forge", screen: "recipes" }],
    ["#forge/improve", { page: "forge", screen: "improve" }],
    ["#forge/fighter", { page: "forge", screen: "fighter" }],
    ["#forge/fighter/DDB-CHR-001", { page: "forge", screen: "fighter", fighterId: "DDB-CHR-001" }],
    ["#forge/build", { page: "forge", screen: "build" }],
    ["#forge/build/effect", { page: "forge", screen: "build", step: "effect" }],
    ["#forge/card/AB12CD34", { page: "forge", screen: "card", uid: "AB12CD34" }],
  ];
  for (const [hash, route] of screens) {
    assert.deepEqual(parseRoute(hash), route, hash);
    assert.equal(serializeRoute(route), hash, hash);
  }
  assert.deepEqual(parseRoute("#forge/build/nowhere"), { page: "forge", screen: "build" }, "an unknown step opens the builder at its start");
  assert.deepEqual(parseRoute("#forge/c/AQID-_x"), { page: "forge", code: "c/AQID-_x" });
  assert.equal(serializeRoute({ page: "forge", code: "c/AQID-_x" }), "#forge/c/AQID-_x");
  assert.deepEqual(parseRoute("#forge/f2.abc"), { page: "forge", code: "f2.abc" });
});

test("an oversized share code is refused unread", () => {
  assert.equal(decodeShared(`${SHORT_PREFIX}${"A".repeat(LINK_BUDGET)}`), null, "a short code past the link budget");
  const design = encodeDesign(blankDesign());
  assert.ok(decodeShared(design), "a real full code still opens");
  assert.equal(decodeShared(`${design}${"A".repeat(DESIGN_CODE_LIMIT)}`), null, "a full code past the limit");
});
