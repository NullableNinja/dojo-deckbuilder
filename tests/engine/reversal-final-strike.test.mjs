// Ruling (Dec 22, lead, rules audit #4): a Reversal needs the Attack to END Blocked (definition.combat
// reversalNeedsFinalStrikeBlocked). If a later strike of a repeated Attack Hits, the Attack was not Blocked, so the Block
// of its earlier strike opens no Reversal window. Seeded bouts where that happened (any legal choice, seeded), checked
// generically: every Reversal window follows a strike that a played Defense Blocked.
import test from "node:test";
import assert from "node:assert/strict";
import { Rng } from "../../engine/rng.mjs";
import { seatGame } from "../helpers/seats.mjs";

const anyLegalChoice = (seed) => {
  const rng = new Rng(seed * 7919 + 13);
  return { chooseAction: (_game, legal) => rng.pick(legal), chooseChoice: (_game, pending) => ({ optionId: rng.pick(pending.options).id }) };
};

const BOUTS = [["tag-team", 2, 153], ["tag-team", 2, 197], ["tag-team", 3, 118], ["tag-team", 3, 126], ["tag-team", 3, 159], ["standard-clash", 4, 66]];

test("the rules data asks for the Attack's final strike to be Blocked", () => {
  assert.equal(seatGame("tag-team", { seed: 1 }).definition.combat.reversalNeedsFinalStrikeBlocked, true);
});

test("a Reversal window opens only after an Attack that ended Blocked by a played Defense", () => {
  for (const [mode, players, seed] of BOUTS) {
    const game = seatGame(mode, { seed, players });
    game.run({ policy: anyLegalChoice(seed), maxSteps: 100000 });
    game.events.forEach((event, index) => {
      if (event.type !== "reversal-window") return;
      const strike = game.events.slice(0, index).reverse().find((earlier) => earlier.type === "attack");
      assert.ok(strike && strike.defense && strike.damage === 0 && strike.attacker === event.attacker, `${mode} ${players} seed ${seed} round ${event.round}: the Attack's last strike ${JSON.stringify(strike && { defense: strike.defense, damage: strike.damage })}`);
    });
  }
});
