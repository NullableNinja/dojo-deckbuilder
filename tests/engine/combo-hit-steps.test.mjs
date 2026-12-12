// Combo steps (engine/combos/combo-runtime.mjs): Starter Attacks count as Attacks, on the Second Printing's data with the
// canonical starters. (The First Printing's Swan Song hit-step case went with the printing, cut-over M12.)
import assert from "node:assert/strict";
import test from "node:test";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { stepMatches } from "../../engine/combos/combo-runtime.mjs";

const data = await loadSecondPrintingGameData({ starters: "canonical" });

test("Starter Attacks count as Attacks for Combo steps", () => {
  const jab = data.cards.find((card) => card.cardType === "Starter" && card.details?.Type === "Attack" && card.zone === "High");
  assert.ok(jab);
  assert.equal(stepMatches({ family: "Attack" }, jab, "High"), true);
});
