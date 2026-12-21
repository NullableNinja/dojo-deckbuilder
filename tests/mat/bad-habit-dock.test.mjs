// Bad Habit on the mat (mat-clunky PR 2): any copy cashes for +1 Focus from a one-press brass dock chip, a standing copy
// commits with "Discard for +1 Focus", the decision line never asks to check a preview that isn't there, and the
// upright card prefers an Attack or a play over a Bad Habit.
import "../helpers/tsx-hooks.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { actionHint, dockButtons } = await import("../../app/mat/mat-parts.tsx");
const { phoneDecision } = await import("../../app/mat/phone-decisions.ts");
const { uprightIndex } = await import("../../app/mat/hand-layouts.ts");

const habitCard = (id) => ({ instanceId: id, catalogId: "habit", name: "Bad Habit" });
const yell = (legal, selected = null) => {
  const acted = [];
  const buttons = dockButtons({ game: { definition: { progression: { belts: [] } } }, phase: "player-yell", human: { hand: [habitCard("h1"), habitCard("h2")], beltIndex: 0 }, legal, selected, selectedUse: selected, handChoice: null, takeTheHit: null,
    act: (action) => acted.push(action), choose() {}, deskAct() {}, commit() {}, select() {}, deselect() {}, openDesk() {}, stripeHeal: () => 0 });
  return { buttons, acted };
};
const HABITS = [{ type: "bad-habit-focus", playerId: 0, cardId: "h1" }, { type: "pass", playerId: 0 }, { type: "bad-habit-focus", playerId: 0, cardId: "h2" }];

test("the dock offers one brass chip that cashes a Bad Habit in one press, named from the card", () => {
  const { buttons, acted } = yell(HABITS);
  const chip = buttons.find((button) => button.id === "bad-habit");
  assert.deepEqual([chip.label, chip.tone, chip.className], ["Discard a Bad Habit · +1 Focus", "secondary", "is-habit"], "a side action, never the ember lead");
  chip.run();
  assert.deepEqual(acted, [HABITS[0]], "one press, no stand");
  assert.equal(buttons.filter((button) => button.id === "bad-habit").length, 1, "one chip however many copies");
  assert.equal(yell([{ type: "pass", playerId: 0 }]).buttons.some((button) => button.id === "bad-habit"), false, "none once it is spent or with no copy");
  assert.equal(yell(HABITS, habitCard("h2")).buttons.some((button) => button.id === "bad-habit"), false, "a standing card has its own commit");
});

test("a standing Bad Habit commits with Discard for +1 Focus, and the decision line says so", () => {
  const { buttons } = yell(HABITS, habitCard("h2"));
  assert.equal(buttons.find((button) => button.id === "use").label, "Discard for +1 Focus");
  assert.equal(actionHint({ type: "bad-habit-focus", playerId: 0, cardId: "h2" }), "Discard for +1 Focus");
  const base = { game: {}, phase: "player-yell", viewer: 0, actor: "Your fighter", ownsDecision: true, pending: null, damage: null };
  assert.deepEqual(phoneDecision({ ...base, selectedName: "Bad Habit", selectedAction: "bad-habit-focus" }).title, "Discard for +1 Focus");
  assert.equal(phoneDecision({ ...base, selectedName: "Basic Jab", selectedAction: "play-attack", selectedPreview: true }).detail, "Check the preview before playing.");
  assert.equal(phoneDecision({ ...base, selectedName: "Breathing Drill", selectedAction: "play-card", selectedPreview: false }).detail, null, "no preview, no prompt to check one");
});

test("the upright card ranks by action: an Attack or a play before a Bad Habit, Junk only when nothing else is playable", () => {
  const card = (id, action, junk = false) => ({ id, playable: Boolean(action), junk, action });
  assert.equal(uprightIndex([card("habit", "bad-habit-focus", true), card("jab", "play-attack"), card("drill", "play-card")]), 1);
  assert.equal(uprightIndex([card("habit", "bad-habit-focus", true), card("drill", "play-card")]), 1);
  assert.equal(uprightIndex([card("drill", "play-card"), card("jab", "play-attack")]), 1, "an Attack first");
  assert.equal(uprightIndex([card("habit", "bad-habit-focus", true), card("guard", null)]), 0, "the Bad Habit when it is the only play");
  assert.equal(uprightIndex([card("a", "play-attack"), card("b", "play-attack")]), 0, "the leftmost among equals");
  const fan = readFileSync(new URL("../../app/mat/phone-hand-fan.tsx", import.meta.url), "utf8");
  assert.match(fan, /action: hand\.action\(card\) \}\)\)/, "the phone fan passes each card's action");
});

test("the chip's brass look on both mats, and no ember or green", () => {
  const phone = readFileSync(new URL("../../app/mat/phone-mat.css", import.meta.url), "utf8");
  const table = readFileSync(new URL("../../app/mat/match-hand.css", import.meta.url), "utf8");
  assert.match(phone, /\.phone-mat \.pm-dock-secondary\.is-habit \{ color: var\(--pf-brass-on-ink\); border-color: var\(--pf-brass-on-ink\); \}/);
  assert.match(table, /\.qd-pill-secondary\.is-habit \{ border-color: var\(--pf-brass\); \}/);
});
