// The Story Package (framework §2): the demo package `act-one-invoices` is valid, generated from the v1 story data,
// and holds a full arc plus the next lead's first chapter; the validator (npm run story:check) catches what a writer
// can get wrong, in plain sentences; the JSON Schema is built from the engine's own lists.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkPackage, closest } from "../../engine/story/package-check.mjs";
import { indexPackage } from "../../engine/story/package.mjs";
import { loadRefs } from "../../scripts/lib/story-package-fs.mjs";
import { splitLine, writeDemoPackage } from "../../scripts/story/story-import.mjs";
import { SCHEMA_PATH, storySchema } from "../../scripts/story/story-schema.mjs";
import { demoRaw, testRaw, CLASSIC } from "../helpers/story-fixtures.mjs";

const REFS = loadRefs(".");
const errorsOf = (raw) => checkPackage(raw, REFS).errors;
const broken = (change) => { const raw = structuredClone(demoRaw()); change(raw); return errorsOf(raw); };
const chapter = (raw, id) => raw.chapters.find((entry) => entry.chapter.id === id);
const hasError = (errors, pattern) => assert.ok(errors.some((line) => pattern.test(line)), `expected ${pattern} in:\n${errors.join("\n")}`);

test("the demo package passes the validator with no errors", () => {
  assert.deepEqual(errorsOf(demoRaw()), []);
  assert.deepEqual(errorsOf(testRaw()), []);
});

test("the demo opens on Parry's case, which hands off to Bento's side of the same event", () => {
  const pkg = indexPackage(demoRaw());
  const parry = pkg.arcs.get("arc-parry");
  assert.deepEqual(parry.chapters, ["parry-1"], "a case is one chapter");
  assert.ok(pkg.chapters.get("parry-1").board, "Parry's case is playable");
  const bento = pkg.arcs.get("arc-bento");
  assert.ok(pkg.chapters.get(bento.chapters[0]).board, "Bento's case is playable");
  assert.notEqual(bento.protagonistId, parry.protagonistId);
  assert.deepEqual(parry.next.map((next) => next.arcId), ["arc-bento"]);
  assert.deepEqual(pkg.chapters.get("bento-1").retells, pkg.chapters.get("parry-1").retells, "the same canon event from the other side");
  assert.ok(pkg.events.size >= 60, `${pkg.events.size} events`);
  assert.equal(pkg.pools.get("global").length, 60);
  assert.ok(parry.rewards.onComplete.some((reward) => reward.kind === "forgeMaterial" && reward.id === "gold-star"));
  for (const id of parry.chapters) assert.ok(pkg.chapters.get(id).rewards.firstClear.some((reward) => reward.kind === "forgeMaterial"));
});

test("the demo package is generated from the v1 story data and is up to date", () => {
  assert.equal(writeDemoPackage({ check: true }), 0, "run: node scripts/story/story-import.mjs");
  const script = chapter(demoRaw(), "parry-1").script;
  assert.ok(script.scenes["parry-1.open"].legacyIds.includes("001-chapter-1:preMatch"));
  assert.ok(Object.values(script.scenes).every((scene) => scene.beats.every((beat) => !beat.text || beat.text.length <= 140)));
});

test("long v1 lines split at sentence breaks, and a long sentence at a word break", () => {
  const text = "One short sentence. ".repeat(10).trim();
  assert.ok(splitLine(text).every((piece) => piece.length <= 140));
  assert.equal(splitLine(text).join(" "), text);
  assert.ok(splitLine("word ".repeat(60).trim()).every((piece) => piece.length <= 140));
});

test("the JSON Schema is built from the engine's own lists", () => {
  assert.deepEqual(JSON.parse(readFileSync(SCHEMA_PATH, "utf8")), storySchema(), "run: node scripts/story/story-schema.mjs");
});

test("validator: a wrong space kind names the file and path, and suggests the closest kind", () => {
  const errors = broken((raw) => { chapter(raw, "parry-1").board.tiles[12].kind = "shopp"; });
  hasError(errors, /^act-one-invoices\/chapters\/parry-1\/board\.json tiles\[12\]\.kind: "shopp" is not a space kind\. Did you mean "shop"\?/);
  assert.equal(closest("evnt", ["event", "rest", "shop"]), "event");
});

test("validator: arcs need 4-6 chapters, chapters need a boss, opponents must be fighters", () => {
  hasError(broken((raw) => { raw.arcs.find((arc) => arc.id === CLASSIC.arcId).chapters.pop(); }), /an arc has 4 to 6 chapters/);
  hasError(broken((raw) => { delete chapter(raw, "parry-1").chapter.bouts.boss; }), /every chapter needs a boss/);
  hasError(broken((raw) => { chapter(raw, "parry-1").chapter.bouts.fights.opponents[0] = "DDB-CHR-CORE-999"; }), /is not a fighter's Catalog ID/);
  hasError(broken((raw) => { chapter(raw, "parry-1").chapter.bouts.elite.opponentId = "DDB-CHR-CORE-001"; }), /cannot fight themselves/);
});

test("validator: a case is one chapter held to the Casebook's bar (docs/story/rebuild-2026-12.md §5.2)", () => {
  const caseChapter = (raw) => chapter(raw, "parry-1");
  hasError(broken((raw) => { raw.arcs.find((arc) => arc.id === "arc-parry").chapters.push(CLASSIC.chapters[0]); }), /a case is one chapter; this one lists 2/);
  hasError(broken((raw) => { raw.arcs.find((arc) => arc.id === "arc-parry").format = "saga"; }), /"saga" is not an arc format/);
  hasError(broken((raw) => { const own = caseChapter(raw); own.events = own.events.filter((event) => event.replayOnly || event.chainOnly).concat(own.events.filter((event) => !event.replayOnly && !event.chainOnly).slice(0, 11)); }), /at least 12 events of its own a first run can meet; it has 11/);
  hasError(broken((raw) => { const own = caseChapter(raw); own.events = own.events.filter((event) => !event.replayOnly).concat(own.events.filter((event) => event.replayOnly).slice(0, 5)); }), /at least 6 replay-only events of its own; it has 5/);
  hasError(broken((raw) => { caseChapter(raw).chapter.events.mix = { chapter: 0.5, act: 0.2, global: 0.3 }; }), /a case draws only its own events/);
  hasError(broken((raw) => { delete caseChapter(raw).chapter.setPiece; }), /a case names its set piece/);
  hasError(broken((raw) => { caseChapter(raw).chapter.setPiece.scene = "parry-1.won"; }), /"parry-1\.won" is not one of this case's story stops/);
  hasError(broken((raw) => { caseChapter(raw).chapter.bouts.fights.difficulty = "master"; }), /the verdict bout \(student\) is easier than the fights \(master\)/);
  hasError(broken((raw) => { delete caseChapter(raw).chapter.bouts.boss.difficulty; }), /a case sets its verdict bout's difficulty/);
  assert.deepEqual(broken((raw) => { caseChapter(raw).chapter.bouts.elite.difficulty = "master"; }), [], "the elite, an optional detour, may be the hardest bout");
  // Each clause of the bar on its own (so a rule cannot be dropped without a test noticing).
  hasError(broken((raw) => { caseChapter(raw).chapter.events.mix = { chapter: 0, act: 0, global: 0 }; }), /a case draws only its own events/);
  hasError(broken((raw) => { caseChapter(raw).chapter.events.mix = { chapter: 1, act: 0, global: 0.1 }; }), /a case draws only its own events/);
  hasError(broken((raw) => { delete caseChapter(raw).chapter.bouts.fights.difficulty; }), /a case sets its fights' difficulty/);
  hasError(broken((raw) => { const elite = caseChapter(raw).chapter.bouts.elite; delete elite.difficulty; delete elite.difficultySteps; }), /a case sets its elite's difficulty or difficultySteps/);
  assert.deepEqual(broken((raw) => { const elite = caseChapter(raw).chapter.bouts.elite; delete elite.difficulty; elite.difficultySteps = 1; }), [], "an elite may set its difficulty by steps");
  hasError(broken((raw) => { raw.arcs.find((arc) => arc.id === "arc-parry").chapters = []; }), /a case is one chapter; this one lists 0/);
});

test("validator: events need a free walk-away, known effects, short lines and fair gambles; chains may not loop", () => {
  hasError(broken((raw) => { raw.events.global[0].options = raw.events.global[0].options.filter((option) => !option.walkAway); }), /free Walk away option/);
  hasError(broken((raw) => { raw.events.global[1].options[0].effects = [{ kind: "teleport" }]; }), /"teleport" is not an effect kind/);
  hasError(broken((raw) => { raw.events.global[2].text[0].text = "x".repeat(141); }), /141 characters; the limit is 140/);
  hasError(broken((raw) => { raw.events.global[12].options[0].gamble[1].effects = [{ kind: "hp", amount: -9 }]; }), /a gamble may cost at most 6 HP/);
  hasError(broken((raw) => { raw.events.global[1].next = [{ event: raw.events.global[0].id }]; }), /the event chain loops/);
  hasError(broken((raw) => { raw.events.global[3].options[0].effects.push({ kind: "flag.set", flag: "world.oops" }); }), /world\. flags are set only by authored story/);
  hasError(broken((raw) => { raw.events.global[4].requires = { flaag: "run.x" }; }), /"flaag" is not a condition/);
  hasError(broken((raw) => { raw.events.global[5].options[0].effects.push({ kind: "card.add", cardId: "DDB-TEC-NOPE-001" }); }), /is not a card Story Mode deals/);
  hasError(broken((raw) => { raw.events.global[6].options[0].effects.push({ kind: "bout.now", bout: "boss" }); }), /the boss is fought only at the boss gate/);
  hasError(broken((raw) => { raw.events.global[6].options[0].effects.push({ kind: "bout.now", bout: "carbon", opponentId: "DDB-CHR-NOPE-001" }); }), /is not a fighter's Catalog ID/);
});

test("validator: boards must be connected, keep story stops and the gate on every lap, and junctions must differ by theme", () => {
  hasError(broken((raw) => { const board = chapter(raw, "parry-1").board; board.edges = board.edges.filter(([from]) => from !== "t05"); }), /has no way out/);
  hasError(broken((raw) => { const board = chapter(raw, "parry-1").board; board.edges.push(["t04", "t06"]); }), /the story space can be skipped by a branch/);
  hasError(broken((raw) => { for (const tile of chapter(raw, "parry-1").board.tiles) delete tile.wing; chapter(raw, "parry-1").board.tiles.filter((tile) => tile.id.startsWith("a")).forEach((tile, index) => { tile.kind = ["treasure", "shortcut", "hazard", "shortcut", "treasure"][index]; if (tile.kind === "shortcut") tile.exit = "t14"; }); }), /differ only by length or cost/);
  hasError(broken((raw) => { chapter(raw, "parry-1").board.tiles.length = 20; }), /a board has 24 to 40/);
});

test("validator: scripts resolve every scene, speaker and goto, and keep lines to 140 characters", () => {
  hasError(broken((raw) => { delete chapter(raw, "parry-1").script.scenes["parry-1.mid"]; }), /"parry-1\.mid" is used by the chapter but not written/);
  hasError(broken((raw) => { chapter(raw, "parry-1").script.scenes["parry-1.extra"] = { beats: [] }; }), /this scene is never played/);
  hasError(broken((raw) => { chapter(raw, "parry-1").script.scenes["parry-1.open"].beats[2].speaker = "NOBODY"; }), /is not a fighter, a speaker/);
  // A long speech line is not an error: it plays as continuation beats (SM2-243), and the validator says so.
  const longRaw = structuredClone(demoRaw());
  chapter(longRaw, "parry-1").script.scenes["parry-1.open"].beats[0].text = "y".repeat(150);
  const long = checkPackage(longRaw, REFS);
  assert.ok(!long.errors.some((line) => /150 characters/.test(line)));
  assert.ok(long.warnings.some((line) => /150 characters; it plays as 2 beats/.test(line)));
  hasError(broken((raw) => { chapter(raw, "parry-1").script.scenes["parry-1.mid"].beats.at(-1).options[0].goto = "parry-1.nowhere"; }), /"parry-1\.nowhere" is not a scene/);
});

test("validator: rewards go through the career pipeline's kinds", () => {
  hasError(broken((raw) => { chapter(raw, "parry-1").chapter.rewards.firstClear[0].kind = "forge-material"; }), /"forge-material" is not a career reward kind\. Did you mean "forgeMaterial"\?/);
});

test("the demo deals lots of events in many voices: every authored chapter has 12 first-run events, 6 held back, and no voice over 40%", () => {
  const raw = demoRaw();
  const deliveries = new Set();
  // A chapter cut from the Classic boards draws from its act's pool and the global one until writers give it its own.
  for (const entry of raw.chapters.filter((item) => item.board && item.chapter.source === "classic")) {
    assert.equal(entry.chapter.events.mix.chapter, 0, entry.chapter.id);
    assert.ok(entry.board.tiles.some((tile) => (tile.passing ?? []).some((effect) => effect.kind === "event.draw")), `${entry.chapter.id} has a noticeboard`);
    assert.ok(entry.chapter.consolation?.tornPage?.text, `${entry.chapter.id} has a Torn Page for a lost run`);
  }
  for (const entry of raw.chapters.filter((item) => item.board && item.chapter.source !== "classic")) {
    const events = entry.events;
    assert.ok(events.filter((event) => !event.replayOnly && !event.chainOnly).length >= 12, entry.chapter.id);
    assert.ok(events.filter((event) => event.replayOnly).length >= 6, entry.chapter.id);
    const counts = {};
    for (const event of events) { counts[event.delivery] = (counts[event.delivery] ?? 0) + 1; deliveries.add(event.delivery); }
    assert.ok(Math.max(...Object.values(counts)) / events.length <= 0.4, `${entry.chapter.id}: ${JSON.stringify(counts)}`);
    assert.ok(entry.board.tiles.some((tile) => (tile.passing ?? []).some((effect) => effect.kind === "event.draw")), `${entry.chapter.id} has a noticeboard`);
    assert.ok(entry.chapter.consolation?.tornPage?.text, `${entry.chapter.id} has a Torn Page for a lost run`);
  }
  for (const voice of ["memo", "sticky_note", "overheard", "cast", "receipt", "night_book"]) assert.ok(deliveries.has(voice), voice);
  assert.equal(checkPackage(raw, REFS).warnings.filter((line) => /delivered as/.test(line)).length, 0);
});

test("the demo has at least 40 perks with rarities, and stronger versions that build on them: upgrades, synergies, Masteries", () => {
  const { perks } = demoRaw();
  assert.ok(perks.length >= 40, `${perks.length} perks`);
  assert.ok(perks.every((perk) => ["common", "uncommon", "rare"].includes(perk.rarity)));
  const ids = new Set(perks.map((perk) => perk.id));
  const kinds = { upgrade: 0, synergy: 0, mastery: 0 };
  for (const perk of perks.filter((entry) => entry.unlock)) {
    for (const id of perk.unlock.perks ?? []) assert.ok(ids.has(id), `${perk.id} builds on ${id}`);
    kinds[perk.unlock.tag ? "mastery" : perk.unlock.perks.length > 1 ? "synergy" : "upgrade"] += 1;
  }
  assert.ok(kinds.upgrade >= 3 && kinds.synergy >= 3 && kinds.mastery >= 3, JSON.stringify(kinds));
  assert.ok(perks.filter((perk) => !perk.board && !perk.unlock && perk.rarity === "common").length >= 6, "enough fight perks for the first, commons-only level-ups");
});

test("validator: one voice over 40% of a chapter's events, a perk built on a missing perk, a long Torn Page", () => {
  hasError(broken((raw) => { for (const event of chapter(raw, "parry-1").events) event.delivery = "night_book"; }), /parry-1\/events\.json: 100% of this pool's events are delivered as night_book/);
  hasError(broken((raw) => { raw.perks.find((perk) => perk.unlock).unlock = { perks: ["perk-nope"] }; }), /"perk-nope" is not another perk/);
  hasError(broken((raw) => { raw.perks[0].rarity = "mythic"; }), /"mythic" is not a perk rarity/);
  hasError(broken((raw) => { chapter(raw, "parry-1").chapter.consolation.tornPage.text = "x".repeat(141); }), /the page is 141 characters/);
  hasError(broken((raw) => { raw.package.rules.eventLandings = ["witnes"]; }), /"witnes" is not a quiet landing. Did you mean "witness"/);
});
