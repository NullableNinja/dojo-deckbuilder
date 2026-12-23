// Quick-file runs in a worker and files its result when the worker answers. While it is out, the bout card's other ways
// in (Fight it myself, Watch) wait: a bout taken to the mat or the reel meanwhile would be overwritten by the late
// quick result, and the bout fought by hand never filed.
import test from "node:test";
import assert from "node:assert/strict";
import { hooksOf } from "../helpers/tsx-hooks.mjs";
import { demoEnv } from "../helpers/story-fixtures.mjs";
import { createChapterRun, step } from "../../engine/story/chapter-run.mjs";
import { autoAction } from "../../engine/story/sim.mjs";
import { decisionOf } from "../../app/story/story-view.ts";

const { BoutSheet } = await import("../../app/story/story-sheet.tsx");
const ENV = demoEnv();
const flatten = (node) => (node && typeof node === "object" ? [node, ...[node.props?.children].flat().flatMap(flatten)] : []);

/** The first bout of a seeded parry-1 run, as the board's decision. */
function firstBout() {
  let state = createChapterRun(ENV, { arcId: "arc-parry", chapterId: "parry-1", seed: 3 });
  for (let guard = 0; guard < 800 && state.queue[0]?.kind !== "bout"; guard += 1) state = step(ENV, state, autoAction(ENV, state)).state;
  return decisionOf(ENV, state);
}

const PAY = { fight: "full pay", watch: "full pay", quick: "half XP" };
const ways = (quickBusy) => {
  const { result } = hooksOf("BoutSheet", () => BoutSheet({ decision: firstBout(), pay: PAY, onFight: () => {}, onWatch: () => {}, onQuick: () => {}, quickBusy }));
  const buttons = flatten(result).filter((node) => node.type === "button");
  const named = (word) => buttons.find((button) => flatten(button).some((node) => node.type === "b" && node.props.children === word));
  return { fight: named("Fight it myself"), watch: named("Watch in Ringside") };
};

test("while Quick-file is filing, Fight it myself and Watch in Ringside are disabled", () => {
  const idle = ways(false);
  assert.ok(idle.fight && idle.watch, "the bout card offers both");
  assert.ok(!idle.fight.props.disabled && !idle.watch.props.disabled, "and both are live before Quick-file");
  const filing = ways(true);
  assert.equal(filing.fight.props.disabled, true);
  assert.equal(filing.watch.props.disabled, true);
});

test("the bout card prints Full Merit on every way in and one line on what level progress counts (owner, Dec 22)", () => {
  const { result } = hooksOf("BoutSheet", () => BoutSheet({ decision: firstBout(), pay: PAY, onFight: () => {}, onWatch: () => {}, onQuick: () => {} }));
  const text = flatten(result).flatMap((node) => [node.props?.children].flat()).filter((child) => typeof child === "string").join(" ");
  assert.doesNotMatch(text, /Auto rate/, "no Auto rate anywhere on the card");
  const LINE = "Watch at any speed: Auto earns the bout's full pay, level credit included. Quick-file pays the same Merit, and counts the time you watched. Playing it yourself adds a Hands-on bonus.";
  assert.equal(text.split(LINE).length - 1, 1, "the line shows once, under the ways in, even with Career Merit open");
  assert.ok(flatten(result).some((node) => node.type === "p" && node.props.children === LINE));
  // Quick-file waits for the odds here (its line says so), so the Watch button carries the rate.
  const watch = flatten(result).find((node) => node.type === "button" && flatten(node).some((child) => child.type === "b" && child.props.children === "Watch in Ringside"));
  const fight = flatten(result).find((node) => node.type === "button" && flatten(node).some((child) => child.type === "b" && child.props.children === "Fight it myself"));
  for (const button of [watch, fight]) assert.match([flatten(button).find((node) => node.type === "small").props.children].flat().join(""), /^Full Merit · /, "one label on every way");
});
