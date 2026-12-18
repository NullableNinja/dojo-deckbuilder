// Status moments on the mat (app/mat/status-cues.ts): every status in both printings has an apply animation, and it plays
// with the status's own polarity (from its data, never its name) on whichever side of the table gains it. Owner, Dec 12:
// "I gave myself rush order and got the negative side effect look and then I gave the opponent crumpled and there was
// no animation at all."
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData, SecondPrintingGame, POSITIVE_STATUSES } from "../../engine/game.mjs";
import { MAT_STATUS_IDS, statusPolarity, statusTakesOverAttack, statusVfx } from "../../app/mat/status-cues.ts";
import { arenaMomentsIn } from "../../app/mat/arena-moment.ts";
import { phoneMatSource } from "../helpers/mat-source.mjs";

const read = (path) => JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), "utf8"));
const spStatuses = read("content/editions/second-printing/statuses.json").statuses;
const arenaEffects = read("content/experimental/status-effects.json").effects;
const HUMAN = 0;
const side = (seat) => (seat === HUMAN ? "human" : "computer");

const base = await loadGameData();
const pack = { cards: read("content/editions/second-printing/cards.json").cards, programs: read("content/editions/second-printing/effects.json").programs, statuses: read("content/editions/second-printing/statuses.json") };
const data = createSecondPrintingData(base, pack);
const fighters = base.cards.filter((card) => card.cardType === "Character");

/** The mat events one Second Printing status produces when it lands on `seat`, from the real engine. */
function landing(status, seat) {
  const game = new SecondPrintingGame(data, { seed: 11, characters: [fighters[0], fighters[1]], table: {} });
  const from = game.events.length;
  game.giveStatus(game.players[seat], status, 1, { zone: "High" });
  return game.events.slice(from);
}

test("every Second Printing status lands with an animation of its own polarity, on your side and the opponent's", () => {
  for (const status of Object.keys(spStatuses)) {
    const expected = POSITIVE_STATUSES.has(status) ? "positive" : "negative";
    for (const seat of [0, 1]) {
      const moment = statusVfx(landing(status, seat), side);
      assert.ok(moment, `${status} on seat ${seat} has no mat moment`);
      assert.ok(moment.cue, `${status} has no cue word`);
      assert.equal(moment.status?.polarity, expected, `${status} on seat ${seat} plays the ${moment.status?.polarity} look`);
      assert.equal(moment.status?.side, side(seat), `${status} plays on the fighter who gained it`);
      assert.equal(moment.tone, expected === "positive" ? "boost" : "debuff");
    }
  }
});

test("Rush Order is a boost and Crumpled a debuff, wherever they land (the owner's two reports)", () => {
  assert.equal(statusVfx(landing("Rush Order", HUMAN), side).tone, "boost");
  assert.equal(statusVfx(landing("Crumpled", 1), side).tone, "debuff");
  assert.equal(statusVfx(landing("Crumpled", 1), side).status.side, "computer");
});

test("every status the mat knows (both printings' vocabulary) has a polarity from its data and a landing scene", () => {
  const cardFx = readFileSync(new URL("../../app/mat/arena-card-fx.tsx", import.meta.url), "utf8");
  assert.deepEqual([...MAT_STATUS_IDS].sort(), arenaEffects.map((effect) => effect.id).sort());
  for (const effect of arenaEffects) {
    assert.equal(statusPolarity(effect.id), effect.buff ? "positive" : "negative");
    for (const seat of [0, 1]) {
      const moment = statusVfx([{ type: "arena-effect", kind: "applied", player: seat, effect: effect.id, effectName: effect.name, stacks: 1 }], side);
      assert.equal(moment.status?.polarity, effect.buff ? "positive" : "negative", effect.id);
      assert.equal(moment.status?.side, side(seat));
    }
    // The fighter card's own scene (the desktop mat) for the status landing.
    assert.match(cardFx, new RegExp(`land && effect === "${effect.id}"`), `${effect.id} has no landing scene on the card`);
  }
  // Every Second Printing status maps into that vocabulary (the engine's mat IDs), so none lands silently.
  for (const status of Object.keys(spStatuses)) assert.ok(MAT_STATUS_IDS.includes(landing(status, 0).find((event) => event.type === "arena-effect")?.effect), status);
});

test("a status that helps never takes over an attack's moment; one that hurts the fighter struck does", () => {
  const attack = { type: "attack", attacker: 1, defender: HUMAN, damage: 0 };
  const rush = statusVfx([attack, ...landing("Rush Order", HUMAN)], side);
  assert.equal(statusTakesOverAttack(rush, "human"), false);
  const crumpled = statusVfx([{ ...attack, attacker: HUMAN, defender: 1, damage: 3 }, ...landing("Crumpled", 1)], side);
  assert.equal(statusTakesOverAttack(crumpled, "computer"), true);
  // A debuff the defender hands the striker (On Block) leaves the block's own look.
  const back = statusVfx([attack, ...landing("Crumpled", 1)], side);
  assert.equal(statusTakesOverAttack(back, "human"), false);
});

test("desktop and phone use the same fighter props for all status events in the current beat", () => {
  const phone = phoneMatSource();
  const table = readFileSync(new URL("../../app/mat/match-table.tsx", import.meta.url), "utf8");
  for (const surface of [phone, table]) {
    assert.match(surface, /moment\.player === seat\.id/);
    assert.match(surface, /arenaCardDecor\(seat\.arena/);
  }
  const events = [...landing("Rush Order", 0), { type: "attack" }, ...landing("Crumpled", 1), { type: "arena-effect", kind: "tick", player: 1, effect: "burn", amount: 2 }];
  const moments = arenaMomentsIn(events, 15);
  assert.deepEqual(moments.map(({ index, player, kind, effect, amount }) => [index, player, kind, effect, amount]), [
    [16, 0, "applied", "haste", undefined], [19, 1, "applied", "brittle", undefined], [20, 1, "tick", "burn", 2],
  ]);
});

test("spending Denied calls out reduced Focus", () => {
  const event = { type: "arena-effect", kind: "ended", player: 0, effect: "denied", effectName: "Denied", reason: "denied" };
  assert.equal(statusVfx([event], side).cue, "FOCUS REDUCED");
});
