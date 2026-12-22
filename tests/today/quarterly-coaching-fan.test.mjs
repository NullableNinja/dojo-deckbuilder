// The Quarterly Review's coaching fan and notched damage meter (app/today/quarterly-coaching-fan.tsx; x-factor proposal
// 12, docs/decisions/qr-coaching-fan.md): the break fans the plans content/quarterly-review.json lists, a pick files a
// `coach()` control entry with that plan's id, and the meter's notches are the milestone table the attempt is paid on
// (packs.json earnRules.weeklyBoss: today's table, or Bosses V3's for an attempt dealt on the raid).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import "../helpers/tsx-hooks.mjs";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { assertThreeToOne, tokenOf } from "../helpers/theme-contrast.mjs";

const { CoachCall, MilestoneMeter, coachingFanCards, milestoneNotches, nextMilestoneWords } = await import("../../app/today/quarterly-coaching-fan.tsx");
const { coach, currentPlan, playStretch, startReview } = await import("../../app/today/quarterly-coaching.ts");
const { attemptMilestones, weeklySetup } = await import("../../app/today/quarterly-raid.ts");
const { EngineSession } = await import("../../app/mat/engine-session.ts");
const { withEdition } = await import("../../app/play/editions.ts");
const { fanSlots } = await import("../../app/mat/hand-layouts.ts");

const content = JSON.parse(readFileSync(new URL("../../content/quarterly-review.json", import.meta.url), "utf8")).coaching;
const weeklyBoss = JSON.parse(readFileSync(new URL("../../content/packs.json", import.meta.url), "utf8")).earnRules.weeklyBoss;
const damages = (table) => table.map((milestone) => milestone.damage);
const V1 = damages(weeklyBoss.milestones);
const V3 = damages(weeklyBoss.milestonesByBossRevision["3"]);

EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => false;
const table = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "second-printing");

/** A review played to its first break (round 3), as the page shows it. */
function reviewAtFirstBreak() {
  const { fighterId: _lead, opponentId: _manager, edition: _edition, ...dealt } = weeklySetup("2026-W51", "DDB-CHR-CORE-004", [], "second-printing", false);
  const review = startReview({ ...dealt, table });
  const stretch = playStretch(review);
  return { review, beats: stretch.beats };
}

/** Every element in a rendered tree (components are not expanded: their own element stands in for them). */
function elementsOf(node, found = []) {
  if (Array.isArray(node)) { for (const child of node) elementsOf(child, found); return found; }
  if (!node || typeof node !== "object" || !("props" in node)) return found;
  found.push(node);
  return elementsOf(node.props.children, found);
}
const textOf = (node) => Array.isArray(node) ? node.map(textOf).join("") : node && typeof node === "object" ? textOf(node.props?.children) : node == null || node === false ? "" : String(node);

test("the fan deals the plans content lists, in its order, on the mat's fan arc, the plan in force marked", () => {
  assert.equal(content.plans.length, 3, "three game plans; `calls` (4) counts the breaks, not the plans");
  const cards = coachingFanCards("all-out");
  assert.deepEqual(cards.map(({ id, name, call }) => ({ id, name, call })), content.plans.map(({ id, name, call }) => ({ id, name, call })));
  assert.deepEqual(cards.map((card) => card.current), [false, true, false]);
  assert.deepEqual(cards.map(({ rotate, drop }) => ({ rotate, drop })), fanSlots(3, 0, 0).map(({ rotate, drop }) => ({ rotate, drop })));
});

test("at the first break every plan is a button naming it and its call; the current one says so", () => {
  const { review, beats } = reviewAtFirstBreak();
  const markup = renderToStaticMarkup(h(CoachCall, { review, beats, names: ["Auntie", "Manager"], milestones: weeklyBoss.milestones, onCall: () => {}, onTakeOver: () => {} }));
  const plans = [...markup.matchAll(/<button type="button" class="(qr-plan[^"]*)">(.*?)<\/button>/g)].map(([, className, inner]) => ({ className, text: inner.replace(/<[^>]+>/g, "") }));
  assert.deepEqual(plans.map((plan) => plan.text), content.plans.map((plan) => `${plan.id === content.opening ? "Current plan" : ""}${plan.name}${plan.call}`));
  assert.deepEqual(plans.map((plan) => plan.className.includes("is-current")), content.plans.map((plan) => plan.id === content.opening));
  assert.match(markup, /<ul class="qr-fan" aria-label="Pick a plan for the next 2 rounds">/);
  assert.match(markup, /Call 1 of 4\./);
});

test("picking a card files that plan as the coaching call", () => {
  const { review, beats } = reviewAtFirstBreak();
  const picked = [];
  const onCall = (planId) => { picked.push(planId); coach(review, planId); };
  const tree = CoachCall({ review, beats, names: ["Auntie", "Manager"], milestones: weeklyBoss.milestones, onCall, onTakeOver: () => {} });
  const cover = elementsOf(tree).find((element) => element.type === "button" && textOf(element).includes("Cover up"));
  cover.props.onClick();
  assert.deepEqual(picked, ["cover-up"]);
  assert.equal(currentPlan(review), "cover-up");
  assert.deepEqual(review.calls, [content.opening, "cover-up"]);
});

test("the notches are the table the attempt is paid on: today's for a duel, V3's for a raid", () => {
  assert.deepEqual(V1, [20, 40, 60, 90, 120]);
  assert.deepEqual(damages(attemptMilestones("second-printing", { bossRevision: undefined })), V1, "a paused duel keeps today's table");
  assert.deepEqual(damages(attemptMilestones("second-printing", { bossRevision: 3 })), V3, "a paused raid keeps V3's table");
  assert.deepEqual(damages(attemptMilestones("second-printing", undefined, true)), V3, "a new attempt with V3 on");
  assert.deepEqual(damages(attemptMilestones("second-printing", undefined, false)), V1, "a new attempt with V3 off");
  for (const [table, expected] of [[weeklyBoss.milestones, V1], [weeklyBoss.milestonesByBossRevision["3"], V3]]) {
    const { notches, top } = milestoneNotches(table, 0);
    assert.deepEqual(notches.map((notch) => notch.damage), expected);
    assert.equal(top, expected.at(-1));
    assert.equal(notches.at(-1).at, 100);
  }
  const panel = readFileSync(new URL("../../app/today/quarterly-review-panel.tsx", import.meta.url), "utf8");
  assert.match(panel, /<Milestones week=\{week\} best=\{record\.best\} milestones=\{attemptMilestones\(edition, record\.active\)\} \/>/, "the week's meter");
  assert.match(panel, /<CoachCall [^>]*milestones=\{attemptMilestones\(edition, record\.active\)\}/, "the break's meter");
});

test("reached notches are marked, the next is emphasised, and the words name it", () => {
  const { notches, next } = milestoneNotches(weeklyBoss.milestones, 45);
  assert.deepEqual(notches.map((notch) => notch.state), ["reached", "reached", "next", "ahead", "ahead"]);
  assert.deepEqual(notches.map((notch) => notch.at), [16.7, 33.3, 50, 75, 100]);
  assert.equal(nextMilestoneWords(next), "Next milestone: 60 damage");
  const paid = milestoneNotches(weeklyBoss.milestones, 10, (damage) => damage <= 40);
  assert.deepEqual(paid.notches.map((notch) => notch.state), ["reached", "reached", "next", "ahead", "ahead"], "a milestone paid earlier counts as reached");
  assert.equal(nextMilestoneWords(milestoneNotches(weeklyBoss.milestones, 500).next), "All weekly milestones reached");
  const markup = renderToStaticMarkup(h(MilestoneMeter, { damage: 45, milestones: weeklyBoss.milestones, label: "Your best this week" }));
  assert.match(markup, /<p class="qr-meter-next">Next milestone: 60 damage<\/p>/);
  assert.match(markup, /<progress max="120" value="45" aria-label="Your best this week: 45 of 120 damage">/);
  assert.match(markup, /<ol class="qr-meter-notches" aria-hidden="true">/);
  assert.equal([...markup.matchAll(/<li class="is-(reached|next|ahead)"/g)].length, 5);
});

test("each notch stands out from the empty track in both themes; green is not used", () => {
  const file = "app/today/quarterly-review.css";
  const track = tokenOf(file, ".qr-meter progress::-webkit-progress-bar", "background");
  assertThreeToOne([".is-reached", ".is-next", ""].map((state) => [`notch ${state || "ahead"}`, tokenOf(file, `.qr-meter-notches ${state || "li"}`.trim(), "background"), track]));
  assert.doesNotMatch(readFileSync(new URL(`../../${file}`, import.meta.url), "utf8"), /--pf-guard/, "the review has no guard semantics");
});

test("the card that takes focus when a call opens is scrolled into view (a short landscape reel scrolls)", () => {
  const source = readFileSync(new URL("../../app/today/quarterly-coaching-fan.tsx", import.meta.url), "utf8");
  assert.match(source, /currentRef\.current\?\.focus\(\);/, "the opening focus is a plain focus(), which scrolls");
  assert.doesNotMatch(source, /currentRef\.current\?\.focus\(\{ preventScroll: true \}\)/);
});
