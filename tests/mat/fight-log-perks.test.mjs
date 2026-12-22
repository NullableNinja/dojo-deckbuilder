// The fight log's Personnel Track lines (app/mat/fight-log.ts): a perk firing reads in the player's own words, and a
// perk action the log has no words for stays out of the log.
import assert from "node:assert/strict";
import test from "node:test";
import { fightLog } from "../../app/mat/fight-log.ts";

const game = (events) => ({ players: [{ character: { name: "Sensei Ducktape" } }, { character: { name: "Kenji" } }], events });

test("a Personnel Track perk firing reads as the seat that owns it", () => {
  const events = [
    { type: "perk", player: 0, action: "heal", amount: 2 },
    { type: "perk", player: 1, action: "nextAttackPower", amount: 1 },
    { type: "perk", player: 0, action: "nextDefenseGuard", amount: 3 },
    { type: "perk", player: 1, action: "signatureMove", amount: 2 },
    { type: "perk-landed", player: 1, action: "signatureMove", amount: 2 },
  ];
  assert.deepEqual(fightLog(game(events), 0).reverse(), [
    "Second Wind: You heal 2.",
    "Personnel Track: Kenji's next Attack gets +1 Attack Power.",
    "Personnel Track: Your next Defense gets +3 Guard.",
    "Personnel Track: Kenji's Signature Move is ready. Their next Attack gets +2 Attack Power.",
    "Signature Move! Kenji's Attack lands with +2 Attack Power.",
  ]);
});

test("from level 8 the Signature Finisher readies in the log too, and lands as a Signature Move", () => {
  const events = [{ type: "perk", player: 0, action: "signatureFinisher", amount: 3 }, { type: "perk-landed", player: 0, action: "signatureMove", amount: 3 }];
  assert.deepEqual(fightLog(game(events), 0).reverse(), [
    "Personnel Track: Your Signature Finisher is ready. Their next Attack gets +3 Attack Power, unblockable while the opponent is at a third of their HP or less.",
    "Signature Move! Your Attack lands with +3 Attack Power.",
  ]);
});

test("an unknown perk action and an unknown event type stay out of the log", () => {
  assert.deepEqual(fightLog(game([{ type: "perk", player: 0, action: "mystery", amount: 1 }, { type: "toString", player: 0 }]), 0), []);
});

test("a Signature Move landing strikes the fighter's signature pose; an ordinary Attack does not", async () => {
  const { poseForMoment } = await import("../../app/mat/pose-map.ts");
  const landed = [{ type: "perk-landed", player: 0, action: "signatureMove", amount: 2 }];
  assert.equal(poseForMoment(0, { vfx: "attack", zone: "Mid", events: landed }), "signature-attack");
  assert.equal(poseForMoment(1, { vfx: "attack", zone: "Mid", events: landed }), "strike-mid", "the other seat's strike is ordinary");
  assert.equal(poseForMoment(0, { vfx: "attack", zone: "Mid", events: [] }), "strike-mid");
});

test("Last Stand keeps its banner when Second Wind heals on the same hit (app/mat/mat-vfx.ts)", async () => {
  const { readFileSync } = await import("node:fs");
  const source = readFileSync(new URL("../../app/mat/mat-vfx.ts", import.meta.url), "utf8");
  assert.match(source, /\.\.\.\(secondWind && !knockout && !lastStand \? \{ cue: `SECOND WIND/, "Second Wind steps aside for Last Stand");
  assert.match(source, /\.\.\.\(lastStand \? \{ cue: "LAST STAND!", cueScale: 1\.55, announcement: secondWind \? `Last Stand\. Still standing at 1 HP, then Second Wind/, "and both are said");
});
