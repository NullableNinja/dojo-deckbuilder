// The Boss Blitz pre-run warning (app/play/team-pressure.ts): a team whose printed DEF adds up to the content's
// threshold or less gets one plain line; a sturdier team, a partial team or V3 switched off gets none. It reads stats only.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { teamPressureLine } from "../../app/play/team-pressure.ts";
import { clashData } from "../../app/mat/clash-engine.ts";

const { pressureWarning } = JSON.parse(readFileSync(new URL("../../content/bosses/v3/roster.json", import.meta.url), "utf8"));
const fighters = clashData().cards.filter((card) => card.cardType === "Character");
const defense = (card) => Number(card.stats.DEF);
const byDefense = [...fighters].sort((left, right) => defense(left) - defense(right));

test("the threshold and the line come from content", () => {
  assert.equal(typeof pressureWarning.teamDefenseAtMost, "number");
  assert.match(pressureWarning.line, /folds under pressure/);
});

test("the three lowest-DEF fighters get the line; the three highest do not", () => {
  const fragile = byDefense.slice(0, 3);
  const sturdy = byDefense.slice(-3);
  assert.ok(fragile.reduce((sum, card) => sum + defense(card), 0) <= pressureWarning.teamDefenseAtMost);
  assert.equal(teamPressureLine(fragile, true), pressureWarning.line);
  assert.equal(teamPressureLine(sturdy, true), null);
});

test("the line turns on exactly at the threshold", () => {
  const at = { stats: { DEF: String(pressureWarning.teamDefenseAtMost - 4) } };
  const two = { stats: { DEF: "2" } };
  const three = { stats: { DEF: "3" } };
  assert.equal(teamPressureLine([at, two, two], true), pressureWarning.line, "sum at the threshold");
  assert.equal(teamPressureLine([at, two, three], true), null, "one over");
});

test("no line for a partial team, an unknown DEF, or while V3 is off", () => {
  const fragile = byDefense.slice(0, 3);
  assert.equal(teamPressureLine(fragile.slice(0, 2), true), null);
  assert.equal(teamPressureLine([fragile[0], fragile[1], undefined], true), null);
  assert.equal(teamPressureLine(fragile, false), null);
});
