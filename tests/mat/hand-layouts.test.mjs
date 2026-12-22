// The phone hand's spotlight (app/mat/hand-layouts.ts; owner, Dec 12: "the cards in your hand are damn near unusable until
// you expand them"; docs/design/phone-hand/): one card upright and readable, the rest fanned behind it in hand order,
// the whole hand on screen at every phone width and hand size.
import test from "node:test";
import assert from "node:assert/strict";
import { BEHIND_SCALE, pressMoved, HAND_LAYOUT_WORDS, HAND_LAYOUTS, handCardWidth, spotlightSlots, uprightIndex } from "../../app/mat/hand-layouts.ts";

test("the hand layouts: the spotlight first (the default), then the player's other choices, each named and described", () => {
  assert.deepEqual([...HAND_LAYOUTS], ["spotlight", "wide", "rail", "fan"]);
  for (const layout of HAND_LAYOUTS) assert.ok(HAND_LAYOUT_WORDS[layout].label && HAND_LAYOUT_WORDS[layout].detail, layout);
});

test("one card stands upright at full size; the others sit behind it, smaller, in hand order on both sides", () => {
  for (const width of [360, 390, 430]) for (const count of [1, 3, 5, 8, 10]) for (let at = 0; at < count; at += 1) {
    const card = handCardWidth("spotlight", width, count);
    const slots = spotlightSlots(count, at, width, card);
    assert.equal(slots.length, count);
    const up = slots[at];
    assert.equal(up.scale, 1); assert.equal(up.rotate, 0);
    assert.ok(slots.every((slot, index) => index === at || (slot.scale === BEHIND_SCALE && slot.z < up.z)), "the upright card is in front");
    // Hand order: the cards before it are to its left, the cards after it to its right, each further out.
    for (let index = 1; index < count; index += 1) assert.ok(slots[index].x > slots[index - 1].x, `order at ${width}/${count}/${at}`);
    // The whole hand is on screen: the upright card fully, and every card behind at least by its centre.
    assert.ok(Math.abs(up.x) + card / 2 <= width / 2, `upright card on screen at ${width}/${count}/${at}`);
    for (const slot of slots) assert.ok(Math.abs(slot.x) <= width / 2, `card centre on screen at ${width}/${count}/${at}`);
  }
});

test("the upright card leans toward the emptier side, so a hand whose first card is up still sits centred", () => {
  const first = spotlightSlots(8, 0, 390, 140);
  const last = spotlightSlots(8, 7, 390, 140);
  assert.ok(first[0].x < 0 && last[7].x > 0);
  assert.equal(spotlightSlots(5, 2, 390, 140)[2].x, 0);
});

test("the card that stands up: the picked one, Auto's next play, the last brought up, else the first playable, else not Junk", () => {
  const hand = [{ id: "a", playable: false, junk: true }, { id: "b", playable: false, junk: false }, { id: "c", playable: true, junk: false }];
  assert.equal(uprightIndex(hand), 2);
  assert.equal(uprightIndex(hand, { peek: "a" }), 0);
  assert.equal(uprightIndex(hand, { autoPick: "b", peek: "a" }), 1);
  assert.equal(uprightIndex(hand, { picked: "a", autoPick: "b" }), 0);
  assert.equal(uprightIndex(hand.map((card) => ({ ...card, playable: false }))), 1, "no playable card: the first that is not Junk");
  assert.equal(uprightIndex([{ id: "x", playable: false, junk: true }, { id: "y", playable: false, junk: true }, { id: "z", playable: false, junk: true }]), 1);
  assert.equal(uprightIndex([]), -1);
});

import { readFileSync } from "node:fs";
import { fanSlots, wideSlots } from "../../app/mat/hand-layouts.ts";
import { phoneMatSource } from "../helpers/mat-source.mjs";
const source = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the wide fan and the classic fan keep hand order and keep every card's centre on screen", () => {
  for (const width of [360, 390, 430]) for (const count of [1, 5, 8, 10]) for (const [layout, slotsFor] of [["wide", wideSlots], ["fan", fanSlots]]) {
    const slots = slotsFor(count, width, handCardWidth(layout, width, count));
    for (let index = 1; index < count; index += 1) assert.ok(slots[index].x > slots[index - 1].x, `${layout} order at ${width}/${count}`);
    for (const slot of slots) assert.ok(Math.abs(slot.x) <= width / 2, `${layout} on screen at ${width}/${count}`);
  }
});

test("the hand layout is the player's choice, kept in the user preferences through the merging update", () => {
  const prefs = source("app/platform/user-preferences.ts");
  assert.match(prefs, /handLayout: "spotlight",/);
  assert.match(prefs, /handLayout: isHandLayout\(saved\.handLayout\) \? saved\.handLayout : DEFAULT_USER_PREFERENCES\.handLayout,/);
  const setting = source("app/mat/hand-layout-setting.tsx");
  assert.match(setting, /updateUserPreferences\(\{ handLayout: layout \}\)/);
  assert.doesNotMatch(setting, /writeUserPreferences/);
  // Play Settings groups the preference with other match controls and has a link to its sheet.
  const settings = source("app/shell/settings-page.tsx");
  assert.match(settings, /<SettingsRows label="Match controls" heading>[\s\S]*?<SettingRow label="Hand layout"[^\n]*value=\{HAND_LAYOUT_WORDS\[handLayout\]\.label\}[^\n]*addressed=\{routeSetting === "hand-layout"\}[^\n]*><HandLayoutSettings/);
  assert.match(setting, /<HandLayoutPreview layout=\{id\} \/>/);
  assert.match(setting, /aria-pressed=\{on\}/);
  // The address no longer picks a layout.
  assert.doesNotMatch(phoneMatSource(), /\?hand=|handLayoutFrom|URLSearchParams/);
  assert.match(phoneMatSource(), /const layout = useHandLayout\(\);/);
});

test("every layout keeps the hand's keys, touch rules and reduced motion", () => {
  const mat = phoneMatSource();
  const css = source("app/mat/phone-mat.css");
  // Keyboard: ← → Home End along the hand in every layout, from the card in focus.
  assert.match(mat, /\(\{ ArrowRight: from \+ 1, ArrowLeft: from - 1, Home: 0, End: cards\.length - 1 \} as Record<string, number>\)\[event\.key\]/);
  // Touch: the sideways scrub picks cards in the fans and the spotlight; in the rail a sideways swipe scrolls instead.
  assert.match(mat, /event\.pointerType !== "mouse" && layout !== "rail"/);
  assert.match(css, /\.pm-hand\[data-hand="rail"\] \.pm-fan \{ display: flex;[^}]*overflow-x: auto;[^}]*touch-action: pan-x pan-y;/);
  // Every layout's hand keeps its own swipes away from any pager around it.
  assert.match(mat, /className="pm-fan pf-fan" data-pager-ignore=""/);
  // The rail scrolls inside the screen and never widens the mat (the action bar stays whole at 360).
  assert.match(css, /\.phone-mat \.pm-hand \{ grid-area: hand; min-width: 0; \}/);
  // Reduced motion: the mat's still mode drops every transition, in every layout.
  assert.match(css, /\.phone-mat\.is-still \*, \.phone-mat\.is-still \*::before, \.phone-mat\.is-still \*::after \{ animation: none !important; transition: none !important; \}/);
  // Spotlight: the cards behind carry their name down their outer edge, after their playable mark (▲ action or ✕ NOT
  // NOW), out of the accessible name (the card says both).
  assert.match(source("app/mat/phone-hand-card.tsx"), /slot\.behind && <span className=\{`pm-card-name is-\$\{slot\.behind < 0 \? "left" : "right"\}`\} aria-hidden="true"><EdgeMark playable=\{playable\} action=\{action\} why=\{why\} auto=\{Boolean\(auto\)\} \/>\{card\.name\}<\/span>/);
});

test("the chosen hand layout survives page changes: the app keeps no copy of the profile and writes none back", () => {
  // The app used to write its presentation state back on every page change; holding the whole saved record there undid a
  // hand layout chosen in Settings > Play on the next page (decision 295). Since decision 307 the app reads the profile
  // from storage and files only the field the player chose (tests/platform/profile-persistence.test.mjs).
  const app = source("app/shell/companion-app.tsx");
  assert.doesNotMatch(app, /useState<PresentationPreferences>\(/, "no presentation state of its own");
  assert.match(app, /presentationOf\(profile\)/);
  const pick = source("app/platform/user-preferences.ts").match(/export const presentationOf = [^;]+;/)[0];
  assert.match(pick, /\(\{ density, reducedMotion, toastDuration, effectIntensity, displayFace \}\)/);
  assert.doesNotMatch(pick, /handLayout/);
});

test("the standing card's long press is a drag once the finger moves in any direction, and a cancelled press never opens the inspector", () => {
  assert.equal(pressMoved(0, 40), true, "a downward drag is a drag");
  assert.equal(pressMoved(0, -40), true);
  assert.equal(pressMoved(-20, 0), true);
  assert.equal(pressMoved(3, -4), false, "a steady finger is still a long press");
  const mat = phoneMatSource();
  assert.match(mat, /if \(pressMoved\(event\.clientX - from\.x, event\.clientY - from\.y\)\)/);
  assert.match(mat, /const onCancel = \(\) => \{ window\.clearTimeout\(press\.current\);/, "a cancelled pointer drops the long-press timer");
  assert.match(mat, /onPointerCancel=\{onCancel\}/);
});

test("the card that stands by default ranks by its action: an Attack or a card before cashing a Bad Habit (mat-clunky PR 1)", () => {
  const habit = { id: "habit", playable: true, junk: true, action: "bad-habit-focus" };
  const practice = { id: "practice", playable: true, junk: false, action: "practice" };
  const attack = { id: "attack", playable: true, junk: false, action: "play-attack" };
  const equip = { id: "equip", playable: true, junk: false, action: "play-card" };
  const stuck = { id: "stuck", playable: false, junk: false, action: null };
  assert.equal(uprightIndex([habit, practice, attack]), 2, "the Attack, not the Bad Habit dealt first");
  assert.equal(uprightIndex([habit, equip, attack]), 2, "play-attack outranks play-card");
  assert.equal(uprightIndex([habit, equip]), 1);
  assert.equal(uprightIndex([habit, practice]), 1, "practice outranks cashing a Bad Habit");
  assert.equal(uprightIndex([stuck, habit]), 1, "a Bad Habit stands only when nothing else is playable");
  assert.equal(uprightIndex([attack, { ...attack, id: "attack-2" }]), 0, "ties go to the leftmost");
  assert.equal(uprightIndex([habit, attack], { peek: "habit" }), 0, "a card brought up by hand still wins");
});

test("the upright card keeps clear of the Hand list button at the fan's left edge (no chip under it)", () => {
  const free = spotlightSlots(7, 0, 390, 140);
  const kept = spotlightSlots(7, 0, 390, 140, { leftReserve: 64 });
  assert.ok(390 / 2 + free[0].x - 70 < 64, "unbounded, the first card leans under the button");
  assert.ok(390 / 2 + kept[0].x - 70 >= 64 - 0.01, "bounded, its left edge stays right of it");
  assert.deepEqual(spotlightSlots(7, 3, 390, 140, { leftReserve: 64 }), spotlightSlots(7, 3, 390, 140), "a centred upright card is untouched");
});

test("while a card stands, its empty slot sits where the cards on both sides get the same strip each", () => {
  const card = 92, slot = 64, slots = spotlightSlots(7, 2, 250, card, { uprightWidth: slot });
  const steps = (side) => slots.filter((one) => one.behind === side).map((one) => Math.abs(one.x - slots[2].x)).sort((a, b) => a - b);
  const left = steps(-1), right = steps(1);
  const gap = (list) => list.length > 1 ? list[1] - list[0] : null;
  assert.ok(Math.abs(gap(left) - gap(right)) < 0.01, `left ${gap(left)} vs right ${gap(right)}`);
  assert.deepEqual(spotlightSlots(7, 2, 250, card), spotlightSlots(7, 2, 250, card, { uprightWidth: card }), "the idle spotlight is unchanged");
});
