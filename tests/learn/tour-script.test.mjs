// The spotlight tour engine (app/learn/tour/tour-script.ts), its saved progress (app/learn/tour/tour-progress.ts) and the overlay's
// placement arithmetic (app/learn/tour/spotlight-geometry.ts): every tour file validates, the closed condition vocabulary
// behaves, catching up passes what the player already did, the note never covers its target, and saves are data.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { afterNext, fillText, foldTarget, guideFor, holds, litTargets, parseTour, tourErrors, tourPosition, tourProgress } from "../../app/learn/tour/tour-script.ts";
import { fileTour, parseTours, readTours, startTour, tourEntry } from "../../app/learn/tour/tour-progress.ts";
import { TourRunner } from "../../app/learn/tour/tour-runner.ts";
import { COACH_WIDTH, GUTTER, holePath, placeCoach, placeNote, targetSelector, unionBox } from "../../app/learn/tour/spotlight-geometry.ts";
import { TOURS } from "../../app/learn/tour/tours.ts";
import { recordSpec } from "../../app/platform/save-manifest.ts";

const dir = new URL("../../content/tours/", import.meta.url);
const tourFiles = readdirSync(dir).filter((name) => name.endsWith(".json") && name !== "tour.schema.json");
const read = (name) => JSON.parse(readFileSync(new URL(name, dir), "utf8"));
// The starters launch matches (browser modules); the test reads their list as text.
const starters = readFileSync(new URL("../../app/learn/tour/tour-starters.ts", import.meta.url), "utf8");

test("every tour file in content/tours validates, is registered, and can be started from Settings", () => {
  assert.ok(tourFiles.length >= 1);
  for (const name of tourFiles) {
    assert.deepEqual(tourErrors(read(name)), [], name);
    const { id } = read(name);
    assert.ok(TOURS.some((tour) => tour.id === id), `${id} is listed in app/learn/tour/tours.ts`);
    assert.match(starters, new RegExp(`"${id}":`), `${id} has a "Show me again" starter in app/learn/tour/tour-starters.ts`);
  }
});

test("the JSON schema and the loader agree on what a tour and a step require", () => {
  const schema = read("tour.schema.json");
  assert.deepEqual([...schema.required].sort(), ["guide", "id", "outro", "steps", "summary", "surface", "title", "version"]);
  assert.deepEqual([...schema.definitions.step.required].sort(), ["advance", "id", "text", "title"]);
  assert.deepEqual(Object.keys(schema.definitions.target.properties).sort(), ["card", "kind", "look", "othersNote", "tour", "value", "when"]);
  assert.deepEqual(Object.keys(schema.definitions.guide.properties).sort(), ["art", "name", "outro", "say"]);
});

const minimal = (steps) => ({ id: "t", version: 1, surface: "mat", title: "T", summary: "S", guide: { name: "G" }, outro: "O", steps });
const step = (id, extra = {}) => ({ id, title: id, text: id, advance: "next", ...extra });

test("the loader lists every problem in a broken tour", () => {
  const errors = tourErrors(minimal([
    step("a", { advance: { when: { fact: "x", near: 2 } } }),
    step("a", { target: { tour: "Bad Hook" } }),
    step("c", { waitFor: { fact: "x", is: 1 } }),
    step("d", { colour: "red", showIf: { all: [] } }),
    step("e", { brief: "" }),
  ]));
  assert.ok(errors.some((line) => line.includes('unknown test "near"')));
  assert.ok(errors.some((line) => line.includes('"a" is used twice')));
  assert.ok(errors.some((line) => line.includes("target[0].tour")));
  assert.ok(errors.some((line) => line.includes("waitText")));
  assert.ok(errors.some((line) => line.includes('unknown field "colour"')));
  assert.ok(errors.some((line) => line.includes("non-empty list")));
  assert.ok(errors.some((line) => line.includes("steps[4].brief")));
  assert.throws(() => parseTour(minimal([])), /steps: a non-empty list/);
});

test("a tour file has no one-time offer block: the Forge's first-visit sheet was retired (owner, Dec 14)", () => {
  const offered = { ...minimal([step("a")]), offer: { eyebrow: "e", title: "t", text: "x", accept: "a", decline: "d" } };
  assert.ok(tourErrors(offered).includes('unknown field "offer"'));
  assert.ok(TOURS.every((tour) => !("offer" in tour.extra)), "no shipped tour carries offer copy nothing shows");
});

test("conditions: is, atLeast, atMost, has, all, any, not; a missing fact never holds", () => {
  const facts = { phase: "player-yell", round: 1, hand: ["A", "B"], hp: { them: 5 }, over: false };
  assert.equal(holds({ fact: "phase", is: "player-yell" }, facts), true);
  assert.equal(holds({ fact: "hp.them", atMost: 5 }, facts), true);
  assert.equal(holds({ fact: "hp.them", atLeast: 6 }, facts), false);
  assert.equal(holds({ fact: "hand", has: "B" }, facts), true);
  assert.equal(holds({ all: [{ fact: "round", is: 1 }, { fact: "over", is: false }] }, facts), true);
  assert.equal(holds({ any: [{ fact: "round", is: 2 }, { fact: "hand", has: "Z" }] }, facts), false);
  assert.equal(holds({ not: { fact: "phase", is: "player-ascend" } }, facts), true);
  assert.equal(holds({ fact: "missing", is: null }, facts), false);
  assert.equal(holds({ fact: "missing", atMost: 99 }, facts), false);
});

test("copy placeholders are filled from live facts; unknown ones stay visible instead of printing 'undefined'", () => {
  assert.equal(fillText("Card {a.card} − DEF {a.def} = {a.damage}. {nope}", { a: { card: 2, def: 1, damage: 3 } }), "Card 2 − DEF 1 = 3. {nope}");
});

const sample = parseTour(minimal([
  step("hello"),
  step("press", { advance: { when: { fact: "pressed", is: true } } }),
  step("branch", { optional: true, showIf: { fact: "blocked", is: true }, advance: { when: { fact: "countered", is: true } } }),
  step("wait", { waitFor: { fact: "theirTurn", is: false }, waitText: "Watch", advance: { when: { fact: "over", is: true } } }),
]));

test("a do step moves on when its condition holds; a branch is passed over; a waiting step says so", () => {
  const facts = { pressed: false, blocked: false, countered: false, theirTurn: true, over: false };
  assert.equal(tourPosition(sample, facts, 0).step.id, "hello");
  assert.equal(afterNext(sample, facts, 0).step.id, "press");
  const pressed = { ...facts, pressed: true };
  const next = tourPosition(sample, pressed, 1);
  assert.equal(next.step.id, "wait", "the branch's showIf does not hold, so it is passed over");
  assert.equal(next.waiting, true);
  assert.equal(tourPosition(sample, { ...pressed, theirTurn: false }, 1).waiting, false);
  assert.equal(tourPosition(sample, { ...pressed, blocked: true }, 1).step.id, "branch");
  assert.equal(tourPosition(sample, { ...pressed, over: true }, 3), null, "nothing left");
});

test("catching up: resuming from an early step skips every do step the player already did", () => {
  assert.equal(tourPosition(sample, { pressed: true, blocked: false, theirTurn: false, over: false }, 1).step.id, "wait");
});

test("progress counts the steps every player sees, plus the optional ones this player reached", () => {
  assert.deepEqual(tourProgress(sample, ["hello"], 0), { number: 1, total: 3 });
  assert.deepEqual(tourProgress(sample, ["hello", "press", "branch"], 2), { number: 3, total: 4 });
  assert.deepEqual(tourProgress(sample, ["hello", "press", "wait"], 3), { number: 3, total: 3 }, "a branch not taken is not counted");
  assert.deepEqual(tourProgress(sample, ["wait"], 3), { number: 3, total: 3 }, "after a reload nothing is reached yet, and the step keeps its place");
});

test("alternative endings share a branch: one slot, whichever of its steps the player sees and however many", () => {
  const endings = parseTour(minimal([
    step("hello"),
    step("counter", { branch: "ending", optional: true, advance: { when: { fact: "countered", is: true } } }),
    step("finish", { branch: "ending", optional: true, advance: { when: { fact: "over", is: true } } }),
  ]));
  assert.deepEqual(tourProgress(endings, ["hello"], 0), { number: 1, total: 2 });
  assert.deepEqual(tourProgress(endings, ["hello", "counter"], 1), { number: 2, total: 2 });
  assert.deepEqual(tourProgress(endings, ["hello", "finish"], 2), { number: 2, total: 2 });
  assert.deepEqual(tourProgress(endings, ["hello", "counter", "finish"], 2), { number: 2, total: 2 }, "a second ending keeps the slot: the count never jumps");
});

test("a target can be lit only while a condition holds", () => {
  const two = parseTour(minimal([step("go", { target: [{ tour: "proceed", when: { fact: "phase", is: "start" } }, { tour: "card", when: { fact: "phase", is: "play" } }, { tour: "help" }], advance: { when: { fact: "over", is: true } } })]));
  assert.deepEqual(litTargets(two.steps[0], { phase: "start" }).map((target) => target.tour), ["proceed", "help"]);
  assert.deepEqual(litTargets(two.steps[0], { phase: "play" }).map((target) => target.tour), ["card", "help"]);
  assert.match(tourErrors(minimal([step("bad", { target: { tour: "x", when: { fact: "a", near: 1 } } })])).join(), /when: unknown test/);
  assert.match(tourErrors(minimal([step("bad", { branch: "Not An Id" })])).join(), /branch/);
});

test("saved progress is data: malformed entries read as unseen, and only the listed statuses survive", () => {
  assert.deepEqual(parseTours("not json"), {});
  assert.deepEqual(parseTours("[1,2]"), {});
  assert.deepEqual(parseTours(JSON.stringify({ a: { status: "completed", version: 1 }, b: { status: "hacked", version: 1 }, c: { status: "skipped", version: 0 }, d: "x", e: { status: "in-progress", version: 2, step: 7 } })),
    { a: { status: "completed", version: 1 }, e: { status: "in-progress", version: 2 } });
});

test("a tour's entry is written through the storage adapter, once per change, and the record is in the save manifest", () => {
  const data = new Map();
  let writes = 0;
  const store = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => { writes += 1; data.set(key, value); } };
  assert.equal(fileTour("first-match", { status: "in-progress", version: 1, step: "welcome" }, store), true);
  assert.equal(fileTour("first-match", { status: "in-progress", version: 1, step: "welcome" }, store), false);
  assert.equal(writes, 1);
  fileTour("forge-first-card", { status: "completed", version: 1 }, store);
  assert.deepEqual(Object.keys(readTours(store)), ["first-match", "forge-first-card"]);
  assert.ok([...data.keys()].every((key) => key === "paper-fu:paper-fu-tours-v1"));
  assert.equal(recordSpec("paper-fu-tours-v1")?.policy, "progress");
  const blocked = { getItem: () => null, setItem: () => { throw new Error("blocked"); } };
  assert.equal(fileTour("first-match", { status: "skipped", version: 1 }, blocked), false, "blocked storage never breaks the tour");
});

// ---------- The overlay's placement ----------

const phone = { width: 390, height: 844 };
const overlaps = (a, b) => a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height;

test("on a phone the note spans the width with 16px gutters and sits on the roomier side, never over the target", () => {
  const card = { left: 150, top: 600, width: 90, height: 130 };
  const place = placeNote(phone, [card], { width: 440, height: 180 });
  assert.equal(place.side, "above");
  assert.equal(place.width, phone.width - 2 * GUTTER);
  assert.equal(place.left, GUTTER);
  assert.ok(!overlaps({ left: place.left, top: place.top, width: place.width, height: 180 }, card));
  const top = placeNote(phone, [{ left: 20, top: 60, width: 350, height: 80 }], { width: 440, height: 180 });
  assert.equal(top.side, "below");
  assert.ok(top.pointer >= 18 && top.pointer <= top.width - 18);
});

test("with targets at the top and the bottom (the incoming strike and the answers), the note goes in the band between", () => {
  const boxes = [{ left: 214, top: 146, width: 170, height: 72 }, { left: 6, top: 562, width: 150, height: 182 }, { left: 6, top: 782, width: 378, height: 58 }];
  const place = placeNote(phone, boxes, { width: 440, height: 200 });
  assert.equal(place.side, "between");
  assert.ok(boxes.every((box) => !overlaps({ left: place.left, top: place.top, width: place.width, height: 200 }, box)));
});

test("on a short phone a tall target folds the note to a strip at the far edge", () => {
  const short = { width: 360, height: 780 };
  const low = { left: 40, top: 200, width: 280, height: 420 };
  assert.equal(placeNote(short, [low], { width: 440, height: 220 }).side, "strip-top", "a target low on the screen: the strip goes to the top");
  const high = { left: 40, top: 100, width: 280, height: 560 };
  assert.equal(placeNote(short, [high], { width: 440, height: 220 }).side, "strip-bottom");
});

test("a phone on its side: no band is tall enough, so the note narrows into the free column beside the card", () => {
  const landscape = { width: 844, height: 390 };
  const card = { left: 433, top: 12, width: 216, height: 290 };
  const dock = { left: 357, top: 321, width: 234, height: 66 };
  const place = placeNote(landscape, [card, dock], { width: 440, height: 160 });
  assert.equal(place.side, "left");
  assert.ok(place.left >= GUTTER && place.left + place.width <= dock.left, "inside the screen, clear of the targets");
  assert.ok(place.width >= 280 && place.width < 440);
});

test("on a wide screen the note sits beside its target when there is room, inside the viewport", () => {
  const desk = { width: 1440, height: 900 };
  const place = placeNote(desk, [{ left: 300, top: 700, width: 120, height: 160 }], { width: 420, height: 200 });
  assert.equal(place.side, "right");
  assert.ok(place.top + 200 <= desk.height - GUTTER);
  assert.equal(placeNote(desk, [], { width: 420, height: 200 }).side, "centre");
});

test("the coach strip stands on the dock's buttons, and moves to the top only when it would cover a lit control", () => {
  const dockTop = 740;
  const hud = { left: 6, top: 446, width: 378, height: 72 };
  const place = placeCoach(phone, [hud, { left: 4, top: 782, width: 382, height: 58 }], 130, dockTop);
  assert.equal(place.side, "coach-bottom");
  assert.ok(place.top + 130 <= dockTop, "above the dock's buttons, never over them");
  assert.equal(place.left, GUTTER);
  assert.equal(place.width, phone.width - 2 * GUTTER);
  const handCard = { left: 218, top: 560, width: 136, height: 166 };
  const lifted = placeCoach(phone, [handCard], 130, dockTop);
  assert.deepEqual([lifted.side, lifted.top], ["coach-top", GUTTER], "a lit hand card under the strip sends it to the top");
  assert.equal(placeCoach(phone, [], 130, null).top, phone.height - GUTTER - 130, "no dock to stand on: the bottom edge");
  assert.equal(placeCoach({ width: 1440, height: 900 }, [], 130, 820).width, COACH_WIDTH, "a wide screen keeps it one line, not a banner");
});

test("folding: an explain step followed by a do step is that step's lead-in, and takes no slot in Step n of m", () => {
  const tour = parseTour({ id: "fold", version: 1, surface: "mat", title: "Fold", summary: "s", outro: "o", guide: { name: "G" }, steps: [
    { id: "hello", title: "Hello", text: "Read me.", advance: "next" },
    { id: "press", title: "Press", text: "Press it.", target: { tour: "go" }, advance: { when: { fact: "pressed", is: true } } },
    { id: "bye", title: "Bye", text: "Read me too.", advance: "next" },
  ] });
  assert.deepEqual(tour.steps.map((_, index) => foldTarget(tour, index)), [1, null, null], "the last explain step has no do step to lead into");
  assert.deepEqual([0, 1, 2].map((index) => tourProgress(tour, [], index, { fold: true })), [{ number: 1, total: 2 }, { number: 1, total: 2 }, { number: 2, total: 2 }]);
  assert.deepEqual(tourProgress(tour, [], 2), { number: 3, total: 3 }, "unfolded, every step counts");
  const store = { data: new Map(), getItem(key) { return this.data.get(key) ?? null; }, setItem(key, value) { this.data.set(key, value); } };
  startTour(tour, store);
  const runner = new TourRunner(tour, store, { fold: true });
  runner.settle({ pressed: false }, false);
  const view = runner.view({ pressed: false }, false);
  assert.deepEqual([view.step.id, view.step.kind, view.step.lead], ["press", "do", "Read me."]);
  runner.settle({ pressed: true }, false);
  assert.equal(runner.view({ pressed: true }, false).step.id, "bye", "doing the thing passes its lead-in too");
  assert.equal(runner.view({ pressed: true }, false).step.kind, "explain", "a lesson with nothing after it keeps its Next");
});

test("the scrim's cut-outs and the target selector", () => {
  assert.equal(holePath({ width: 100, height: 50 }, [{ left: 10, top: 5, width: 20, height: 10 }]), "M0 0H100V50H0ZM10 5h20v10h-20Z");
  assert.deepEqual(unionBox([{ left: 10, top: 10, width: 10, height: 10 }, { left: 30, top: 0, width: 5, height: 5 }]), { left: 10, top: 0, width: 25, height: 20 });
  assert.equal(unionBox([]), null);
  assert.equal(holePath({ width: 100, height: 50 }, [{ left: 10, top: 5, width: 20, height: 10 }, { left: 25, top: 5, width: 20, height: 10 }]), "M0 0H100V50H0ZM10 5h35v10h-35Z", "overlapping holes merge, so neither is filled in again");
  assert.equal(targetSelector({ tour: "hand-card", card: "DDB-STA-CORE-004" }), '[data-tour~="hand-card"][data-tour-card="DDB-STA-CORE-004"]');
  assert.equal(targetSelector({ tour: "hand-card", kind: "attack" }), '[data-tour~="hand-card"][data-tour-kind="attack"]');
  assert.equal(targetSelector({ tour: "forge-zone", value: "Low" }), '[data-tour~="forge-zone"][data-tour-value="Low"]', "a value narrows a hook to one choice");
});

// ---------- Guides who take turns, the Next label, and the run count ----------

const memoryStore = () => { const data = new Map(); return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }; };
const cast = (steps) => ({ ...minimal(steps), guide: [{ name: "A", say: { hello: "A says hello to {who}." }, outro: "A signs off." }, { name: "B", art: "Bee" }, { name: "C" }] });

test("several guides take turns, one per run, in the file's order; a guide's own words replace a step's text", () => {
  const tour = parseTour(cast([step("hello"), step("bye", { nextLabel: "Finish" })]));
  assert.deepEqual([1, 2, 3, 4, 7].map((run) => guideFor(tour, run).name), ["A", "B", "C", "A", "A"]);
  assert.equal(guideFor(tour, 0).name, "A", "a tour never started reads as its first run");
  assert.equal(guideFor(parseTour(minimal([step("x")])), 5).name, "G", "one guide guides every run");
  const store = memoryStore();
  assert.equal(startTour(tour, store), 1);
  const first = new TourRunner(tour, store);
  assert.equal(first.guide.name, "A");
  const view = first.view({ who: "you" }, false);
  assert.equal(view.step.text, "A says hello to you.");
  assert.equal(view.step.nextLabel, "Next");
  assert.equal(startTour(tour, store), 2, "Show me again counts a new run");
  const second = new TourRunner(tour, store);
  assert.equal(second.guide.name, "B");
  assert.equal(second.view({}, false).step.text, "hello", "a guide without words for a step says the step's own text");
  second.settle({}, false);
  assert.equal(tourEntry(tour.id, store).runs, 2, "the run count survives every save of the step");
  assert.equal(new TourRunner(tour, store).guide.name, "B", "a reload keeps the run's guide");
});

test("Next on the last step (or the last of its ending's branch) completes the tour; elsewhere an empty tail is the outro", () => {
  const tour = parseTour(cast([step("hello"), step("end-a", { branch: "end", showIf: { fact: "a", is: true }, nextLabel: "Finish" }), step("end-b", { branch: "end", showIf: { fact: "a", is: false }, nextLabel: "Finish" })]));
  const store = memoryStore();
  startTour(tour, store);
  const runner = new TourRunner(tour, store);
  runner.settle({ a: true }, false);
  runner.next({ a: true }, false);
  assert.equal(runner.view({ a: true }, false).step.nextLabel, "Finish");
  runner.next({ a: true }, false);
  assert.equal(runner.outcome, "completed");
  assert.equal(tourEntry(tour.id, store).status, "completed");
  const tail = parseTour(cast([step("hello"), step("press", { advance: { when: { fact: "p", is: true } } })]));
  const fresh = memoryStore();
  startTour(tail, fresh);
  const early = new TourRunner(tail, fresh);
  early.next({ p: true }, false);
  assert.equal(early.view({ p: true }, false).status, "outro", "the player already did the rest: the outro says so");
  assert.equal(early.view({ p: true }, false).text, "A signs off.", "in the guide's own words");
  startTour(tail, fresh);
  assert.equal(new TourRunner(tail, fresh).view({ p: true }, false).status, "running");
  const second = new TourRunner(tail, fresh);
  second.next({ p: true }, false);
  assert.equal(second.view({ p: true }, false).text, "O", "a guide with no outro of their own says the tour's");
});

test("guides, values and Next labels are checked like everything else in a tour file", () => {
  const errors = tourErrors({ ...minimal([step("a"), step("b", { advance: { when: { fact: "x", is: 1 } }, nextLabel: "Go" })]), guide: [{ name: "A", say: { nope: "Hi" }, hat: 1 }, {}] });
  assert.ok(errors.some((line) => line.includes('"nope" is not a step')));
  assert.ok(errors.some((line) => line.includes('unknown field "hat"')));
  assert.ok(errors.some((line) => line.includes("guide[1].name")));
  assert.ok(errors.some((line) => line.includes("steps[1].nextLabel")), "a Next label belongs to an explain step");
  assert.match(tourErrors({ ...minimal([step("a")]), guide: [] }).join(), /non-empty list of guides/);
  assert.match(tourErrors(minimal([step("a", { target: { tour: "x", value: "" } })])).join(), /value/);
  assert.deepEqual(parseTours(JSON.stringify({ a: { status: "in-progress", version: 1, runs: 3 }, b: { status: "skipped", version: 1, runs: -1 } })), { a: { status: "in-progress", version: 1, runs: 3 }, b: { status: "skipped", version: 1 } });
});
