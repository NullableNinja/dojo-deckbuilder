// Cosmetics: every cosmetic the level track promises exists in the catalog at the level that pays it, and the board
// tokens for the roguelike boards (six to start, more on the level track) each have a drawing.
import test from "node:test";
import assert from "node:assert/strict";
import packs from "../../content/packs.json" with { type: "json" };
import { COSMETICS, cosmeticLabel, findCosmetic, isUnlocked, worn } from "../../app/collection/cosmetics.ts";
import { readFileSync } from "node:fs";
import { BOARD_TOKEN_ART, TONES } from "../../app/story/board-token-art.ts";

const ALL = Object.values(COSMETICS).flat();
const trackRewards = () => packs.levelTrack.levels.flatMap((level) => (level.rewards ?? []).map((reward) => ({ reward, level: level.level })));
const NO_KATA = { solved: 0, clean: 0 };
const NO_JOBS = { ledger: 0 };

test("every level-track cosmetic and title is in the catalog at its level", () => {
  for (const { reward, level } of trackRewards()) {
    if (reward.kind !== "cosmetic" && reward.kind !== "title") continue;
    const item = ALL.find((entry) => entry.id === reward.id);
    assert.ok(item, `${reward.id} is missing`);
    assert.equal(item.level, level, `${reward.id} pays at level ${level}`);
  }
});

test("every cosmetic id is unique and names its slot", () => {
  const prefix = { cardBack: "card-back:", matFrame: "mat-frame:", boardToken: "board-token:", title: "title:" };
  assert.equal(new Set(ALL.map((item) => item.id)).size, ALL.length);
  for (const [slot, items] of Object.entries(COSMETICS)) for (const item of items) assert.ok(item.id.startsWith(prefix[slot]), `${item.id} sits in ${slot}`);
});

test("anything above your level is worn as the default", () => {
  const choice = { cardBack: "card-back:level-25", matFrame: "mat-frame:orange-diploma", boardToken: "board-token:gilt-crane", title: "title:certified-field-agent" };
  assert.deepEqual(worn(choice, 9, NO_KATA), { cardBack: "card-back:department-issue", matFrame: "mat-frame:orange-diploma", boardToken: "board-token:paper-crane", title: "title:none" });
  assert.deepEqual(worn(choice, 30, NO_KATA), choice);
});

test("a save from before board tokens wears the paper crane", () => {
  assert.equal(worn({ cardBack: "card-back:department-issue", matFrame: "mat-frame:none", title: "title:none" }, 1, NO_KATA).boardToken, "board-token:paper-crane");
  assert.equal(worn({ cardBack: "card-back:department-issue", matFrame: "mat-frame:none", boardToken: "board-token:no-such-token", title: "title:none" }, 30, NO_KATA).boardToken, "board-token:paper-crane");
});

test("six board tokens are open from the start, and every other one is paid on the level track", () => {
  const tokens = COSMETICS.boardToken;
  const starting = tokens.filter((item) => isUnlocked(item, 1, NO_KATA, NO_JOBS));
  assert.equal(starting.length, 6);
  assert.ok(starting.some((item) => item.id === "board-token:paper-crane"), "the default token is a starting one");
  const paid = new Map(trackRewards().filter(({ reward }) => reward.id?.startsWith("board-token:")).map(({ reward, level }) => [reward.id, level]));
  for (const item of tokens.filter((entry) => !starting.includes(entry))) {
    assert.equal(paid.get(item.id), item.level, `${item.id} is paid at its level`);
    assert.equal(isUnlocked(item, item.level - 1, NO_KATA, NO_JOBS), false, `${item.id} is locked below level ${item.level}`);
    assert.equal(isUnlocked(item, item.level, NO_KATA, NO_JOBS), true, `${item.id} opens at level ${item.level}`);
  }
  assert.ok(paid.size >= 3, "a few more tokens wait on the level track");
});

test("every board token has a drawing: an outline and painted parts in known inks", () => {
  const tones = new Set(TONES);
  for (const item of COSMETICS.boardToken) {
    const art = BOARD_TOKEN_ART[item.id.split(":")[1]];
    assert.ok(art, `${item.id} has art`);
    assert.match(art.outline, /^M/, `${item.id} outline is a path`);
    assert.ok(art.parts.length > 0, `${item.id} is painted`);
    for (const part of art.parts) {
      assert.ok(tones.has(part.tone), `${item.id} uses a known ink (${part.tone})`);
      assert.match(part.d, /^M/, `${item.id} part is a path`);
    }
  }
  assert.deepEqual(Object.keys(BOARD_TOKEN_ART).sort(), COSMETICS.boardToken.map((item) => item.id.split(":")[1]).sort(), "no drawing without a catalog entry");
});

test("cosmetic rewards are named from the catalog", () => {
  assert.deepEqual(findCosmetic("board-token:push-pin")?.slot, "boardToken");
  assert.equal(findCosmetic("board-token:nope"), null);
  assert.equal(cosmeticLabel("board-token:push-pin"), "Board token: Push Pin");
  assert.equal(cosmeticLabel("card-back:level-15"), "Card back: Red Tape");
  assert.equal(cosmeticLabel("title:certified-field-agent"), "Title: Certified Field Agent");
});

test("every board token ink has its paint in the token stylesheet", () => {
  const css = readFileSync(new URL("../../app/story/board-token.css", import.meta.url), "utf8");
  for (const tone of TONES) assert.match(css, new RegExp(`\\.bt-${tone}\\s*\\{`), `.bt-${tone} is painted`);
});

test("a retired title (the Classic Curator: its booster series are no longer offered) is listed only for a player who holds it", async () => {
  const { listedFor } = await import("../../app/collection/cosmetics.ts");
  const retired = ALL.filter((item) => item.retired);
  assert.ok(retired.some((item) => item.printing === "first-printing"), "the Classic Curator is retired, by data");
  for (const item of retired) assert.equal(listedFor(item, 30), false, `${item.id} is not offered as a locked item`);
  const held = { complete: new Set(), printings: new Set(["first-printing"]) };
  for (const item of retired.filter((entry) => entry.printing)) assert.equal(isUnlocked(item, 1, NO_KATA, NO_JOBS, held), true, `${item.id} stays with a career that earned it`);
  assert.ok(ALL.filter((item) => !item.retired && !item.entitlement && !item.grant).every((item) => listedFor(item, 1)), "everything else is listed, locked or not (a granted item, like an entitlement's, shows only once held)");
});
