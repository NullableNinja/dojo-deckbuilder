// Cosmetics: every cosmetic the level track promises exists in the catalog at the level that pays it.
import test from "node:test";
import assert from "node:assert/strict";
import packs from "../content/packs.json" with { type: "json" };
import { COSMETICS, worn } from "../app/cosmetics.ts";

test("every level-track cosmetic and title is in the catalog at its level", () => {
  const all = [...COSMETICS.cardBack, ...COSMETICS.matFrame, ...COSMETICS.title];
  for (const level of packs.levelTrack.levels ?? packs.levelTrack) {
    for (const reward of level.rewards ?? []) {
      if (reward.kind !== "cosmetic" && reward.kind !== "title") continue;
      const item = all.find((entry) => entry.id === reward.id);
      assert.ok(item, `${reward.id} is missing`);
      assert.equal(item.level, level.level, `${reward.id} pays at level ${level.level}`);
    }
  }
});

test("anything above your level is worn as the default", () => {
  const choice = { cardBack: "card-back:level-25", matFrame: "mat-frame:orange-diploma", title: "title:certified-field-agent" };
  assert.deepEqual(worn(choice, 9), { cardBack: "card-back:department-issue", matFrame: "mat-frame:orange-diploma", title: "title:none" });
  assert.deepEqual(worn(choice, 30), choice);
});
