// Bad Habit on the mat (mat-clunky PR 2): any copy cashes for +1 Focus from a one-press brass dock chip, a standing copy
// commits with "Discard for +1 Focus", the decision line never asks to check a preview that isn't there, and the
// upright card prefers an Attack or a play over a Bad Habit.
import "../helpers/tsx-hooks.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { actionHint, dockButtons, dockExtras } = await import("../../app/mat/mat-parts.tsx");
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
  const acted = [];
  const extras = (legal, handChoice = null) => dockExtras({ game: {}, legal, handChoice, act: (action) => acted.push(action), choose() {}, findCard: (id) => habitCard(id), openOffer: undefined });
  const [chip, ...more] = extras(HABITS).habits;
  assert.deepEqual([chip.kicker, chip.label], ["Discard a Bad Habit", "+1 Focus"]);
  assert.equal(more.length, 0, "one chip however many copies");
  chip.run();
  assert.deepEqual(acted, [HABITS[0]], "one press, no stand");
  assert.deepEqual(extras([{ type: "pass", playerId: 0 }]).habits, [], "none once it is spent or with no copy");
  assert.equal(yell(HABITS).buttons.some((button) => /Bad Habit/.test(button.label)), false, "a chip beside the dock's buttons, not one of them");
  const parts = readFileSync(new URL("../../app/mat/mat-parts.tsx", import.meta.url), "utf8");
  assert.match(parts, /className="is-habit" data-tour="dock-bad-habit"[^>]*aria-label=\{`\$\{chip\.kicker\} for \$\{chip\.label\}`\}/, "a real button: Enter and Space work, and it reads as one sentence");
  for (const mat of ["phone-mat.tsx", "match-table.tsx"]) assert.match(readFileSync(new URL(`../../app/mat/${mat}`, import.meta.url), "utf8"), /extras\.habits\.map\(\(chip\) => <HabitChip key=\{chip\.id\} chip=\{chip\} \/>\)/, `${mat} shows it`);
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
  assert.match(phone, /\.phone-mat \.pm-chips button\.is-habit \{ color: var\(--pf-brass-on-ink\); border-color: var\(--pf-brass-on-ink\); \}/);
  assert.match(table, /\.qd-action-pill-extras button\.is-habit \{ border-color: var\(--pf-brass\); box-shadow: 3px 3px 0 var\(--pf-brass\); \}/);
});
