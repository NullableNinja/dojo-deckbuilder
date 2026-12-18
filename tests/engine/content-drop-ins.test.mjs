// Drop-in content (docs/content/README.md): a file dropped in its folder is found with no code edit, merged into the
// data the game reads, and checked by content:check in plain words; a broken file is rejected with an error that names
// the file, the field and the fix. Every kind is proved on a temporary folder (PAPERFU_ADDITIONS_DIR), so the real
// content/additions/ is never touched and other test files running at the same time see nothing.
import test from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { BASE_ROSTER } from "../fixtures/base-roster.mjs";

/** The catalog ID content:check --assign reserves for the test's playable fighter (set by that test). */
let QUILL = null;
const TMP = mkdtempSync(join(tmpdir(), "paperfu-drop-ins-"));
const ADDITIONS = join(TMP, "additions");
process.env.PAPERFU_ADDITIONS_DIR = ADDITIONS;
test.after(() => rmSync(TMP, { recursive: true, force: true }));

const read = (path) => JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), "utf8"));
const drop = (kind, name, data) => { mkdirSync(dirname(join(ADDITIONS, kind, name)), { recursive: true }); writeFileSync(join(ADDITIONS, kind, name), typeof data === "string" ? data : JSON.stringify(data, null, 2)); };

// ---------- One good and one broken file per kind ----------

const vending = read("content/ladder-events.json").events.find((event) => event.id === "vending-jam");
drop("ladder-events", "printer-jam.json", { ...vending, id: "zz-printer-jam", title: "The Printer Ate Your Memo" });
drop("ladder-events", "broken-event.json", { ...vending, id: "zz-broken-event", options: [{ label: "Kick it", effects: [{ kind: "hp", amount: "-3 HP" }] }, { label: "Walk away", effects: [] }] });
drop("ladder-events", "new-rule-event.json", { ...vending, id: "zz-new-rule-event", options: [{ label: "Fax it", effects: [{ kind: "teleport", amount: 1 }] }, { label: "Walk away", effects: [] }] });

drop("job-board", "batch-1/lost-stapler.json", { id: "zz-lost-stapler", title: "The Lost Stapler", tier: "routine", client: "DDB-CHR-CORE-001", opponent: "DDB-CHR-CORE-033", brief: "Someone borrowed my stapler. Borrowed is a strong word." });
drop("job-board", "batch-1/bad-tier.json", { id: "zz-bad-tier", title: "Too Easy", tier: "easy", client: "DDB-CHR-CORE-001", opponent: "DDB-CHR-CORE-999", brief: "Nothing to see." });

const kataOne = read("content/kata-problems-second-printing.json").problems[0];
drop("kata-problems", "sp-kata-19.json", { ...kataOne, id: "sp-kata-19", number: 19, title: "Open-Door Policy, Again", form: { title: "Overtime", blurb: "Problems from the late shift." } });
drop("kata-problems", "sp-kata-20.json", { ...kataOne, id: "sp-kata-20", number: 20, nearMisses: [kataOne.solution] });

drop("banter", "world-lines.json", [{ id: "zz-world-steve-1", speakerId: "DDB-CHR-CORE-033", text: "I filed the form. I filed it in the bin, but I filed it.", audience: "general_teen_plus", requires: { worldFlag: "world.wx19-everywhere" } }]);
drop("banter", "too-long.json", { id: "zz-world-long", speakerId: "DDB-CHR-CORE-033", text: "x".repeat(200), audience: "general_teen_plus" });

drop("voice-lines", "auntie-parry-add.json", { speakerId: "DDB-CHR-CORE-001", lines: [{ id: "DDB-CHR-CORE-001-add-001", context: "victory", text: "Plates are by the door. Take two.", audience: "general_teen_plus" }] });
drop("voice-lines", "bad-context.json", { speakerId: "DDB-CHR-CORE-001", lines: [{ id: "DDB-CHR-CORE-001-add-002", context: "lunch", text: "Lunch.", audience: "general_teen_plus" }] });

const priority = read("content/editions/second-printing/source/published-models.json").models.find((model) => model.sourceCatalogId === "DDB-ATK-CORE-001");
const cardFields = ({ name, type, cost, focus, timing, zone, power, tags, archetypes, triggerLabel, limitLabel, rules, flavor, effectProgram }) => ({ name, type, cost, focus, timing, zone, power, tags, archetypes, triggerLabel, limitLabel, rules, flavor, effectProgram });
drop("cards", "overtime-stamp.json", { ...cardFields(priority), name: "Overtime Stamp" });
drop("cards", "fax-tornado.json", { ...cardFields(priority), name: "Fax Tornado", effectProgram: [{ trigger: "onAttackDeclared", action: "faxEverything", target: "self" }] });
drop("cards", "no-name.json", { ...cardFields(priority), name: undefined, cost: "three" });

drop("statuses", "jammed.json", { name: "Jammed", cap: 2, rules: "A Jammed fighter's next Attack costs 1 more Focus." });
drop("statuses", "bad-status.json", { name: "Jammed Again", cap: 0, rules: "" });

// Fighters, in the round-2 request template. Quill has engine effects (a resolver the engine has), so it is playable;
// the Dummy's ability has none yet, so it is staged with the reason.
const parryEffects = read("content/card-effects/characters.json").cards["DDB-CHR-CORE-001"].effects.map(({ id: _id, ...effect }) => effect);
const personnel = (lines) => ({ delivery: "spoken", biography: { origin: "Came with the binder.", motivation: "Pass the student." }, profile: { public: { routine: "Waits." }, confidential: "Keeps every failed form.", highlyClassified: "Failed one, once.", voiceGuide: "Patient." }, sayings: [{ context: "philosophy", text: "Read the card, then read the table." }], rivals: ["Auntie Parry"], relationships: [{ with: "Auntie Parry", type: "ally", intensity: 2, title: "Lunch Duty", sharedHistory: "They share a table.", banter: [{ variant: "first_or_general", turns: [{ speaker: "Quill", text: "Plate?" }, { speaker: "Auntie Parry", text: "Two." }, { speaker: "Quill", text: "Noted." }] }] }], lines });
const alice = { fighter: "Quill", card: { name: "Quill the Test Examiner", stats: { HP: 26, ATK: 3, DEF: 4, Speed: 3 }, rulesText: "Once per round, after a Defense you played Blocks, your Reversal against that attacker this round gets +1 Attack Power.", flavorText: "Waits for you to finish.", weakness: "Never acts first.", effects: parryEffects }, personnel: personnel([{ context: "victory", text: "You may now turn the page.", audience: "general_teen_plus" }]) };
drop("fighters", "quill-the-test-examiner/fighter.json", alice);
drop("fighters", "the-dummy/fighter.json", { fighter: "The Dummy", card: { name: "The Dummy", stats: { HP: 28, ATK: 1, DEF: 5, Speed: 1 }, rulesText: "Takes the hit. Your first Block each round gives +1 Focus.", flavorText: "Stands in for anyone.", weakness: "Speed 1." }, personnel: personnel([{ context: "general", text: "(stands there)" }]) });
drop("fighters", "bad-fighter/fighter.json", "{ \"fighter\": \"Oops\", }");
drop("fighters", "wrong-folder/fighter.json", { ...alice, fighter: "Quark", card: { ...alice.card, name: "Quark the Test Examiner" } });

// Errata: an existing card's named fields only.
drop("errata", "ddb-atk-core-001.json", { catalogId: "DDB-ATK-CORE-001", reason: "Printing 2.5: cheaper.", set: { cost: 3, flavor: "Escalated, at a discount." } });
drop("errata", "ddb-chr-core-033.json", { catalogId: "DDB-CHR-CORE-033", reason: "Speed and Tempo tuning.", set: { stats: { Speed: 2 } } });
drop("errata", "bad-errata.json", { catalogId: "DDB-ATK-ZZZ-999", reason: "No such card.", set: { cost: 2 } });
drop("errata", "fighter-field-on-card.json", { catalogId: "DDB-ATK-CORE-002", reason: "Wrong kind.", set: { stats: { HP: 30 } } });
drop("errata", "new-rule-errata.json", { catalogId: "DDB-ATK-CORE-003", reason: "Needs a rule.", set: { effectProgram: [{ trigger: "onAttackDeclared", action: "faxEverything", target: "self" }] } });

// ---------- Picked up: the game's own loaders see the good files ----------

test("every kind's folder is discovered with no code edit (node twin of import.meta.glob)", async () => {
  for (const kind of ["ladder-events", "job-board", "kata-problems", "banter", "voice-lines", "cards", "errata", "statuses", "fighters"]) {
    const files = (await import(`#drop-ins/${kind}`)).default;
    assert.ok(files.length >= 1, `${kind}: ${files.length} files`);
    assert.ok(files.every((file) => file.path.startsWith(`content/additions/${kind}/`)), kind);
  }
});

test("the Job Board, Kata Problems and the Ladder deck merge the dropped-in entries", async () => {
  const { contractById } = await import("../../app/today/job-board.ts");
  assert.equal(contractById("zz-lost-stapler")?.title, "The Lost Stapler");
  const { kataProblemById, KATA_SETS } = await import("../../app/learn/kata-catalog.ts");
  assert.equal(kataProblemById("sp-kata-19")?.title, "Open-Door Policy, Again");
  assert.equal(KATA_SETS[0].forms.find((form) => form.number === 4)?.title, "Overtime", "a problem past the last Form opens a new one");
  const { mergeById, withVoiceLines } = await import("../../engine/content/drop-ins.mjs");
  const deck = mergeById(read("content/ladder-events.json").events, (await import("#drop-ins/ladder-events")).default);
  assert.ok(deck.some((event) => event.id === "zz-printer-jam"));
  const voice = withVoiceLines(read("app/data/living-dojo/voices/DDB-CHR-CORE-001.json"), (await import("#drop-ins/voice-lines")).default);
  assert.ok(voice.lines.some((line) => line.id === "DDB-CHR-CORE-001-add-001" && line.delivery === "spoken"));
  const banter = mergeById(read("content/world-banter.json").lines, (await import("#drop-ins/banter")).default);
  assert.ok(banter.some((line) => line.id === "zz-world-steve-1"));
});

// ---------- Validated: content:check in plain words ----------

const messagesOf = (result, path) => result.files.get(path) ?? [];
const textOf = (result, path) => messagesOf(result, path).map((item) => `${item.level}: ${item.text} Fix: ${item.fix ?? ""}`).join("\n");

test("content:check passes good drop-ins and explains each broken one (file, field, fix)", async () => {
  const { checkContent, formatReport } = await import("../../scripts/check/content-check.mjs");
  const result = await checkContent({ additionsDir: ADDITIONS, story: false, art: false });
  const at = (kind, name) => `content/additions/${kind}/${name}`;
  const ready = (kind, name) => assert.ok(messagesOf(result, at(kind, name)).every((item) => item.level === "ok"), textOf(result, at(kind, name)));
  const says = (kind, name, level, pattern) => assert.match(textOf(result, at(kind, name)), new RegExp(`${level}: [^\\n]*${pattern.source}`), textOf(result, at(kind, name)));

  ready("ladder-events", "printer-jam.json");
  says("ladder-events", "broken-event.json", "error", /amount/);
  says("ladder-events", "new-rule-event.json", "waiting", /needs a new engine rule/);
  ready("job-board", "batch-1/lost-stapler.json");
  says("job-board", "batch-1/bad-tier.json", "error", /"tier" "easy" is not one of the allowed values/);
  ready("kata-problems", "sp-kata-19.json");
  says("kata-problems", "sp-kata-20.json", "error", /near miss .* wins/);
  ready("banter", "world-lines.json");
  says("banter", "too-long.json", "error", /"text" is 200 characters; the limit is 140/);
  ready("voice-lines", "auntie-parry-add.json");
  says("voice-lines", "bad-context.json", "error", /"lines\[0\]\.context" "lunch" is not one of the allowed values/);
  says("cards", "overtime-stamp.json", "waiting", /runs, but has no catalog ID yet/);
  says("cards", "fax-tornado.json", "waiting", /needs a new engine rule: the engine has no "faxEverything" action/);
  says("cards", "no-name.json", "error", /"name" is missing/);
  says("cards", "no-name.json", "error", /"cost" should be a whole number/);
  says("statuses", "jammed.json", "waiting", /needs a new engine rule: the status "Jammed"/);
  says("statuses", "bad-status.json", "error", /"cap" is 0/);
  says("fighters", "the-dummy/fighter.json", "waiting", /needs a new engine rule: the ability .* has no engine effects yet/);
  says("fighters", "quill-the-test-examiner/fighter.json", "waiting", /playable but has no catalog ID yet/);
  says("fighters", "bad-fighter/fighter.json", "error", /is not valid JSON/);
  says("fighters", "wrong-folder/fighter.json", "error", /the folder is "wrong-folder" but the card is named "Quark the Test Examiner"/);
  says("errata", "ddb-atk-core-001.json", "waiting", /errata for Priority Stamp \(DDB-ATK-CORE-001\): cost 4 → 3, flavor\. Not applied yet/);
  says("errata", "ddb-chr-core-033.json", "waiting", /Speed \d → 2\. Not applied yet/);
  says("errata", "bad-errata.json", "error", /DDB-ATK-ZZZ-999 is no Second Printing card/);
  says("errata", "fighter-field-on-card.json", "error", /stats is a fighter's field/);
  says("errata", "new-rule-errata.json", "waiting", /needs a new engine rule: the engine has no "faxEverything" action/);
  // A duplicate of a base id is an error too.
  drop("job-board", "dup.json", { id: "job-01", title: "Again", tier: "routine", client: "DDB-CHR-CORE-001", opponent: "DDB-CHR-CORE-033", brief: "Again." });
  const again = await checkContent({ additionsDir: ADDITIONS, story: false, art: false });
  assert.match(textOf(again, at("job-board", "dup.json")), /"job-01" is already used by the base file/);
  rmSync(join(ADDITIONS, "job-board", "dup.json"));
  assert.match(formatReport(result), /content:check: \d+ files, \d+ ready, \d+ waiting .*, \d+ with errors/);
});

test("content:check --assign reserves a catalog ID for a new card that runs", async () => {
  const { checkContent } = await import("../../scripts/check/content-check.mjs");
  const result = await checkContent({ additionsDir: ADDITIONS, story: false, art: false, assign: true, now: new Date(2026, 11, 10) });
  const ledger = JSON.parse(readFileSync(join(ADDITIONS, "card-ids.json"), "utf8"));
  assert.match(ledger["Overtime Stamp"], /^DDB-ATK-EXP-\d{3}$/);
  assert.equal(ledger["Fax Tornado"], undefined, "a card waiting for an engine rule still gets an ID only when it runs");
  assert.match(textOf(result, "content/additions/cards/overtime-stamp.json"), /will be DDB-ATK-EXP-\d{3}; it is not in the printing yet/);
  const fighterIds = JSON.parse(readFileSync(join(ADDITIONS, "fighter-ids.json"), "utf8"));
  QUILL = fighterIds["Quill the Test Examiner"].catalogId;
  assert.equal(fighterIds["Quill the Test Examiner"].addedWeek, "2026-W51", "the ledger records the first week that starts after the ID was given (Dec 10 is in 2026-W50)");
  assert.match(QUILL, /^DDB-CHR-CORE-\d{3}$/);
  assert.ok(!BASE_ROSTER.includes(QUILL), "a new fighter never takes a base fighter's ID");
  assert.match(textOf(result, "content/additions/fighters/quill-the-test-examiner/fighter.json"), new RegExp(`playable and will be ${QUILL}; it is not in the roster yet`));
  // An examiner takes the ID its level-30 reward reserved; anyone else the next free number.
  const { proposeFighterId } = await import("../../engine/content/fighter-import.mjs");
  const reserved = [{ catalogId: "DDB-CHR-CORE-042", name: "The Crash Test Dummy, Examiner" }, { catalogId: "DDB-CHR-CORE-043", name: "Alice, Examiner" }];
  assert.equal(proposeFighterId({ fighter: "Alice", card: { name: "Alice the Examiner" } }, reserved, new Set()), "DDB-CHR-CORE-043");
  assert.equal(proposeFighterId({ fighter: "Quill", card: { name: "Quill the Examiner" } }, reserved, new Set(["DDB-CHR-CORE-041"])), "DDB-CHR-CORE-044");
});

// ---------- The importer and errata, end to end ----------

test("a playable dropped-in fighter joins the catalog, the effect registry, a real match and the Personnel files", async () => {
  const { fighterDrops } = await import("../../scripts/drop-ins/fighter-drops.mjs");
  const { catalogWithFighters, personnelRecords } = await import("../../engine/content/fighter-import.mjs");
  const { expectedCardEffectAggregate } = await import("../../scripts/lib/card-effect-registry.mjs");
  const drops = fighterDrops(ADDITIONS);
  assert.ok(drops.fighters.some(({ catalogId }) => catalogId === QUILL), "the playable fighter with an ID is imported");
  assert.ok(!drops.fighters.some(({ fighter }) => fighter.fighter === "The Dummy"), "a fighter whose ability has no engine effects is not");
  const catalog = catalogWithFighters(read("content/cards.json"), drops);
  const row = catalog.cards.find((card) => card.catalogId === QUILL);
  assert.equal(row.name, "Quill the Test Examiner");
  assert.equal(row.addedWeek, "2026-W51", "week-keyed draws (the Quarterly Review) deal it from its added week on");
  assert.deepEqual(row.stats, { "Starting HP": "26", ATK: "3", DEF: "4", Speed: "3" });
  assert.equal(catalog.total, catalog.cards.length);
  assert.equal(catalog.cards.find((card) => card.catalogId === "DDB-CHR-CORE-033").stats.Speed, "2", "fighter errata patch the base catalog");
  const { aggregate } = await expectedCardEffectAggregate();
  assert.ok(aggregate.cards[QUILL]?.effects.length, "the ability is in the validated effect registry");

  const { loadGameData } = await import("../../engine/rules-loader.mjs");
  const { createSecondPrintingData, SecondPrintingGame } = await import("../../engine/game.mjs");
  const base = await loadGameData();
  const cards = [...base.cards, row];
  const cardEffectById = new Map(base.cardEffectById).set(QUILL, aggregate.cards[QUILL]);
  const runtime = read("content/editions/second-printing/runtime.json");
  const data = createSecondPrintingData({ ...base, cards, byId: new Map(cards.map((card) => [card.catalogId, card])), cardEffectById, cardEffects: { ...base.cardEffects, cards: Object.fromEntries(cardEffectById) } }, { cards: runtime.cards, programs: runtime.programs, statuses: read("content/editions/second-printing/statuses.json"), learnedCombos: runtime.learnedCombos, tempo: runtime.tempo });
  const result = new SecondPrintingGame(data, { seed: 4301, characters: [QUILL, "DDB-CHR-CORE-033"] }).run();
  assert.equal(result.invariantFailures.length, 0);
  assert.equal(result.unsupportedEffects, 0);

  const names = new Map([["auntie parry", "DDB-CHR-CORE-001"], ["quill", QUILL], ["quill the test examiner", QUILL]]);
  const { dossier, voice, indexEntry } = personnelRecords(drops.fighters.find(({ catalogId }) => catalogId === QUILL).fighter, QUILL, names);
  assert.equal(dossier.relationships[0].targetId, "DDB-CHR-CORE-001");
  assert.deepEqual(dossier.conversations[0].turns.map((turn) => turn.speakerId), [QUILL, "DDB-CHR-CORE-001", QUILL]);
  assert.equal(dossier.profile.classified.length, 2);
  assert.equal(voice.lines[0].context, "victory");
  assert.deepEqual(voice.rivals, ["DDB-CHR-CORE-001"]);
  assert.equal(indexEntry.name, "Quill the Test Examiner");
});

test("card errata are laid over the published model by the printing build: only the named fields change", async () => {
  const { execFileSync } = await import("node:child_process");
  const out = execFileSync(process.execPath, ["--input-type=module", "-e", `
    process.env.PAPERFU_ADDITIONS_DIR = ${JSON.stringify(ADDITIONS)};
    const { readDropIns } = await import("./scripts/drop-ins/read.mjs");
    const { dropInEntries } = await import("./engine/content/drop-ins.mjs");
    console.log(JSON.stringify(dropInEntries(readDropIns("errata")).map(({ entry }) => entry.catalogId)));`], { cwd: new URL("../..", import.meta.url), encoding: "utf8" });
  assert.ok(JSON.parse(out).includes("DDB-ATK-CORE-001"));
  const { modelsWithErrata } = await import("../../engine/content/drop-ins.mjs");
  const models = read("content/editions/second-printing/source/published-models.json").models;
  const files = (await import("#drop-ins/errata")).default;
  const patched = modelsWithErrata(models, files, (set) => !set.effectProgram);
  const before = models.find((model) => model.sourceCatalogId === "DDB-ATK-CORE-001");
  const after = patched.find((model) => model.sourceCatalogId === "DDB-ATK-CORE-001");
  assert.deepEqual([after.cost, after.flavor, after.power, after.rules, after.sourceCatalogId], [3, "Escalated, at a discount.", before.power, before.rules, "DDB-ATK-CORE-001"]);
  assert.equal(patched.find((model) => model.sourceCatalogId === "DDB-ATK-CORE-003"), models.find((model) => model.sourceCatalogId === "DDB-ATK-CORE-003"), "an errata needing a new engine rule is not applied");
  assert.equal(patched.find((model) => model.sourceCatalogId === "DDB-ATK-CORE-002").guard, models.find((model) => model.sourceCatalogId === "DDB-ATK-CORE-002").guard);
  // The build itself, in check mode, against the temporary folder: it reads the errata and still builds.
  const report = execFileSync(process.execPath, ["scripts/build/build-cards.mjs", "--check"], { cwd: new URL("../..", import.meta.url), encoding: "utf8", env: { ...process.env, PAPERFU_ADDITIONS_DIR: ADDITIONS } });
  assert.match(report, /Second Printing: \d+ cards/);
});

// ---------- Story packages and art ----------

test("a Story package's drop-in folders (perks/, deskItems/, dice/, events/sets/) are read and checked", async (t) => {
  const { loadPackageDir } = await import("../../scripts/lib/story-package-fs.mjs");
  const { checkContent } = await import("../../scripts/check/content-check.mjs");
  const packages = join(TMP, "packages");
  cpSync(new URL("../../content/story/packages/act-one-invoices", import.meta.url), join(packages, "act-one-invoices"), { recursive: true });
  const storyAdditions = join(TMP, "story-additions");
  cpSync(ADDITIONS, storyAdditions, { recursive: true });
  cpSync(new URL("../../content/additions/job-board", import.meta.url), join(storyAdditions, "job-board"), { recursive: true });
  process.env.PAPERFU_ADDITIONS_DIR = storyAdditions;
  t.after(() => { process.env.PAPERFU_ADDITIONS_DIR = ADDITIONS; });
  const pkg = join(packages, "act-one-invoices");
  mkdirSync(join(pkg, "perks"), { recursive: true }); mkdirSync(join(pkg, "dice"), { recursive: true }); mkdirSync(join(pkg, "events", "sets"), { recursive: true });
  writeFileSync(join(pkg, "perks", "zz-batch.json"), JSON.stringify([{ id: "perk-zz-filing", name: "Filing Habit", text: "+2 max HP.", rarity: "common", tags: ["guard"], effects: [{ kind: "maxHp", amount: 2 }] }]));
  writeFileSync(join(pkg, "dice", "zz-batch.json"), JSON.stringify({ id: "zz-steady", name: "Steady die", faces: [2, 2, 3, 3, 4, 4], text: "Never too far, never too near." }));
  const raw = loadPackageDir(pkg);
  assert.ok(raw.perks.some((perk) => perk.id === "perk-zz-filing"), "the dropped perk is read after perks.json");
  assert.ok(raw.dice.some((die) => die.id === "zz-steady"));
  const clean = await checkContent({ additionsDir: storyAdditions, storyPackagesDir: packages, art: false });
  assert.ok(textOf(clean, "content/story/packages/act-one-invoices").startsWith("ok:"), textOf(clean, "content/story/packages/act-one-invoices"));
  const global = JSON.parse(readFileSync(join(pkg, "events", "global.json"), "utf8"));
  writeFileSync(join(pkg, "events", "sets", "zz-broken.json"), JSON.stringify({ id: "zz-broken", label: "Broken set", events: [{ ...global[0], id: "zz-no-walk", options: global[0].options.filter((option) => !option.walkAway) }] }));
  const broken = await checkContent({ additionsDir: storyAdditions, storyPackagesDir: packages, art: false });
  assert.match(textOf(broken, "content/story/packages/act-one-invoices"), /error: .*zz-no-walk/);
});

/** A WebP header (VP8X) of the given size: enough for the format and size checks. */
function webp(width, height) {
  const bytes = Buffer.alloc(40);
  bytes.write("RIFF", 0, "ascii"); bytes.writeUInt32LE(32, 4); bytes.write("WEBP", 8, "ascii"); bytes.write("VP8X", 12, "ascii");
  bytes.writeUIntLE(width - 1, 24, 3); bytes.writeUIntLE(height - 1, 27, 3);
  return bytes;
}

test("art drops are checked for format, size, name and reference", async () => {
  const { checkContent } = await import("../../scripts/check/content-check.mjs");
  const art = join(TMP, "art");
  const cards = join(art, "app/assets/editions/second-printing");
  const sprites = join(art, "app/assets/fighters/auntie-parry/sprites");
  const backdrops = join(art, "app/assets/locations/backdrops");
  for (const dir of [cards, sprites, backdrops]) mkdirSync(dir, { recursive: true });
  writeFileSync(join(cards, "ddb-atk-core-001.webp"), webp(640, 480));
  writeFileSync(join(cards, "ddb-atk-core-002.webp"), webp(1536, 1152));
  writeFileSync(join(cards, "ddb-atk-zzz-999.webp"), webp(640, 480));
  writeFileSync(join(sprites, "01-ready-stance.webp"), webp(1147, 1372));
  writeFileSync(join(sprites, "02-moonwalk.webp"), webp(1147, 1372));
  writeFileSync(join(backdrops, "copy-room.webp"), Buffer.from("\x89PNG\r\n\x1a\n0000IHDR\x00\x00\x06\x88\x00\x00\x03\xad", "latin1"));
  writeFileSync(join(cards, "ddb-atk-core-003.png"), Buffer.from("\x89PNG\r\n\x1a\n0000IHDR\x00\x00\x06\x00\x00\x00\x04\x80", "latin1"));
  const result = await checkContent({ additionsDir: ADDITIONS, story: false, artRoot: art });
  const of = (path) => textOf(result, path);
  assert.equal(of("app/assets/editions/second-printing/ddb-atk-core-001.webp"), "");
  assert.match(of("app/assets/editions/second-printing/ddb-atk-core-002.webp"), /is 1536x1152; card art must be exactly 640x480/);
  assert.match(of("app/assets/editions/second-printing/ddb-atk-zzz-999.webp"), /no card has the ID DDB-ATK-ZZZ-999/);
  assert.equal(of("app/assets/fighters/auntie-parry/sprites/01-ready-stance.webp"), "");
  assert.match(of("app/assets/fighters/auntie-parry/sprites/02-moonwalk.webp"), /pose "moonwalk"/);
  assert.match(of("app/assets/locations/backdrops/copy-room.webp"), /is png; location backdrop must be webp/);
  // A PNG master waits for the art intake (scripts/build/art-intake.mjs), which CI runs on the next push to main.
  assert.match(of("app/assets/editions/second-printing/ddb-atk-core-003.png"), /converted on the next push/);
  assert.ok(result.files.get("app/assets/editions/second-printing/ddb-atk-core-003.png").every((item) => item.level === "waiting"));
});

test("the repository's own content passes content:check", async () => {
  delete process.env.PAPERFU_ADDITIONS_DIR;
  const { checkContent, formatReport } = await import("../../scripts/check/content-check.mjs");
  const result = await checkContent({ additionsDir: new URL("../../content/additions", import.meta.url).pathname });
  assert.equal(result.counts.error, 0, formatReport(result));
  process.env.PAPERFU_ADDITIONS_DIR = ADDITIONS;
});

test("a missing art folder or Story packages folder is an error, not a check of nothing", async () => {
  const { checkContent, ART_FOLDERS } = await import("../../scripts/check/content-check.mjs");
  const art = join(TMP, "art-missing");
  const [gone, awaited] = [ART_FOLDERS.find((folder) => !folder.awaitingArt), ART_FOLDERS.find((folder) => folder.awaitingArt)];
  for (const folder of ART_FOLDERS.filter((entry) => entry !== gone && entry !== awaited)) mkdirSync(join(art, folder.dir), { recursive: true });
  const result = await checkContent({ additionsDir: ADDITIONS, story: false, artRoot: art });
  assert.match(textOf(result, gone.dir), /^error: is missing/);
  assert.match(textOf(result, awaited.dir), /^waiting: has no .* files yet/, "a drop folder still waiting for its art shows as waiting");
  assert.equal(ART_FOLDERS.filter((folder) => folder !== gone && folder !== awaited && textOf(result, folder.dir)).length, 0, "only the absent folders are reported");
  const noPackages = await checkContent({ additionsDir: ADDITIONS, art: false, storyPackagesDir: join(TMP, "no-such-packages") });
  assert.match(textOf(noPackages, "content/story/packages"), /is missing/);
});
