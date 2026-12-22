// The shape-language card faces (docs/card-faces-plan.md): the type mapping, labelled numbers, the one-line effect
// generated from card data, why-chips, and the two-tier card styles (faces unlocked by level, prints by stamps).
// Presentation only: these read the canonical card data and never change it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BADGE_PATHS, FRAMES, ICON_PATHS, familyOf, frameOf, spineWord } from "../../app/cards/card-frame.ts";
import { faceModel, faceSpeech, keyStatOf, limitOf, seriesLine, zoneWordOf } from "../../app/cards/card-face-model.ts";
import { phraseStep, summarize } from "../../app/cards/card-summary.ts";
import { NOT_NOW, handReasons, marketWhy, stateSpeech, whyChip, whySentence } from "../../app/mat/why-chip.ts";
import { WHY_NOT_KINDS } from "../../engine/why-not.mjs";
import { CARD_FACES, CARD_PRINTS, faceIdOf, faceRequirement, faceUnlocked, migrateFaceRecord, parseFaceRecord, printOf, wornFace } from "../../app/cards/card-style-rules.ts";
import { recordSpec } from "../../app/platform/save-manifest.ts";
import { middleFaceSoftBreak, narrowFaceSoftBreak, softBreak } from "../../app/cards/card-name-breaks.ts";
import ts from "typescript";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { importTranspiled } from "../helpers/import-transpiled.mjs";
import { tableMatSource, phoneMatSource } from "../helpers/mat-source.mjs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const cards = JSON.parse(read("content/editions/second-printing/cards.json")).cards;
const programs = JSON.parse(read("content/editions/second-printing/effects.json")).programs;
const stamps = JSON.parse(read("content/card-stamps.json"));
const globals = read("app/ui/globals.css");
const byName = (name) => cards.find((card) => card.name === name);
const HAND_FAMILIES = new Set(["attack", "defense", "kata", "weapon", "armor", "gear", "consumable", "reaction", "junk"]);
const handCards = cards.filter((card) => HAND_FAMILIES.has(familyOf(card.designType)));

// ---------- Type mapping ----------

test("every designType in the Second Printing has a family and a frame", () => {
  for (const type of new Set(cards.map((card) => card.designType))) {
    const frame = frameOf(type);
    assert.ok(FRAMES[frame.family], `${type} has a frame`);
    assert.ok(BADGE_PATHS[frame.badge] && ICON_PATHS[frame.icon], `${type} has drawable shapes`);
  }
  assert.equal(familyOf("Something New"), "gear", "an unknown type reads as Gear");
});

test("the badge silhouette is the type: burst, shield, ribbon, tag, stub, seal", () => {
  const badge = (type) => frameOf(type).badge;
  assert.equal(badge("Attack"), "burst");
  assert.equal(badge("Defense"), "shield");
  assert.equal(badge("Kata"), "ribbon");
  assert.equal(badge("Weapon"), "tag");
  assert.equal(badge("Armor"), "tag");
  assert.equal(badge("Consumable"), "stub");
  assert.equal(badge("Learned Combo"), "seal");
  // The families a player tells apart in the hand each have their own silhouette, spine pattern and spine word.
  const groups = ["Attack", "Defense", "Kata", "Weapon", "Consumable", "Learned Combo"].map(frameOf);
  assert.equal(new Set(groups.map((frame) => frame.badge)).size, groups.length);
  assert.equal(new Set(groups.map((frame) => frame.silhouette)).size, groups.length);
  assert.equal(new Set(groups.map((frame) => frame.spine)).size, groups.length - 1, "only Weapon and Consumable share the stitched spine");
  assert.equal(new Set(Object.values(BADGE_PATHS)).size, Object.keys(BADGE_PATHS).length, "no two badge shapes are the same path");
});

test("only Attack, Defense, Weapon and Armor carry a badge number (no number on Katas, Consumables or Combos)", () => {
  const numbered = Object.values(FRAMES).filter((frame) => frame.numbered).map((frame) => frame.family).sort();
  assert.deepEqual(numbered, ["armor", "attack", "defense", "weapon"]);
});

test("the spine word is the type in capitals, with the two long names shortened", () => {
  assert.equal(spineWord("Attack"), "ATTACK");
  assert.equal(spineWord("Learned Combo"), "COMBO");
  assert.equal(spineWord("Reaction Item"), "REACTION");
  assert.equal(spineWord("Boss Technique"), "BOSS");
});

test("the face never branches on a card ID or name", () => {
  for (const file of ["app/cards/card-frame.ts", "app/cards/card-face-model.ts", "app/cards/card-summary.ts", "app/mat/why-chip.ts", "app/cards/card-face-standard.tsx", "app/cards/card-face-two-faces.tsx", "app/cards/card-face.tsx", "app/mat/phone-hand-card.tsx"]) {
    const source = read(file);
    assert.doesNotMatch(source, /DDB-[A-Z]{3}-|PF-[A-Z]\d|catalogId\s*===|\.name\s*===/, `${file} keys on data, not on a card`);
  }
});

test("type colours are their own tokens in both themes and never alias the accent", () => {
  const lightRoot = globals.slice(globals.indexOf(":root {"), globals.indexOf(':root[data-theme="dark"] {'));
  const darkRoot = globals.slice(globals.indexOf(':root[data-theme="dark"] {'), globals.indexOf(':root[data-accent="cobalt"]'));
  const tokens = [...new Set([...globals.matchAll(/(--pf-type-[\w-]+)\s*:/g)].map((match) => match[1]))];
  assert.ok(tokens.length >= 14, "the type tokens exist");
  for (const token of tokens) {
    assert.match(lightRoot, new RegExp(`${token}\\s*:`), `${token} is defined by day`);
    assert.match(darkRoot, new RegExp(`${token}\\s*:`), `${token} is defined at night`);
  }
  for (const [, value] of globals.matchAll(/--pf-type-[\w-]+\s*:\s*([^;]+);/g)) assert.doesNotMatch(value, /--pf-(action|blue|violet|guard)/, "the accent setting must not recolour a type");
  const faceCss = read("app/cards/card-face-standard.css");
  assert.doesNotMatch(faceCss, /--pf-guard\b/, "green is no card type");
});

// ---------- Labelled numbers ----------

test("every numbered hand card shows its rail's power value with that cell's own label as the word", () => {
  let counted = 0;
  for (const card of handCards) {
    const frame = frameOf(card.designType);
    const key = keyStatOf(card, frame);
    const power = card.rail.find((cell) => cell.role === "power");
    if (!frame.numbered) { assert.equal(key, null, `${card.catalogId} has no badge number`); continue; }
    counted += 1;
    assert.deepEqual(key, { value: String(power.value), word: power.label.toUpperCase() }, card.catalogId);
  }
  assert.ok(counted > 250, "Attacks, Defenses, Weapons and Armor were all checked");
  assert.deepEqual(keyStatOf(byName("Priority Stamp"), frameOf("Attack")), { value: "2", word: "POWER" });
  assert.equal(keyStatOf(cards.find((card) => card.designType === "Weapon"), frameOf("Weapon")).word, "ATK BONUS");
  assert.match(keyStatOf(cards.find((card) => card.designType === "Weapon"), frameOf("Weapon")).value, /^\+\d$/, "a Weapon keeps its sign");
  assert.equal(keyStatOf(cards.find((card) => card.designType === "Armor"), frameOf("Armor")).word, "ARMOR DEF");
});

test("the zone is a word, and only on cards whose zone rail says Zone", () => {
  assert.equal(zoneWordOf(byName("Priority Stamp")), "HIGH");
  for (const card of handCards) {
    const zone = zoneWordOf(card);
    if (["Attack", "Defense"].includes(card.designType)) assert.match(zone, /^(HIGH|MID|LOW|ANY)$/, card.catalogId);
    else assert.equal(zone, null, `${card.catalogId} (${card.designType}) shows no zone word`);
  }
});

test("a limit that says nothing is left off", () => {
  assert.equal(limitOf("NO LIMIT"), null);
  assert.equal(limitOf("NO LIMIT · NO LIMIT"), null);
  assert.equal(limitOf("ONCE / TURN"), "ONCE / TURN");
});

test("the accessible name says the type, the labelled number, the effect, Focus and whether it plays now", () => {
  const card = byName("Margin Cutter");
  const model = faceModel(card, programs[card.catalogId]);
  const speech = faceSpeech(card, model, { playable: true });
  assert.match(speech, /^Margin Cutter\. Attack, \d Power, (High|Mid|Low|Any)\. Hit: give 1 Paper Cut\. Focus \+\d\. Playable now\.$/);
  assert.match(faceSpeech(card, model, { playable: false, why: { kind: "zone", incoming: "High" } }), /Not playable now: not high\.$/);
  assert.doesNotMatch(faceSpeech(card, model), /playable/i, "outside a match a face has no state");
});

// ---------- One-line effects from data ----------

test("the one-line effect follows the grammar: when, then effects; give is theirs, gain is yours", () => {
  assert.equal(summarize(programs[byName("Margin Cutter").catalogId], "attack"), "Hit: give 1 Paper Cut");
  assert.equal(summarize(programs[byName("Spare Wrap").catalogId], "consumable"), "Heal 2, gain 1 Barrier", "Consumables leave out Play:");
  assert.equal(summarize(programs[byName("Thumbtack Dispenser").catalogId], "weapon"), "Attacks +1 Power · High hit: give 1 Stapled");
  assert.match(summarize(programs[byName("Fortress Evacuation Drill").catalogId], "kata"), / · 1\/turn$/, "a per-turn limit is printed");
  assert.equal(phraseStep({ action: "applyStatus", target: "self", status: "Barrier", amount: 2 }), "gain 2 Barrier");
  assert.equal(phraseStep({ action: "applyStatus", target: "opponent", status: "Ink Blot", amount: 1 }), "give 1 Ink Blot");
});

test("the one-line effect is all or nothing", () => {
  assert.equal(summarize([{ trigger: "onHit", action: "draw", amount: 1 }, { trigger: "onHit", action: "somethingNew" }], "attack"), null);
  assert.equal(summarize([], "attack"), null);
  assert.equal(summarize(undefined, "attack"), null);
});

test("the generator phrases at least 429 of the 445 hand-type cards, and never prints a placeholder", () => {
  const phrased = handCards.map((card) => summarize(programs[card.catalogId], familyOf(card.designType))).filter(Boolean);
  assert.equal(handCards.length, 445);
  assert.ok(phrased.length >= 429, `phrased ${phrased.length} of ${handCards.length}`);
  for (const line of phrased) assert.doesNotMatch(line, /undefined|null|NaN|\[object/, line);
});

test("a forged card's one-line effect comes from its own effects, not a catalog lookup", () => {
  const forged = { catalogId: "FORGE", name: "Desk Chop", designType: "Attack", rail: [{ label: "Power", value: "3", role: "power" }], program: [{ trigger: "onHit", action: "draw", target: "self", amount: 2 }] };
  assert.equal(faceModel(forged).summary, "Hit: draw 2");
});

// ---------- Why-chips ----------

test("why-chips are a fixed vocabulary of at most two words of at most eight letters", () => {
  const windows = ["Initiate", "Yell", "Ascend", "Defense"].map((window) => ({ kind: "timing", window }));
  const zones = ["High", "Mid", "Low"].map((incoming) => ({ kind: "zone", incoming }));
  const staples = ["High", "Mid", "Low"].map((zone) => ({ kind: "stapled", zone }));
  const bans = ["playAttack", "playKata"].map((action) => ({ kind: "restricted", action, source: "X", until: "thisTurnEnd" }));
  const reasons = [...WHY_NOT_KINDS.filter((kind) => !["zone", "timing", "stapled"].includes(kind)).map((kind) => ({ kind })), ...staples, ...bans, ...zones, ...windows];
  const chips = reasons.map(whyChip);
  assert.deepEqual(chips.slice(-12), ["STAPLED HIGH", "STAPLED MID", "STAPLED LOW", "ATTACKS DONE", "NO KATAS", "NOT HIGH", "NOT MID", "NOT LOW", "IN INITIATE", "IN YELL", "IN ASCEND", "ON DEFENSE"]);
  assert.equal(new Set(chips).size, chips.length, "every reason has its own words");
  for (const chip of chips) {
    const words = chip.split(" ");
    assert.ok(words.length <= 2 && words.every((word) => word.length <= 8), chip);
  }
});

test("every reason the engine can give has words in content/why-chips.json", () => {
  const words = JSON.parse(read("content/why-chips.json"));
  for (const kind of WHY_NOT_KINDS.filter((kind) => kind !== "timing")) assert.ok(words.reasons[kind]?.chip && words.reasons[kind]?.sentence, kind);
  for (const window of ["Initiate", "Yell", "Ascend", "Defense"]) assert.ok(words.timing[window]?.chip && words.timing[window]?.sentence, window);
  for (const action of ["playAttack", "playKata"]) assert.ok(words.restrictedBy[action]?.chip && words.restrictedBy[action]?.sentence, action);
});

test("a lock says what holds it: the stapled zone, or the card that ended your Attacks and for how long (mat-clunky PR 3)", () => {
  assert.equal(whySentence({ kind: "stapled", zone: "High" }, { designType: "Attack" }), "Can't play: you're Stapled to High. Only a High Attack can be played, and you have no other card to discard to pull the staple.");
  const ban = { kind: "restricted", action: "playAttack", source: "DDB-X", sourceName: "Weaponized Serenity", until: "thisTurnEnd" };
  assert.equal(whyChip(ban), "ATTACKS DONE");
  assert.equal(whySentence(ban, { designType: "Attack" }), "Can't play: Weaponized Serenity ended your Attacks this Yell.");
  assert.equal(whySentence({ ...ban, until: "somethingNew" }, {}), "Can't play: Weaponized Serenity ended your Attacks for now.", "an end the words don't know reads 'for now'");
  assert.equal(whyChip({ kind: "restricted" }), "LOCKED", "a restriction with no card behind it keeps the general words");
  assert.equal(stateSpeech({ playable: false, why: { kind: "stapled", zone: "Low" } }), "Not playable now: stapled low.");
});

test("the lifted card says why as a sentence, in the card's own words", () => {
  assert.equal(whySentence({ kind: "zone", incoming: "High" }, { designType: "Defense", zone: "Low" }), "Can't play: the incoming strike is High, and this Defense covers Low.");
  assert.equal(whySentence({ kind: "zone", incoming: "High" }, { zone: "Low" }), "Can't play: the incoming strike is High, and this card covers Low.", "a raster card has no design type");
  assert.equal(whySentence({ kind: "timing", window: "Yell" }, { designType: "Attack" }), "Can't play now: play it in your Yell.");
  assert.equal(whySentence(NOT_NOW, { designType: "Kata" }), "Can't play this right now.");
  assert.equal(stateSpeech({ playable: false, why: NOT_NOW }), "Not playable now.");
  assert.equal(stateSpeech({ playable: false, why: { kind: "their-turn" } }), "Not playable now: their turn.");
});

test("the hand reads its reasons from the engine; a card the engine has no reason for says NOT NOW", () => {
  const card = { instanceId: "a" };
  const game = { winner: null, status: "active", pendingChoice: null, activePlayer: 1, phase: "Yell", players: [{ id: 0, hand: [card] }, { id: 1, hand: [] }] };
  const why = handReasons(game, 0);
  assert.deepEqual(why("a"), { kind: "their-turn" });
  assert.deepEqual(why("missing"), NOT_NOW);
  assert.deepEqual(why(undefined), NOT_NOW);
  assert.deepEqual(marketWhy(5, 3), { kind: "focus" });
  assert.deepEqual(marketWhy(3, 5), NOT_NOW);
});

// ---------- Card styles: faces by level, prints by stamps ----------

test("three faces: Standard Issue for everyone, Case File and Two Faces opened by Clearance Level", () => {
  assert.deepEqual(CARD_FACES.map(faceIdOf), ["standard", "case-file", "two-faces"]);
  const at = (level, extra = {}) => ({ level, caseFileGranted: false, everything: false, ...extra });
  assert.equal(faceUnlocked("standard", at(1)), true);
  assert.equal(faceUnlocked("case-file", at(1)), false);
  assert.equal(faceUnlocked("case-file", at(2)), true);
  assert.equal(faceUnlocked("two-faces", at(5)), false);
  assert.equal(faceUnlocked("two-faces", at(6)), true);
  assert.equal(faceUnlocked("case-file", at(1, { caseFileGranted: true })), true, "players who had the old face keep it");
  assert.equal(faceUnlocked("two-faces", at(1, { everything: true })), true, "Open Dojo opens every face");
  assert.equal(wornFace("two-faces", at(3)), "standard", "a locked face falls back to Standard Issue");
  assert.equal(faceRequirement("two-faces"), "Level 6");
});

test("the migration is one-time: everyone gets Standard Issue, and saves with history keep Case File open", () => {
  const veteran = migrateFaceRecord(null, true);
  assert.deepEqual(veteran, { face: "standard", caseFileGranted: true, noticeShown: false });
  assert.deepEqual(migrateFaceRecord(null, false), { face: "standard", caseFileGranted: false, noticeShown: true }, "a new player gets no notice");
  const chosen = { face: "case-file", caseFileGranted: true, noticeShown: true };
  assert.equal(migrateFaceRecord(chosen, false), chosen, "an existing record is never rewritten");
  assert.deepEqual(parseFaceRecord(JSON.stringify(chosen)), chosen);
  assert.equal(parseFaceRecord("{\"face\":\"hologram\"}"), null);
  assert.equal(parseFaceRecord("not json"), null);
});

test("the old one-tier values read as prints, and every stamp rung opens a print or the foil", () => {
  assert.equal(printOf("proof"), "plain");
  for (const print of ["plain", "index", "comic", "poster"]) assert.equal(printOf(print), print);
  assert.equal(printOf("hologram"), null);
  assert.deepEqual(CARD_PRINTS.map((print) => print.id), ["plain", "index", "comic", "poster"]);
  for (const rung of stamps.ladder) assert.ok(rung.unlocks === "foil" || printOf(rung.unlocks), `${rung.id} opens ${rung.unlocks}`);
});

test("the face record is in the save manifest, so it syncs and survives the save fixes", () => {
  assert.equal(recordSpec("paper-fu-card-face-v1")?.policy, "setting");
  assert.equal(recordSpec("paper-fu-card-layout-v1")?.policy, "setting");
  assert.equal(recordSpec("paper-fu-card-picks-v1")?.policy, "progress");
});

// ---------- Review fixes: the strip a phone fan leaves, the Market price, the Case File hand ----------

const containerBlock = (css, query) => {
  const start = css.indexOf(`@container pf-face (${query}) {\n  .sf-art`);
  return start < 0 ? "" : css.slice(start, css.indexOf("\n}\n", start));
};

test("in a fan the badge word sits inside the strip, and the spine word never runs under the Focus pill", () => {
  const pip = containerBlock(read("app/cards/card-face-standard.css"), "width < 140px");
  assert.match(pip, /\.pf-fan \.sf-word \{[^}]*left: 2px;[^}]*max-width: var\(--bw\)/, "the word is no wider than the badge, flush with it");
  assert.match(pip, /\.pf-fan \.pf-face:has\(\.sf-word\) \.sf-spine > span \{ display: none; \}/, "a numbered card's word names the type");
  assert.match(pip, /\.sf-spine \{ place-items: start center; \}/, "the spine word starts under the badge");
  assert.match(read("app/cards/card-face-two-faces.css"), /\.pf-fan \.tf-spine:has\(\.tf-label\) \.tf-word \{ display: none; \}/, "Two Faces does the same");
  assert.match(phoneMatSource(), /className="pm-fan pf-fan"/, "the phone hand is a fan");
});

test("a pip card in the Market wears its price at the foot, so the name keeps the head", () => {
  const pip = containerBlock(read("app/cards/card-face-standard.css"), "width < 140px");
  assert.match(pip, /\.sf-price \{ top: auto; bottom: 3px; \}/);
  assert.match(pip, /\.pf-face\[data-price\] \.sf-head \{ padding-right: 0; \}/);
  assert.match(read("app/cards/card-face-two-faces.tsx"), /data-price=\{price \|\| undefined\}/, "Two Faces marks a priced face too");
});

test("faces without a badge keep the hand's index chip; the fan stays whole behind a lifted card", () => {
  const hand = read("app/mat/phone-hand-card.tsx");
  assert.match(hand, /export function useBadgedFace[\s\S]*?hasDigitalFace\(card\) && face !== "case-file"/);
  assert.match(hand, /const mark = badged \? null : rasterIndex\(card\);/);
  assert.match(tableMatSource(), /const badged = useBadgedFace\(card\);/, "the table hand keeps the file tab for Case File");
  const mat = read("app/mat/phone-mat.css");
  assert.doesNotMatch(mat, /\.phone-mat\.has-stand \.pm-fan \{ opacity/, "the fan stays whole while a card stands (mat-clunky PR 1)");
  assert.doesNotMatch(mat, /\.phone-mat\.has-stand \.pm-slot \{ opacity/, "slots no longer fade one by one");
  assert.doesNotMatch(mat, /font-size: 9\.5px/, "the index chip keeps the 10 px floor");
});

// ---------- Second review: names, notes over faces, the Forge mark, the inspector's floor ----------

test("long names break where they read, and the name itself never changes", () => {
  const shy = "\u00ad";
  assert.equal(softBreak("Boardroom Paper Katana"), `Board${shy}room Paper Katana`);
  assert.equal(softBreak("Cable-Management Sweep"), `Cable-Manage${shy}ment Sweep`);
  assert.equal(softBreak("Chestplate"), `Chest${shy}plate`, "never between a pair that opens a syllable (pl)");
  assert.equal(softBreak("Side Kick"), "Side Kick", "short words are left alone");
  for (const card of cards) assert.equal(softBreak(card.name).replaceAll(shy, ""), card.name);
});

test("on the narrowest faces eight-letter words break where they read too: Foot-work, not Footwo-rk", () => {
  const shy = "\u00ad";
  assert.equal(narrowFaceSoftBreak("Footwork Drill"), `Foot${shy}work Drill`, "a compound breaks between its words");
  assert.equal(narrowFaceSoftBreak("Overtime Open-Palm"), `Over${shy}time Open-Palm`);
  assert.equal(narrowFaceSoftBreak("Persistent Knocking Stance"), `Per${shy}sistent Knock${shy}ing Stance`, "before -ing when no syllable opens near the middle");
  assert.equal(narrowFaceSoftBreak("Discount Dim Mak"), `Dis${shy}count Dim Mak`, "after a prefix when no syllable opens near the middle");
  assert.equal(narrowFaceSoftBreak("Keychain Kubotan"), `Key${shy}chain Kubotan`, "before a pair that opens the next syllable (ch)");
  assert.equal(narrowFaceSoftBreak("Lunchbox Breathing"), `Lunch${shy}box Breath${shy}ing`);
  assert.equal(narrowFaceSoftBreak("Kick-Jam Doorstop"), `Kick-Jam Door${shy}stop`, "each part of a hyphenated name is its own word");
  assert.equal(narrowFaceSoftBreak("Weighted Vest"), `Weigh${shy}ted Vest`);
  assert.equal(narrowFaceSoftBreak("Toaster Uppercut"), `Toaster Upper${shy}cut`, "seven letters and fewer are left alone");
  assert.equal(narrowFaceSoftBreak("Suspended Desk Pendulum"), `Suspen${shy}ded Desk Pendu${shy}lum`);
  for (const card of cards) {
    for (const part of narrowFaceSoftBreak(card.name).split(/[^A-Za-z\u00ad]+/)) {
      const pieces = part.split(shy);
      if (part.replaceAll(shy, "").length < 8) assert.equal(pieces.length, 1, `${card.name}: "${part}" stays whole`);
      else assert.ok(pieces.length === 2 && pieces.every((piece) => piece.length >= 3), `${card.name}: "${part}" breaks once, three letters a side`);
    }
  }
});

test("an eight-letter word's break shows only on faces under 90 px, where balance cannot misuse it", () => {
  const shy = "\u00ad";
  assert.equal(softBreak("Sparring Headgear"), "Sparring Headgear", "wider faces keep eight-letter words whole");
  assert.equal(narrowFaceSoftBreak("Sparring Headgear"), `Spar${shy}ring Head${shy}gear`);
  assert.equal(softBreak("Lunchbox Breathing"), `Lunchbox Brea${shy}thing`, "nine letters and up break on every face, by the syllable rules alone");
  const css = read("app/cards/card-face.css");
  assert.match(css, /\.pf-name-narrow \{ display: none; \}/);
  assert.match(css, /@container \(width < 90px\) \{\s*\.pf-name-wide \{ display: none; \}\s*\.pf-name-narrow \{ display: inline; \}\s*\}/);
  for (const face of ["card-face-standard.tsx", "card-face-two-faces.tsx", "character-card.tsx"]) assert.match(read(`app/cards/${face}`), /<CardNameHeading name=/, `${face} prints its name through CardNameHeading`);
});

test("from 101 to 139 px a nine-letter word fits, so a name of 28 characters or fewer drops its break there", () => {
  const shy = "\u00ad";
  assert.equal(middleFaceSoftBreak("Mandatory Training Video"), "Mandatory Training Video", "not Manda-tory");
  assert.equal(middleFaceSoftBreak("Corporate Conference Room"), `Corporate Confe${shy}rence Room`, "ten letters and up keep their break");
  assert.equal(middleFaceSoftBreak("Eight-Hour Mandatory Meeting"), "Eight-Hour Mandatory Meeting", "28 characters: the middle face's rule");
  assert.equal(middleFaceSoftBreak("Provisional Equipment Seminar"), softBreak("Provisional Equipment Seminar"), "29 characters: every break, to stay inside the clamp");
  for (const card of cards) {
    const middle = middleFaceSoftBreak(card.name);
    assert.equal(middle.replaceAll(shy, ""), card.name);
    if (card.name.length > 28) assert.equal(middle, softBreak(card.name), `${card.name}: a long name keeps main's breaks`);
    else for (const part of middle.split(/[^A-Za-z\u00ad]+/)) assert.equal(part.includes(shy), part.replaceAll(shy, "").length >= 10, `${card.name}: "${part}"`);
  }
  const css = read("app/cards/card-face.css");
  assert.match(css, /\.pf-name-middle \{ display: none; \}/);
  assert.match(css, /@container \(101px <= width < 140px\) \{\s*\.pf-name-wide \{ display: none; \}\s*\.pf-name-middle \{ display: inline; \}\s*\}/);
});

test("the tablet hand's card stays above 101 px at the house tablet size, so its names get the middle face's breaks", () => {
  // Measured 101.67 px at 820 px (docs/decisions/card-name-nine-letter-breaks.md). Under 101 px it would keep every
  // nine-letter break, and balance would misuse them again ("Manda- / tory").
  const [, floor, perViewport, ceiling] = read("app/mat/tablet-mat.css").match(/--qd-card-w: clamp\((\d+(?:\.\d+)?)px, (\d+(?:\.\d+)?)vw, (\d+(?:\.\d+)?)px\);/).map(Number);
  const tabletWidth = 820;
  const cardWidth = Math.min(ceiling, Math.max(floor, (perViewport / 100) * tabletWidth));
  assert.ok(cardWidth >= 101 && cardWidth < 140, `the tablet hand's card is ${cardWidth} px at ${tabletWidth} px`);
});

/** CardNameHeading as plain JS (JSX compiled), its card-name-breaks import pointed at the source file. */
async function loadNameHeading() {
  const source = read("app/cards/card-name-heading.tsx").replace('"./card-name-breaks.ts"', JSON.stringify(new URL("../../app/cards/card-name-breaks.ts", import.meta.url).href));
  const { outputText } = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
  return importTranspiled("card-name-heading-test", "card-name-heading", outputText);
}

test("a face's name heading is read once, as the plain name: no soft hyphen, the second copy display: none", async () => {
  const { CardNameHeading } = await loadNameHeading();
  const heading = (name) => renderToStaticMarkup(h(CardNameHeading, { name, className: "sf-name", long: false }));
  for (const name of ["Footwork Drill", "Boardroom Paper Katana", "Side Kick"]) {
    assert.match(heading(name), new RegExp(`^<h3 class="sf-name" aria-label="${name}">`), `${name}: named by the plain name, not by text with soft hyphens`);
  }
  assert.equal(heading("Footwork Drill"), `<h3 class="sf-name" aria-label="Footwork Drill"><span class="pf-name-wide">Footwork Drill</span><span class="pf-name-narrow">Foot\u00adwork Drill</span><span class="pf-name-middle">Footwork Drill</span></h3>`);
  assert.equal(heading("Side Kick"), `<h3 class="sf-name" aria-label="Side Kick">Side Kick</h3>`, "a name with no eight-letter word is printed once");
  assert.equal(heading("Mandatory Training Video"), `<h3 class="sf-name" aria-label="Mandatory Training Video"><span class="pf-name-wide">Manda\u00adtory Training Video</span><span class="pf-name-narrow">Manda\u00adtory Trai\u00adning Video</span><span class="pf-name-middle">Mandatory Training Video</span></h3>`);
  assert.equal(heading("Breathing Drill"), `<h3 class="sf-name" aria-label="Breathing Drill"><span class="pf-name-wide">Brea\u00adthing Drill</span><span class="pf-name-narrow">Breath\u00ading Drill</span><span class="pf-name-middle">Breathing Drill</span></h3>`);
  assert.equal(heading("Corporate Conference Room"), `<h3 class="sf-name" aria-label="Corporate Conference Room"><span class="pf-name-wide">Corpo\u00adrate Confe\u00adrence Room</span><span class="pf-name-narrow">Corpo\u00adrate Confe\u00adrence Room</span><span class="pf-name-middle">Corporate Confe\u00adrence Room</span></h3>`, "every copy is printed, so a face under 90 px has one to show");
  assert.equal(heading("Provisional Equipment Seminar"), `<h3 class="sf-name" aria-label="Provisional Equipment Seminar">Provi\u00adsional Equip\u00adment Seminar</h3>`, "a long name with no eight-letter word is printed once");
  // display: none takes the copy out of the accessibility tree; a visually hidden copy (clipped, 1 px) would still be read.
  const rules = read("app/cards/card-face.css").replace(/\/\*[\s\S]*?\*\//g, "");
  for (const copy of ["pf-name-wide", "pf-name-narrow", "pf-name-middle"]) {
    for (const rule of rules.match(new RegExp(`[^{}]*\\.${copy}[^{]*\\{[^}]*\\}`, "g")) ?? []) assert.match(rule, /\{ display: (none|inline); \}/, `${copy} is shown or display: none, nothing else: ${rule.trim()}`);
  }
});

test("a Library tile's notes sit under the card, never over its effect line", () => {
  const css = read("app/cards/printing-page.css");
  for (const note of ["sp-tile-pending"]) {
    const rule = css.match(new RegExp(`\\.${note} \\{[^}]*\\}`))?.[0] ?? "";
    assert.doesNotMatch(rule, /position: absolute/, `${note} is laid out under the face`);
    assert.match(rule, /font: 800 10px/, `${note} keeps the 10 px floor`);
  }
  // The old "In … packs" note became the Unfiled folder tab (docs/collection-packs-plan.md section 4): on the Second
  // Printing grid it stands above the card, clear of the face, and its type keeps the 10 px floor.
  const ownership = read("app/collection/ownership-look.css");
  assert.match(ownership, /\.sp-grid \.ownership\) \.ownership-tab \{[^}]*transform: translateY\(-100%\)/);
  assert.match(ownership.match(/\.ownership-tab \{[^}]*\}/)?.[0] ?? "", /font: 700 10px/);
});

test("the Forge's unofficial mark keeps clear of the badge word and the 10 px floor at every size", () => {
  assert.match(read("app/cards/card-face-standard.css"), /\.pf-face\[data-face="standard"\] \.sf-art \.pf-face-forged \{[^}]*top: auto; bottom: 4px;[^}]*font-size: 10px/);
  assert.match(read("app/cards/card-face-two-faces.css"), /\.pf-face\[data-face="two-faces"\] \.tf-art \.pf-face-forged \{[^}]*font-size: 10px/);
});

test("the inspector beside the card keeps the 10 px floor, and a lifted card leaves the fan's why-chips in view", () => {
  assert.doesNotMatch(read("app/cards/card-inspector.css"), /font-size: [6-9](\.\d+)?px/);
  assert.doesNotMatch(read("app/mat/phone-mat.css"), /\.phone-mat\.has-stand \.pm-fan \.sf-why/, "a stood card no longer hides the fan's why-chips (mat-clunky PR 1)");
});

test("the series line says a type once when the design repeats it (Location cards)", () => {
  assert.equal(seriesLine("Location", "Location"), "Location");
  assert.equal(seriesLine("Technique", "Attack"), "Technique · Attack");
  assert.equal(seriesLine(undefined, "Attack"), "Dojo Deckbuilder · Attack");
});
