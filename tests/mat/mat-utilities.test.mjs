// Design study W1-04: on a tablet the mat's tool pills (Market, Leave, Look up, More, Auto, Sound) spilled out of their
// 284px column over the phase word and the coach line, and on desktop over Loadout and Combos; and last turn's "Impact
// certified" receipt sat over the opponent's whole turn. One More menu now holds the tools beside Auto, and a receipt
// belongs to the turn it happened in. The overlap itself is measured in a browser by scripts/probes/mat-utilities-check.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { turnEndedSince, turnExchange } from "../../app/mat/turn-exchange.ts";
import { tableMatSource } from "../helpers/mat-source.mjs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const table = tableMatSource();
const footer = table.slice(table.indexOf('<footer className="qd-mat-utilities"'), table.indexOf("</footer>", table.indexOf('<footer className="qd-mat-utilities"')));

test("the utilities bar is More and Auto; every other tool is an item in the More menu", () => {
  const menu = footer.slice(footer.indexOf('<div className="qd-mat-more__menu">'), footer.indexOf("</details>"));
  for (const item of [">Market<", ">Look up a rule or card<", ">Fight log<", ">Belt ledger<", 'className="qd-sound-toggle"', ">Back to phone mat<", ">Leave the mat<"]) assert.ok(menu.includes(item), `${item} is in the More menu`);
  const outside = footer.replace(menu, "");
  assert.doesNotMatch(outside, /<button/, "no tool button outside the menu besides Auto");
  assert.match(outside, /\{!over && <AutoButton auto=\{auto\} variant="desk" \/>\}/);
  assert.match(menu, /onClick=\{fromMoreMenu\(leave\)\} aria-haspopup=\{leaveAsks \? "dialog" : undefined\}/, "Leave still says when it opens a dialog");
  assert.match(table, /leave=\{requestLeave\} leaveAsks=\{Boolean\(onKeep && !over\)\}/, "it asks first when the match can be kept");
});

test("on a tablet More and Auto share the tools column in two equal cells; no third column, no floating sound chip", () => {
  const tablet = read("app/mat/tablet-mat.css");
  assert.match(tablet, /\.qd-mat-utilities \{\s*position: relative; z-index: calc\(var\(--layer-floating\) \+ 1\); display: grid; grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/);
  assert.doesNotMatch(tablet, /repeat\(3, max-content\)/);
  assert.doesNotMatch(read("app/mat/match-hand.css"), /\.qd-sound-toggle \{ position: absolute;/);
});

test("an exchange's receipt belongs to its turn: once that turn's Hide is filed, it clears", () => {
  const events = [{ type: "attack" }, { type: "reaction" }, { type: "hide" }, { type: "attack" }];
  assert.equal(turnEndedSince(events, 0), true, "the turn that held the first attack has ended");
  assert.equal(turnEndedSince(events, 3), false, "the latest attack's turn is still on");
  const exchange = (key) => ({ key: String(key) });
  assert.equal(turnExchange(exchange(0), { events }), null);
  assert.deepEqual(turnExchange(exchange(3), { events }), exchange(3));
  assert.equal(turnExchange(null, { events }), null);
  assert.match(table, /const exchange = useMemo\(\(\) => turnExchange\(latestExchange\(game\), game\), \[tick\]\);/);
});
