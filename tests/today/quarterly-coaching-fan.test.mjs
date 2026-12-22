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

const { CoachCall, LABEL_GAP_PERCENT, MilestoneMeter, coachingFanCards, milestoneNotches, nextMilestoneWords } = await import("../../app/today/quarterly-coaching-fan.tsx");
const { coach, currentPlan, playStretch, startReview } = await import("../../app/today/quarterly-coaching.ts");
const { attemptMilestones, weeklySetup } = await import("../../app/today/quarterly-raid.ts");
const { EngineSession } = await import("../../app/mat/engine-session.ts");
const { withEdition } = await import("../../app/play/editions.ts");
const { CardFan, fanArc } = await import("../../app/mat/card-fan.tsx");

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
/** The cards the call's CardFan draws, one per plan (CardFan itself is not expanded in a tree). */
const fanCardsOf = (tree) => { const fan = elementsOf(tree).find((element) => element.type === CardFan); return fan.props.items.map((item, index) => fan.props.renderCard(item, index)); };
const textOf = (node) => Array.isArray(node) ? node.map(textOf).join("") : node && typeof node === "object" ? textOf(node.props?.children) : node == null || node === false ? "" : String(node);

test("the fan deals the plans content lists, in its order, the plan in force marked", () => {
  assert.equal(content.plans.length, 3, "three game plans; `calls` (4) counts the breaks, not the plans");
  const cards = coachingFanCards("all-out");
  assert.deepEqual(cards.map(({ id, name, call }) => ({ id, name, call })), content.plans.map(({ id, name, call }) => ({ id, name, call })));
  assert.deepEqual(cards.map((card) => card.current), [false, true, false]);
});

test("the plans are laid out by the shared CardFan, on the mat's fan arc (one fan to maintain)", () => {
  const { review, beats } = reviewAtFirstBreak();
  const tree = CoachCall({ review, beats, names: ["Auntie", "Manager"], milestones: weeklyBoss.milestones, onCall: () => {}, onTakeOver: () => {} });
  const fans = elementsOf(tree).filter((element) => element.type === CardFan);
  assert.equal(fans.length, 1, "one CardFan holds the plans");
  assert.deepEqual(fans[0].props.items, coachingFanCards(currentPlan(review)));
  assert.equal(fans[0].props.label, "Pick a plan for the next 2 rounds");
  const markup = renderToStaticMarkup(h(CoachCall, { review, beats, names: ["Auntie", "Manager"], milestones: weeklyBoss.milestones, onCall: () => {}, onTakeOver: () => {} }));
  const slots = [...markup.matchAll(/<li class="card-fan__slot" style="--fan-r:([-\d.]+)deg;--fan-drop:([-\d.]+)px;--fan-i:(\d)">/g)].map(([, rotate, drop]) => ({ rotate: Number(rotate), drop: Number(drop) }));
  assert.deepEqual(slots, fanArc(3), "each plan turned to its place on the arc");
  assert.doesNotMatch(readFileSync(new URL("../../app/today/quarterly-review.css", import.meta.url), "utf8"), /fan-r|fan-drop|@keyframes/, "no second fan layout in the review's CSS");
});

test("at the first break every plan is a button naming it and its call; the current one says so", () => {
  const { review, beats } = reviewAtFirstBreak();
  const markup = renderToStaticMarkup(h(CoachCall, { review, beats, names: ["Auntie", "Manager"], milestones: weeklyBoss.milestones, onCall: () => {}, onTakeOver: () => {} }));
  const plans = [...markup.matchAll(/<button type="button" class="(qr-plan[^"]*)">(.*?)<\/button>/g)].map(([, className, inner]) => ({ className, text: inner.replace(/<[^>]+>/g, "") }));
  assert.deepEqual(plans.map((plan) => plan.text), content.plans.map((plan) => `${plan.id === content.opening ? "Current plan" : ""}${plan.name}${plan.call}`));
  assert.deepEqual(plans.map((plan) => plan.className.includes("is-current")), content.plans.map((plan) => plan.id === content.opening));
  assert.match(markup, /<ul class="card-fan" aria-label="Pick a plan for the next 2 rounds">/);
  assert.match(markup, /Call 1 of 4\./);
});

test("picking a card files that plan as the coaching call", () => {
  const { review, beats } = reviewAtFirstBreak();
  const picked = [];
  const onCall = (planId) => { picked.push(planId); coach(review, planId); };
  const tree = CoachCall({ review, beats, names: ["Auntie", "Manager"], milestones: weeklyBoss.milestones, onCall, onTakeOver: () => {} });
  const cover = fanCardsOf(tree).find((element) => element.type === "button" && textOf(element).includes("Cover up"));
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

// The narrowest bar the meter draws: the week's scorecard on a 360px phone, measured in the shots (242px; the break's bar
// is 280px). A notch number is at most 3 digits of 11px mono, about 20px wide.
const NARROWEST_BAR_PX = 240;
const LABEL_PX = 20;

/** The smallest gap, in px on the narrowest bar, between two notch numbers on the same row (the last is right-aligned). */
function minimumLabelGap(notches) {
  const span = (notch, index) => {
    const centre = (notch.at / 100) * NARROWEST_BAR_PX;
    return index === notches.length - 1 ? [NARROWEST_BAR_PX - LABEL_PX, NARROWEST_BAR_PX] : [centre - LABEL_PX / 2, centre + LABEL_PX / 2];
  };
  let gap = Infinity;
  for (const low of [false, true]) {
    const row = notches.map((notch, index) => ({ notch, box: span(notch, index) })).filter(({ notch }) => notch.low === low);
    for (let index = 1; index < row.length; index += 1) gap = Math.min(gap, row[index].box[0] - row[index - 1].box[1]);
  }
  return gap;
}

test("no two notch numbers on a row overlap at 360: V3's 100 drops below 95; today's table stays on one row", () => {
  const v3 = milestoneNotches(weeklyBoss.milestonesByBossRevision["3"], 0).notches;
  assert.deepEqual(v3.map((notch) => notch.low), [false, false, false, true, false], "only 100, 3.8% after 95, goes low");
  assert.ok(minimumLabelGap(v3) >= 4, `V3's numbers keep at least 4px apart on a 240px bar (got ${minimumLabelGap(v3)}px)`);
  const v1 = milestoneNotches(weeklyBoss.milestones, 0).notches;
  assert.deepEqual(v1.map((notch) => notch.low), [false, false, false, false, false]);
  assert.ok(minimumLabelGap(v1) >= 4);
  assert.equal(LABEL_GAP_PERCENT, Math.ceil(((LABEL_PX + 4) / NARROWEST_BAR_PX) * 100), "the gap rule is the label width plus 4px on the narrowest bar");
  const markup = renderToStaticMarkup(h(MilestoneMeter, { damage: 60, milestones: weeklyBoss.milestonesByBossRevision["3"], label: "This attempt" }));
  assert.equal([...markup.matchAll(/<li class="is-[a-z]+( is-low)?"/g)].length, 5, "every notch keeps its mark");
  assert.match(markup, /<li class="is-ahead is-low"[^>]*><span>100<\/span>/);
  assert.match(markup, /<p class="qr-meter-next">Next milestone: 65 damage<\/p>/);
});
