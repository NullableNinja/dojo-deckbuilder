// The character (fighter) card face (docs/card-faces-plan.md, "Character cards"): the Character frame, stats with
// their words read generically from either printing, the ability summary, examiners, and no ID branching. The
// layout itself (10 px floor, nothing spilling out, nothing under the badge) is measured in a browser by
// scripts/check/character-card-check.mjs over every fighter at every size in both themes. Presentation only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BADGE_PATHS, FRAMES, ICON_PATHS, frameOf } from "../../app/cards/card-frame.ts";
import { characterModel, characterSpeech, characterStats, examinerCharacter, statWord } from "../../app/cards/character-card-model.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const fighters = (path) => JSON.parse(read(path)).cards.filter((card) => card.cardType === "Character");
const FIRST = fighters("content/cards.json");
const SECOND = fighters("content/editions/second-printing/cards.json");
const EXAMINERS = JSON.parse(read("content/fundamentals.json")).examiners.map(examinerCharacter);
const ALL = [...FIRST, ...SECOND, ...EXAMINERS];

test("both printings' fighters and every examiner are covered", () => {
  assert.equal(FIRST.length, 41);
  assert.equal(SECOND.length, 41);
  assert.ok(EXAMINERS.length >= 4);
});

test("the Character family has its own badge, silhouette, spine and colour", () => {
  const fighter = frameOf("Fighter");
  assert.equal(fighter.badge, "crest");
  assert.equal(fighter.colour, "character");
  assert.ok(BADGE_PATHS.crest && ICON_PATHS.person);
  for (const [family, frame] of Object.entries(FRAMES)) {
    if (family === "fighter") continue;
    assert.notEqual(frame.badge, fighter.badge, `${family} wears its own badge`);
    assert.notEqual(frame.silhouette, fighter.silhouette, `${family} has its own silhouette`);
    assert.notEqual(frame.colour, fighter.colour, `${family} has its own colour`);
    if (frame.spine !== "none") assert.notEqual(frame.spine, fighter.spine, `${family} has its own spine`);
  }
});

test("--pf-type-character is its own token in both themes, never the accent", () => {
  const globals = read("app/ui/globals.css");
  const light = globals.slice(globals.indexOf(":root {"), globals.indexOf(':root[data-theme="dark"] {'));
  const dark = globals.slice(globals.indexOf(':root[data-theme="dark"] {'), globals.indexOf(':root[data-accent="cobalt"]'));
  for (const root of [light, dark]) {
    assert.match(root, /--pf-type-character:\s*#[0-9a-f]{6};/);
    assert.match(root, /--pf-type-character-on:\s*#[0-9a-f]{6};/);
  }
  const values = [...globals.matchAll(/--pf-type-(\w+):\s*(#[0-9a-f]{6});/g)].map((match) => match);
  const character = new Set(values.filter((match) => match[1] === "character").map((match) => match[2]));
  for (const match of values) if (match[1] !== "character") assert.ok(!character.has(match[2]), `${match[1]} does not share the character colour`);
});

test("every fighter shows every stat its data has, each number with its word, HP in the badge", () => {
  for (const card of ALL) {
    const model = characterModel(card);
    const stats = [model.badge, ...model.stats];
    assert.equal(model.badge?.word, "HP", `${card.name} leads with HP`);
    assert.equal(stats.length, characterStats(card).length);
    assert.ok(stats.length >= 4, `${card.name} has its stats`);
    for (const stat of stats) {
      assert.match(stat.value, /^\d+$/, `${card.name} ${stat.label} is a number`);
      assert.ok(stat.word.length >= 2 && stat.word === stat.word.toUpperCase(), `${card.name} ${stat.label} has its word`);
    }
  }
});

test("stats are read generically: a rail, else a stats object, in the data's order; a new stat shows with its word", () => {
  assert.equal(statWord("Starting HP"), "HP");
  assert.equal(statWord("Speed"), "SPEED");
  const withTempo = { catalogId: "X", name: "Test", stats: { "Starting HP": "20", ATK: "2", Tempo: "4" } };
  assert.deepEqual(characterStats(withTempo).map((stat) => stat.word), ["HP", "ATK", "TEMPO"]);
  const rail = { catalogId: "X", name: "Test", rail: [{ label: "HP", value: 18 }, { label: "SPEED", value: 3 }], stats: { ATK: "9" } };
  assert.deepEqual(characterStats(rail).map((stat) => `${stat.value} ${stat.word}`), ["18 HP", "3 SPEED"], "the rail wins over the stats object");
  assert.deepEqual(characterStats({ catalogId: "X", name: "T", stats: { HP: "—", ATK: "1" } }).map((stat) => stat.word), ["ATK"], "a blank stat is left out");
});

test("the ability is one line on small cards: the powers' names when it names them, else its text", () => {
  for (const card of [...FIRST, ...SECOND]) {
    const model = characterModel(card);
    assert.ok(model.summary, `${card.name} has a one-line ability`);
    if (model.powers.length > 1) assert.ok(model.powers.every((power) => power.name) && model.summary.includes(" · "), `${card.name} names its belt powers`);
  }
});

test("fighters and examiners each say what they are, never a printing; the tagline is the fighter's own line", () => {
  assert.equal(characterModel(FIRST[0]).series, "DOJO DECKBUILDER · FIGHTER");
  assert.equal(characterModel(SECOND[0]).series, "DOJO DECKBUILDER · FIGHTER");
  assert.equal(characterModel(EXAMINERS[0]).series, "FUNDAMENTALS · EXAMINER");
  assert.equal(characterModel(FIRST[0]).tagline, FIRST[0].flavorText);
});

test("a screen reader hears the fighter, its labelled stats, its ability and its stamps", () => {
  const card = SECOND.find((entry) => entry.rail?.length);
  const speech = characterSpeech(card, characterModel(card), ["STORY LOAN"]);
  assert.match(speech, new RegExp(`^${card.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\. Fighter, \\d+ HP, \\d+ ATK, \\d+ DEF, \\d+ Speed\\. Ability: `));
  assert.match(speech, /Story loan\.$/);
});

test("the character face never branches on a fighter's ID or name, and keeps fighter data out of the shell", () => {
  for (const file of ["app/cards/character-card.tsx", "app/cards/character-card-model.ts", "app/cards/character-card.css"]) {
    assert.doesNotMatch(read(file), /DDB-[A-Z]{3}-|PF-F\d|catalogId\s*===|\.name\s*===|name\.includes|Ducktape/, `${file} keys on data, not on a fighter`);
  }
  assert.doesNotMatch(read("app/cards/character-card.tsx"), /content\/(cards|editions)/, "the face takes its fighter as a prop");
});

test("the face text keeps the 10 px floor in its stylesheet", () => {
  const css = read("app/cards/character-card.css");
  for (const [, size] of css.matchAll(/font-size:\s*([\d.]+)px/g)) assert.ok(Number(size) >= 10, `font-size ${size}px`);
  for (const [, size] of css.matchAll(/--(?:num|name|word):\s*([\d.]+)px/g)) assert.ok(Number(size) >= 10, `size variable ${size}px`);
  for (const [, size] of css.matchAll(/max\(([\d.]+)px/g)) assert.ok(Number(size) >= 4, "floors are real px values");
});

test("every place a fighter is shown as a card wears the character face, and the result never shows the old printed card", () => {
  const places = {
    "app/mat/match-table.tsx": "the mat's fighter inspector",
    "app/result/match-result.tsx": "the match result (the player's own fighter)",
    "app/play/play-setup-fighter-step.tsx": "the Play dossier",
    "app/play/play-setup-parts.tsx": "the Play fighter picker",
    "app/career/personnel-page.tsx": "the Personnel Files, where fighters are browsed (the Card Library holds no fighters)",
    "app/ladder/ladder-fighter-pick.tsx": "the Corporate Ladder pick",
    "app/learn/fundamentals-page.tsx": "the Fundamentals examiners",
    "app/story/story-lead-file.tsx": "Story Mode's Who fights",
    "app/forge/forge-gold-stars.tsx": "the Forge's fighter upgrade",
    "app/cards/card-face.tsx": "any Second Printing fighter dealt to CardFace",
  };
  for (const [file, place] of Object.entries(places)) assert.match(read(file), /<CharacterCard\b/, `${place} (${file}) uses the character card`);
  // The classic mat's result certificate went with the First Printing (cut-over M12): no printed winner raster is left.
  assert.doesNotMatch(read("app/play/play-setup.tsx"), /victory-art-frame/);
  // The match result shows the player's own fighter, win or lose (docs/design/result-page/plan.md), never a raster.
  const result = read("app/result/match-result.tsx");
  assert.match(result, /<CharacterCard fighter=\{me\.character/);
  assert.doesNotMatch(result, /artistUrl/);
  assert.match(read("app/story/story-arc.tsx"), /stamps=\{\["Story loan"\]\}/, "Story Mode's lead wears its Story loan stamp");
});
