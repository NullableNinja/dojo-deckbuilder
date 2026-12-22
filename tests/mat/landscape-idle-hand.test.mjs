// The phone hand with nothing standing (app/mat/hand-layouts.ts; docs/decisions/landscape-idle-hand.md). Sideways the
// hand is a 238px column beside the action column at 844x390, and its spotlight fits it: every card a finger and the
// tour can reach, nothing under the action column. Upright, no card's corner leaves the screen, and the fitted width
// holds while a card stands (LIH-13). Sideways, while a card stands, the hand is exactly what it was (pinned).
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { BEHIND_SCALE, handCardWidth, spotlightSlots } from "../../app/mat/hand-layouts.ts";
import { fitCardWidth, fitHand } from "../../app/mat/hand-fit.ts";

const MIN_TAP_AREA = 44 * 44;
/** The 844x390 hand column's fan (238px wide) and the room under Hand list's row (the hand's inner height). */
const SIDEWAYS = { width: 238, room: 268 };

/** A slot's card as the mat's CSS draws it: a 5:7 card turned and scaled about its foot, its foot `drop + 4` below the
 *  fan's (phone-mat.css, the spotlight's `.pm-slot` transform). Corners are relative to the fan's foot, at its centre. */
function corners(slot, cardWidth) {
  const scale = slot.scale ?? 1, turn = slot.rotate * Math.PI / 180, tall = cardWidth * 1.4;
  return [[-cardWidth / 2, -tall], [cardWidth / 2, -tall], [cardWidth / 2, 0], [-cardWidth / 2, 0]].map(([u, v]) => {
    const x = u * scale, y = v * scale;
    return [x * Math.cos(turn) - y * Math.sin(turn) + slot.x, x * Math.sin(turn) + y * Math.cos(turn) + slot.drop + 4];
  });
}

const inside = (polygon, [x, y]) => {
  let hit = false;
  for (let a = 0, b = polygon.length - 1; a < polygon.length; b = a, a += 1) {
    const [xa, ya] = polygon[a], [xb, yb] = polygon[b];
    if ((ya > y) !== (yb > y) && x < (xb - xa) * (y - ya) / (yb - ya) + xa) hit = !hit;
  }
  return hit;
};

/** Each card's box, the area a tap lands on it (every 1px, above the screen's foot), whether one of the tour's three
 *  points is its own (app/learn/tour/spotlight-overlay.tsx `reachable`), and whether, lit (lifted to the front), a tap
 *  at its centre lands on it. */
function measureHand(slots, cardWidth) {
  const cards = slots.map((slot, index) => ({ index, z: slot.z ?? index + 1, polygon: corners(slot, cardWidth) }));
  const topAt = (point, lit = -1) => cards.filter((card) => inside(card.polygon, point)).sort((a, b) => (b.index === lit ? 1e9 : b.z) - (a.index === lit ? 1e9 : a.z))[0]?.index ?? -1;
  return cards.map((card) => {
    const xs = card.polygon.map(([x]) => x), ys = card.polygon.map(([, y]) => y);
    const box = { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
    let hits = 0;
    for (let x = Math.ceil(box.left) + .5; x < box.right; x += 1) for (let y = Math.ceil(box.top) + .5; y < Math.min(0, box.bottom); y += 1) if (topAt([x, y]) === card.index) hits += 1;
    const at = (fx, fy) => [box.left + (box.right - box.left) * fx, box.top + (box.bottom - box.top) * fy];
    return { ...box, tap: hits, tour: [[.5, .5], [.25, .25], [.75, .25]].some(([fx, fy]) => topAt(at(fx, fy)) === card.index), litCentre: topAt(at(.5, .5), card.index) === card.index };
  });
}

test("sideways, every idle hand of 5, 6 and 7 cards fits the 844x390 column wherever its upright card stands", () => {
  for (const count of [5, 6, 7]) {
    const cardWidth = fitCardWidth("spotlight", handCardWidth("spotlight", SIDEWAYS.width, count), SIDEWAYS.room, { width: SIDEWAYS.width, count });
    for (let at = 0; at < count; at += 1) {
      measureHand(spotlightSlots(count, at, SIDEWAYS.width, cardWidth, { sideways: true }), cardWidth).forEach((card, index) => {
        const where = `${count} cards, card ${index + 1} of ${count}, upright ${at + 1}, ${cardWidth}px wide`;
        assert.ok(card.tour, `${where}: one of the tour's three points is uncovered`);
        assert.ok(card.tap >= MIN_TAP_AREA, `${where}: ${card.tap}px² to tap (needs ${MIN_TAP_AREA})`);
        assert.ok(card.left >= -SIDEWAYS.width / 2 && card.right <= SIDEWAYS.width / 2, `${where}: inside the column, off the action column (${card.left.toFixed(1)}..${card.right.toFixed(1)})`);
        assert.ok(card.litCentre, `${where}: lit, a tap at its centre lands on it`);
      });
    }
  }
});

test("sideways the cards shrink to fit the column's width as well as its height, the same width wherever the upright card stands", () => {
  const widths = [5, 6, 7].map((count) => fitCardWidth("spotlight", 128, SIDEWAYS.room, { width: SIDEWAYS.width, count }));
  assert.ok(widths.every((width) => width < 127), `narrower than the height-bound 127px: ${widths}`);
  assert.ok(widths[0] >= widths[1] && widths[1] >= widths[2], `a bigger hand, smaller cards: ${widths}`);
  assert.ok(widths[2] >= 80, `seven cards still read: ${widths[2]}px`);
  assert.equal(fitCardWidth("spotlight", 128, SIDEWAYS.room, { width: SIDEWAYS.width, count: 7 }, true), 128, "a card standing: the height alone");
  assert.equal(fitCardWidth("spotlight", 128, SIDEWAYS.room), 128, "no fan to fit: the height alone");
  assert.equal(fitCardWidth("rail", 128, SIDEWAYS.room, { width: SIDEWAYS.width, count: 7 }), 128, "only the spotlight overlaps");
  // The room is the hand's inner height, not the fan's own: after a play the cards grow back (no ratchet).
  assert.ok(fitCardWidth("spotlight", 128, SIDEWAYS.room, { width: SIDEWAYS.width, count: 6 }) > widths[2]);
});

test("sideways the cards behind stand untilted, a step lower each one further out, and never sink below the upright card's foot", () => {
  const slots = spotlightSlots(7, 1, SIDEWAYS.width, 94, { sideways: true });
  const behind = slots.filter((slot) => slot.behind);
  assert.ok(behind.every((slot) => slot.rotate === 0));
  assert.ok(behind.every((slot) => slot.drop <= slots[1].drop), "no card's foot below the upright card's");
  const right = behind.filter((slot) => slot.behind === 1);
  for (let index = 1; index < right.length; index += 1) assert.ok(right[index].drop > right[index - 1].drop, "further out, lower");
  assert.deepEqual(spotlightSlots(7, 1, 382, 140, { leftReserve: 64 }), spotlightSlots(7, 1, 382, 140, { leftReserve: 64, sideways: false }), "upright, nothing changes");
});

test("upright at 360, 390 and 412, no card's edge leaves the screen, its tilt included (Basic Jab left it at 390)", () => {
  for (const screen of [360, 390, 412]) for (let count = 1; count <= 8; count += 1) for (let at = 0; at < count; at += 1) {
    const fan = screen - 8, cardWidth = handCardWidth("spotlight", fan, count);
    for (const card of measureHand(spotlightSlots(count, at, fan, cardWidth, { leftReserve: 64 }), cardWidth)) {
      assert.ok(card.left >= -screen / 2 - 1e-6 && card.right <= screen / 2 + 1e-6, `${screen}px, ${count} cards, upright ${at + 1}: ${card.left.toFixed(1)}..${card.right.toFixed(1)}`);
    }
  }
});

/** Upright, the idle fan's fit (LIH-11): the fan is 8px narrower than the screen; Hand list keeps 64px. */
const uprightFit = (screen, count) => fitHand("spotlight", handCardWidth("spotlight", screen - 8, count), null, { width: screen - 8, count, leftReserve: 64 });
const uprightWidth = (screen, count) => uprightFit(screen, count).cardWidth;

test("upright, idle: the cards shrink only as far as a crowded hand needs, never below 100px, and 5-card hands keep their size", () => {
  const widths = Object.fromEntries([360, 390, 412].map((screen) => [screen, [5, 6, 7].map((count) => uprightWidth(screen, count))]));
  assert.deepEqual(widths, { 360: [128, 117, 128], 390: [140, 136, 117], 412: [140, 140, 131] });
  for (const screen of [360, 390, 412]) for (let count = 1; count <= 10; count += 1) assert.ok(uprightWidth(screen, count) >= 100, `${screen}px, ${count} cards: ${uprightWidth(screen, count)}px`);
  assert.equal(fitCardWidth("spotlight", 128, null), 128, "no fan to fit: today's width");
  assert.equal(fitCardWidth("fan", 92, null, { width: 352, count: 7, leftReserve: 64 }), 92, "only the spotlight is fitted");
});

test("upright, idle, every fitted hand of 5 to 7 cards at 360, 390 and 412: steps of at least 26px between cards behind, every corner on screen", () => {
  for (const screen of [360, 390, 412]) for (const count of [5, 6, 7]) {
    if (uprightFit(screen, count).loose) continue;
    const cardWidth = uprightWidth(screen, count), fan = screen - 8;
    for (let at = 0; at < count; at += 1) {
      const slots = spotlightSlots(count, at, fan, cardWidth, { leftReserve: 64 });
      const where = `${screen}px, ${count} cards, upright ${at + 1}, ${cardWidth}px wide`;
      for (let index = 1; index < count; index += 1) if (index !== at && index - 1 !== at) assert.ok(Math.abs(slots[index].x - slots[index - 1].x) >= 26, `${where}: step ${index}`);
      for (const card of measureHand(slots, cardWidth)) assert.ok(card.left >= -screen / 2 - 1e-6 && card.right <= screen / 2 + 1e-6, `${where}: ${card.left.toFixed(1)}..${card.right.toFixed(1)}`);
    }
  }
  assert.ok(BEHIND_SCALE * 114 * 1.4 > 44, "the narrowest fitted hand's cards behind still stand taller than a 44px target");
});

test("upright, 7 or more cards at 360 fit no readable width: the hand keeps main's width and slots exactly (LIH-B1, the rail's case)", () => {
  for (let count = 7; count <= 10; count += 1) assert.deepEqual(uprightFit(360, count), { cardWidth: 128, loose: true }, `${count} cards`);
  const grid = [];
  for (let count = 7; count <= 10; count += 1) for (let at = 0; at < count; at += 1) grid.push(spotlightSlots(count, at, 352, 128, { leftReserve: 64, keepCorners: false }));
  // main's spotlightSlots(count, at, 352, 128, { leftReserve: 64 }) for the same grid, before this PR.
  assert.equal(createHash("sha256").update(JSON.stringify(grid)).digest("hex"), "6c6433706a2fbd8e45b1c6a13848c934da05b7562356241584f1c544912f9e33");
});

test("while a card stands, the slots for a given card width are exactly what they were before the idle hand was refitted (pinned)", () => {
  const grid = [];
  for (const width of [238, 250, 352, 382, 404]) for (const cardWidth of [72, 92, 127, 140]) for (let count = 1; count <= 9; count += 1) for (let at = 0; at < count; at += 1) grid.push(spotlightSlots(count, at, width, cardWidth, { uprightWidth: 64 }));
  assert.equal(createHash("sha256").update(JSON.stringify(grid)).digest("hex"), "0fcbca6628901bdd1bdc874502d84cae7abcf1cb4ebbcdc77581c5edcac8f434");
});

/** A standing hand's grid, as the mat draws it: the card width `fitWidth` gives, then the stand branch's slots. */
function standingGrid(cases, fitWidth) {
  return cases.map(({ count, fanWidth, ...rest }) => {
    const fit = fitWidth({ count, fanWidth, ...rest });
    return { fit, slots: Array.from({ length: count }, (_, at) => spotlightSlots(count, at, fanWidth, fit.cardWidth, { uprightWidth: 64 })) };
  });
}
const digest = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

test("upright, the card width is the same idle and while a card stands, so a tap never resizes the fan (LIH-13)", () => {
  for (const screen of [360, 390, 412]) for (let count = 1; count <= 10; count += 1) {
    const fan = { width: screen - 8, count, leftReserve: 64 }, base = handCardWidth("spotlight", screen - 8, count);
    assert.deepEqual(fitHand("spotlight", base, null, fan, true), fitHand("spotlight", base, null, fan), `${screen}px, ${count} cards`);
  }
  for (const layout of ["wide", "fan", "rail"]) assert.equal(fitCardWidth(layout, 92, null, { width: 352, count: 7, leftReserve: 64 }, true), 92, `${layout}: only the spotlight is fitted`);
});

test("upright, a standing hand of 1 to 10 cards at 360, 390 and 412 keeps its fitted width and the stand branch's slots (pinned)", () => {
  const cases = [];
  for (const screen of [360, 390, 412]) for (let count = 1; count <= 10; count += 1) cases.push({ screen, count, fanWidth: screen - 8 });
  const grid = standingGrid(cases, ({ count, fanWidth }) => fitHand("spotlight", handCardWidth("spotlight", fanWidth, count), null, { width: fanWidth, count, leftReserve: 64 }, true));
  assert.deepEqual(grid.filter((_, index) => cases[index].count === 7).map(({ fit }) => fit), [{ cardWidth: 128, loose: true }, { cardWidth: 117, loose: false }, { cardWidth: 131, loose: false }], "7 cards: 360 loose at today's width, 390 and 412 fitted");
  assert.equal(digest(grid), "d2670c8011dd9d28103c610bf4b6825578f6a39bc8f6888a655e725938a578cf");
});

test("sideways, while a card stands, the hand is exactly what it was before the idle hand was refitted (pinned)", () => {
  const cases = [];
  for (const layout of ["spotlight", "wide", "fan", "rail"]) for (const fanWidth of [238, 250, 330]) for (const room of [150, 200, 238, 268, 1000]) for (const base of [72, 92, 127, 140]) for (let count = 1; count <= 9; count += 1) cases.push({ layout, fanWidth, room, base, count });
  const grid = standingGrid(cases, ({ layout, fanWidth, room, base, count }) => fitHand(layout, base, room, { width: fanWidth, count }, true));
  // main's fitHand(layout, base, room) and spotlightSlots(count, at, fanWidth, cardWidth, { uprightWidth: 64 }) for the same grid, before LIH-13.
  assert.equal(digest(grid), "9090fc922a5707f5e3f76e6eccd17280ecd34099cd6a2f7cafcd5e97382ec035");
});
