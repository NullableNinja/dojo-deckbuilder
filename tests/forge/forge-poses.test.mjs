// Card Forge v5, part A (docs/card-forge-v5-plan.md): every pose in the library is listed, filed in a family and has a
// thumbnail within budget; the pose sheet's search and grid keys; the unsaved draft survives a closed tab and is
// offered back only when it is worth it; every design is checked before a table deals it, and 2,000 seeded random
// designs (and random JSON) never reach the engine broken; a menu update is told once on the binder card; the change
// list agrees with the cost; and the Market line says what saving means.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { blankDesign, cleanDesign, costOf, FORGE_MENU, MENU_REVISION, specOf } from "../../app/forge/card-forge.ts";
import { buildCustomCard } from "../../engine/custom-cards.mjs";
import { clearNotice, emptyBinder, menuUpdateNotes, parseBinder, saveDesign, toggleFive } from "../../app/forge/forge-binder.ts";
import { clearDraftFrom, draftOffer, draftRecord, draftWorthKeeping, parseDraft, readDraftFrom, readLegacyVisitFrom, VISIT_KEY, writeDraftTo } from "../../app/forge/forge-draft.ts";
import { forgeReadiness } from "../../app/forge/forge-readiness.ts";
import { forgeFiveHand, forgeSlots, marketLine, withForgeFive } from "../../app/forge/forge-five.ts";
import { changeList, changeText } from "../../app/forge/forge-changes.ts";
import { costPartsOf } from "../../app/forge/forge-pricing.ts";
import { familiesOf, gridStep, posesMatching } from "../../app/forge/forge-pose-search.ts";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { withEdition } from "../../app/play/editions.ts";

const FORGE = new URL("../../app/assets/forge/", import.meta.url);
const MANIFEST = JSON.parse(readFileSync(new URL("actors-runtime/manifest.json", FORGE), "utf8"));
const webps = (folder) => readdirSync(folder).filter((name) => name.endsWith(".webp")).map((name) => name.replace(/\.webp$/, ""));
const NOW = "2026-12-11T10:00:00.000Z";
/** A seeded generator (Park–Miller), so every run of these tests is the same. */
const seeded = (seed = 1) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const design = (name, patch = {}) => cleanDesign({ ...blankDesign(), name, ...patch });
const memory = (entries = {}) => { const map = new Map(Object.entries(entries)); return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key), map }; };
const blocked = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); }, removeItem: () => { throw new Error("blocked"); } };
const binderWith = (designs, random = seeded()) => designs.reduce((binder, entry) => saveDesign(binder, entry, { now: NOW, random }).binder, emptyBinder());

// ---------- A1: the pose library ----------

test("all 172 poses are listed, each has its web copy and thumbnail, and every file is listed", () => {
  let total = 0;
  for (const [actor, entry] of Object.entries(MANIFEST.actors)) {
    const listed = entry.poses.map((pose) => pose.id);
    const files = webps(new URL(`actors-runtime/${actor}/`, FORGE));
    const thumbs = webps(new URL(`actors-thumbs/${actor}/`, FORGE));
    assert.deepEqual([...files].sort(), [...listed].sort(), `${actor}: every web copy listed, every listed pose has one`);
    assert.deepEqual([...thumbs].sort(), [...listed].sort(), `${actor}: every pose has a thumbnail`);
    assert.ok(listed.includes("ready"), `${actor} has a ready stance`);
    total += listed.length;
  }
  assert.equal(total, 172);
});

test("every pose is filed in a family the sheet offers, with its search words, and the actors carry the game's names", () => {
  const families = new Set(MANIFEST.families.map((family) => family.id));
  assert.deepEqual(MANIFEST.families.map((family) => family.label), ["Strikes", "Kicks", "Guards", "Hits", "Down and up", "Poses"]);
  for (const [actor, entry] of Object.entries(MANIFEST.actors)) {
    for (const pose of entry.poses) {
      assert.ok(families.has(pose.family), `${actor}/${pose.id} has a family`);
      assert.ok(Array.isArray(pose.words), `${actor}/${pose.id} has search words`);
      assert.equal(pose.box.length, 4, `${actor}/${pose.id} keeps its opaque box`);
    }
  }
  const names = Object.fromEntries(Object.entries(MANIFEST.actors).map(([id, entry]) => [id, entry.name]));
  assert.deepEqual(names, { alice: "Alice", bob: "Bob", dummy: "The Dummy", form: "Formless" }, "the names The Fundamentals uses");
  const fundamentals = readFileSync(new URL("../../content/fundamentals.json", import.meta.url), "utf8");
  for (const name of ["The Dummy", "Formless"]) assert.ok(fundamentals.includes(`"${name}"`), `${name} is the game's own name`);
});

test("the pose library stays within the phone budget: one character's thumbnails at most 200 KB, a placed pose at most 60 KB", () => {
  for (const actor of Object.keys(MANIFEST.actors)) {
    const thumbs = new URL(`actors-thumbs/${actor}/`, FORGE);
    const bytes = webps(thumbs).reduce((sum, pose) => sum + statSync(new URL(`${pose}.webp`, thumbs)).size, 0);
    assert.ok(bytes <= 200_000, `${actor}: ${bytes} bytes of thumbnails`);
    const runtime = new URL(`actors-runtime/${actor}/`, FORGE);
    for (const pose of webps(runtime)) assert.ok(statSync(new URL(`${pose}.webp`, runtime)).size <= 60_000, `${actor}/${pose} is small enough to place`);
  }
});

test("pose search matches names, families and words; chips filter by family; the grid's keys stop at its edges", () => {
  const alice = MANIFEST.actors.alice.poses;
  const names = (poses) => poses.map((pose) => pose.name);
  const kicks = names(posesMatching(alice, MANIFEST.families, "kick"));
  for (const name of ["Low sweep kick", "Front kick", "Heel-drop chamber"]) assert.ok(kicks.includes(name), `"kick" finds ${name}`);
  assert.ok(!kicks.includes("High block"));
  assert.deepEqual(names(posesMatching(alice, MANIFEST.families, "  PALM ")), ["Two-palm push", "Rising palm-heel strike"], "case and spaces do not matter, order is kept");
  assert.equal(posesMatching(alice, MANIFEST.families, "").length, 45);
  assert.deepEqual(posesMatching(alice, MANIFEST.families, "zzz"), []);
  const guards = posesMatching(alice, MANIFEST.families, "", "guards");
  assert.ok(guards.length > 0 && guards.every((pose) => pose.family === "guards"));
  assert.deepEqual(names(posesMatching(alice, MANIFEST.families, "block", "kicks")), [], "the chip and the search both apply");
  assert.deepEqual(familiesOf(MANIFEST.actors.dummy.poses, MANIFEST.families).map((family) => family.id), ["guards", "hits", "down-up", "poses"], "the Dummy has no Strikes or Kicks chips");
  assert.equal(gridStep(0, "ArrowRight", 10, 3), 1);
  assert.equal(gridStep(1, "ArrowDown", 10, 3), 4);
  assert.equal(gridStep(8, "ArrowDown", 10, 3), 8, "no row below: stay");
  assert.equal(gridStep(0, "ArrowLeft", 10, 3), 0);
  assert.equal(gridStep(5, "Home", 10, 3), 0);
  assert.equal(gridStep(5, "End", 10, 3), 9);
  assert.equal(gridStep(5, "a", 10, 3), null);
  assert.equal(gridStep(0, "ArrowRight", 0, 3), null);
});

// ---------- A2: the draft ----------

const deskOf = (draft, patch = {}) => ({ design: draft, original: draft, openUid: null, fromShare: false, ...patch });

test("a draft survives a closed tab: written to localStorage, read back cleaned, its uploaded picture never inline", () => {
  const store = memory();
  const edited = design("Desk Lamp Lariat", { power: 5, picture: "data:image/jpeg;base64,AAAA" });
  const record = draftRecord(deskOf(edited, { original: blankDesign() }), NOW);
  assert.equal(record.picture, true);
  assert.equal(record.desk.design.picture, null, "the picture goes to IndexedDB, not the text");
  assert.equal(writeDraftTo(store, record).ok, true);
  const back = readDraftFrom(store);
  assert.equal(back.desk.design.name, "Desk Lamp Lariat");
  assert.equal(back.desk.design.power, 5);
  assert.equal(back.savedAt, NOW);
  assert.ok([...store.map.keys()].every((key) => key.startsWith("paper-fu:")));
  clearDraftFrom(store);
  assert.equal(readDraftFrom(store), null);
  // A visit's desk sits in its own key; the earlier releases' sessionStorage draft is still read.
  writeDraftTo(store, record, VISIT_KEY);
  assert.equal(readDraftFrom(store, VISIT_KEY).desk.design.name, "Desk Lamp Lariat");
  const legacy = memory({ "paper-fu:paper-fu-forge-draft": JSON.stringify(deskOf(design("Old Visit"), { openUid: "ABCD1234", origin: "template" })) });
  const old = readLegacyVisitFrom(legacy);
  assert.equal(old.desk.design.name, "Old Visit");
  assert.equal(old.desk.openUid, "ABCD1234");
  assert.equal(old.desk.origin, "template");
});

test("a broken, foreign or out-of-menu draft is cleaned or refused, and blocked storage never throws", () => {
  assert.equal(parseDraft("{broken"), null);
  assert.equal(parseDraft(JSON.stringify({ v: 1, desk: {} })), null);
  assert.equal(parseDraft(JSON.stringify({ v: 2, desk: { design: null } })), null);
  const wild = parseDraft(JSON.stringify({ v: 2, savedAt: 3, desk: { design: { kind: "Attack", power: 99, effects: [{ id: "draw", amount: 40 }, { id: "nope", amount: 1 }] }, openUid: 7, origin: "elsewhere" } }));
  assert.equal(wild.desk.design.power, FORGE_MENU.kinds.Attack.max);
  assert.deepEqual(wild.desk.design.effects.map((effect) => effect.id), ["draw"]);
  assert.equal(wild.desk.openUid, null);
  assert.equal("origin" in wild.desk, false);
  assert.equal(wild.savedAt, "");
  assert.equal(readDraftFrom(blocked), null);
  assert.equal(writeDraftTo(blocked, draftRecord(deskOf(blankDesign()), NOW)).ok, false, "a private window says so");
  assert.equal(writeDraftTo(null, draftRecord(deskOf(blankDesign()), NOW)).ok, false);
  assert.doesNotThrow(() => clearDraftFrom(blocked));
});

test("a draft is offered back only when it differs from a blank card and from the binder design it came from", () => {
  const binder = binderWith([design("Filed Card", { kind: "Defense" })]);
  const filed = binder.designs[0];
  const offer = (desk, withPicture = false) => draftOffer({ ...draftRecord(desk, NOW), picture: withPicture }, binder);
  assert.equal(offer(deskOf(blankDesign())), null, "a blank card is nothing to resume");
  assert.equal(offer(deskOf(filed.design, { openUid: filed.uid })), null, "unchanged from the binder: nothing to resume");
  assert.deepEqual(offer(deskOf(design("Filed Card", { kind: "Defense", power: 5 }), { openUid: filed.uid })), { name: "Filed Card", when: NOW });
  assert.ok(offer(deskOf(design("Brand New"))), "a new card is offered");
  assert.ok(offer(deskOf(blankDesign()), true), "an uploaded picture is worth keeping");
  assert.ok(offer(deskOf(filed.design, { openUid: "GONE0000" })), "a design whose binder entry is gone is offered");
  assert.equal(draftWorthKeeping(draftRecord(deskOf(blankDesign()), NOW), emptyBinder()), false);
});

// ---------- A3: validation ----------

test("readiness: a menu design with art is ready; no art or an engine problem sits out, with reasons in words", () => {
  assert.deepEqual(forgeReadiness(blankDesign()), { ready: true, reasons: [] });
  const bare = design("Bare", { scene: { layers: [] } });
  assert.equal(forgeReadiness(bare).ready, false);
  assert.match(forgeReadiness(bare).reasons[0], /Add art/);
  assert.equal(forgeReadiness({ ...bare, picture: "data:image/png;base64,AA" }).ready, true, "an uploaded picture is art");
  const broken = forgeReadiness({ ...blankDesign(), name: " ", power: 9, zone: "Sideways" }, "not a uid");
  assert.equal(broken.ready, false);
  for (const reason of [/name/, /power/, /zone/, /binder/]) assert.ok(broken.reasons.some((text) => reason.test(text)), `says ${reason}`);
});

test("a starred design that is not ready sits out of the Forge Five hand; the rest still play", () => {
  let binder = binderWith([design("Ready One"), design("No Art", { scene: { layers: [] } })]);
  for (const entry of [...binder.designs].reverse()) binder = toggleFive(binder, entry.uid, 5).binder;
  const hand = forgeFiveHand(binder, { ...forgeSlots(null), open: 5 });
  assert.deepEqual(hand.specs.map((spec) => spec.name), ["Ready One"]);
});

test("2,000 seeded random designs and random JSON never reach the engine broken: cleaned, readiness and the engine agree", () => {
  const random = seeded(20261211);
  const pick = (list) => list[Math.floor(random() * list.length)];
  const junk = () => pick([null, undefined, 0, -3, 1e9, NaN, "", "x".repeat(60), [], {}, true, "High", 2.5, -0, "<b>", { id: "draw" }]);
  const effects = FORGE_MENU.effects.map((effect) => effect.id);
  const ready = [];
  for (let index = 0; index < 2000; index += 1) {
    const raw = index % 4 === 3
      ? Object.fromEntries(["name", "kind", "zone", "power", "effects", "flavor", "scene", "foil", "picture", "designType", "rail", "cast"].map((key) => [key, junk()]))
      : {
        name: random() < 0.1 ? junk() : `Card ${index}`, kind: random() < 0.1 ? junk() : pick(["Attack", "Defense", "Kata"]), zone: random() < 0.1 ? junk() : pick(FORGE_MENU.zones),
        power: random() < 0.2 ? junk() : Math.floor(random() * 9) - 2, flavor: pick(["", "Filed in triplicate.", junk()]),
        effects: Array.from({ length: Math.floor(random() * 4) }, () => ({ id: random() < 0.1 ? junk() : pick(effects), amount: random() < 0.2 ? junk() : Math.floor(random() * 8) - 1 })),
        scene: random() < 0.2 ? junk() : { layers: Array.from({ length: Math.floor(random() * 8) }, () => ({ kind: pick(["cast", "prop", "x"]), id: pick(["alice", "dummy", "coffee-mug", "Bad Id"]), pose: pick([null, "kick-front", "gone"]), x: random() * 2 - 0.5, y: random(), scale: random() * 4, flip: random() < 0.5 })) },
      };
    const clean = cleanDesign(raw);
    const uid = `R${String(index).padStart(7, "0")}`;
    const verdict = forgeReadiness(clean, uid);
    assert.doesNotThrow(() => buildCustomCard(FORGE_MENU, specOf(clean, uid)), `design ${index} builds`);
    assert.equal(verdict.ready, clean.scene.layers.length > 0 || Boolean(clean.picture), `design ${index}: only missing art can stop a cleaned design`);
    if (verdict.ready && ready.length < 5) ready.push({ uid, design: clean });
  }
  assert.equal(ready.length, 5);
  // Five of them as a Forge Five Market: the match deals, plays to the end and replays the same.
  const table = { ...withForgeFive("play", withEdition({ tempo: true, locations: true, balancedMarket: true, houseRules: [] }, "second-printing"), { specs: ready.map((entry) => specOf(entry.design, entry.uid)), on: true }), cardPool: null };
  const setup = { mode: "quick-duel", fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-002"], seed: 5, humanSeats: [], rulesVersion: "test", difficulty: "certified", table };
  const play = () => { const session = new EngineSession(setup); for (let guard = 0; guard < 4000 && session.game.winner === null; guard += 1) session.stepBots(200); return session; };
  const first = play();
  assert.notEqual(first.game.winner, null, "the match finishes");
  assert.ok(first.game.market.concat(first.game.marketDeck).some((card) => card.custom), "the forged cards were in the Market");
  assert.equal(play().game.winner, first.game.winner, "seeded: the same match again");
});

test("a menu update that clamps or re-prices a saved design is told once on its binder card, until it is opened", () => {
  const filed = { ...design("Big Draw", { effects: [{ id: "draw", amount: 2 }] }) };
  const stored = { ...filed, power: 9, effects: [{ id: "draw", amount: 7 }, { id: "retired-effect", amount: 1 }] };
  const notes = menuUpdateNotes(stored, cleanDesign(stored), costOf(filed) + 4);
  const draw = FORGE_MENU.effects.find((effect) => effect.id === "draw");
  assert.deepEqual(notes, [`Attack Power 9 → ${FORGE_MENU.kinds.Attack.max}`, `${draw.label} 7 → ${draw.max}`, "retired-effect removed", `Focus cost ${costOf(filed) + 4} → ${costOf(cleanDesign(stored))}`]);
  assert.deepEqual(menuUpdateNotes(filed, filed, costOf(filed)), [], "nothing changed, nothing said");
  assert.deepEqual(menuUpdateNotes({ name: "Old free text", designType: "Attack" }, cleanDesign({ name: "Old free text", designType: "Attack" })), [], "a pre-menu design has nothing to compare");

  const binder = binderWith([filed]);
  const entry = { ...binder.designs[0], design: stored, filedCost: costOf(filed) + 4 };
  const older = JSON.stringify({ ...binder, menuRevision: "00000000", designs: [entry] });
  const read = parseBinder(older);
  assert.equal(read.menuRevision, MENU_REVISION);
  assert.deepEqual(read.designs[0].notice, notes);
  assert.equal(read.designs[0].filedCost, costOf(read.designs[0].design));
  assert.equal(parseBinder(JSON.stringify(read)).designs[0].notice.length, notes.length, "written back, the notice waits; it is not said twice");
  assert.equal(parseBinder(JSON.stringify({ ...binder, menuRevision: MENU_REVISION, designs: [entry] })).designs[0].notice, undefined, "the same menu: no notice");
  const opened = clearNotice(read, read.designs[0].uid);
  assert.equal(opened.designs[0].notice, undefined);
  assert.equal(clearNotice(opened, opened.designs[0].uid), opened, "nothing to clear: the same binder");
  const resaved = saveDesign(read, read.designs[0].design, { openUid: read.designs[0].uid, now: NOW, random: seeded() });
  assert.equal(resaved.entry.notice, undefined, "saving reads the notice too");
  assert.equal(resaved.entry.filedCost, costOf(read.designs[0].design));
});

// ---------- A4 and A5: the change list and the Market line ----------

test("the change list names every change with its price, and its prices are the cost slip's", () => {
  const from = design("Base", { zone: "High", power: 3, effects: [{ id: "draw", amount: 1 }] });
  assert.deepEqual(changeList(from, from), []);
  const to = { ...from, zone: "Any", power: 4, effects: [{ id: "draw", amount: 2 }, { id: "weaken", amount: 1 }] };
  const lines = changeList(from, to).map(changeText);
  const label = (id) => FORGE_MENU.effects.find((effect) => effect.id === id).label;
  assert.ok(lines.includes("Attack Power 3 → 4 (+1)"), lines.join(" | "));
  assert.ok(lines.some((text) => text.startsWith("Zone High → Any (+")));
  assert.ok(lines.some((text) => text.startsWith(`${label("draw")} ×1 → ×2 (+`)));
  assert.ok(lines.some((text) => text.startsWith(`Effect added: ${label("weaken")} ×1 (+`)));
  assert.equal(lines.at(-1), `Focus cost ${costOf(from)} → ${costOf(to)}`);
  // The priced deltas add up to the change in the slip's priced parts (before rounding).
  const priced = (parts) => parts.filter((part) => !/^(Rounded up|Capped)/.test(part.label)).reduce((sum, part) => sum + part.value, 0);
  const deltas = changeList(from, to).reduce((sum, line) => sum + (line.delta ?? 0), 0);
  assert.ok(Math.abs(deltas - (priced(costPartsOf(to)) - priced(costPartsOf(from)))) < 1e-9);
  const kata = changeList(from, { ...from, kind: "Kata", effects: [{ id: "draw", amount: 1 }] }).map(changeText);
  assert.ok(kata.some((text) => text.startsWith("Type Attack → Kata")));
  assert.ok(kata.some((text) => text.startsWith("Attack Power 3 → No power")));
  assert.ok(kata.some((text) => text.startsWith("Zone High → none")));
  const looks = changeList(from, { ...from, name: "Renamed", foil: true, flavor: "New." }).map(changeText);
  assert.deepEqual(looks, ["Name: Renamed", "Flavor text changed", "Foil printing on"], "unpriced changes carry no price");
});

test("the Market line says what saving means: can join, the slot it holds, or what to fix", () => {
  const slots = { ...forgeSlots(null), open: 1 };
  let binder = binderWith([design("Starred")]);
  const starred = binder.designs[0];
  assert.deepEqual(marketLine(design("New"), null, binder, slots), { text: "This card can join your Market (0 of 1 Forge slot used)", tone: "brass" });
  binder = toggleFive(binder, starred.uid, 1).binder;
  assert.equal(marketLine(design("New"), null, binder, slots).text, "This card can join your Market in place of a starred card (1 of 1 Forge slot used)");
  assert.equal(marketLine(starred.design, starred.uid, binder, slots).text, "In your Market: Forge Five slot 1");
  assert.equal(marketLine(starred.design, starred.uid, { ...binder, fiveOn: false }, slots).text, "In your Market: Forge Five slot 1 (switched off in Play)");
  assert.deepEqual(marketLine(design("New"), null, binder, { ...slots, open: 3 }), { text: "This card can join your Market (1 of 3 Forge slots used)", tone: "brass" }, "Second Printing matches deal forged cards too (cut-over M7)");
  const fix = marketLine(design("Bare", { scene: { layers: [] } }), null, binder, slots);
  assert.equal(fix.tone, "fix");
  assert.match(fix.text, /^Fix this first: Add art/);
});
