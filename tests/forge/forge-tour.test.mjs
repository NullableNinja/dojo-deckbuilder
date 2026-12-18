// The Card Forge's how-to (content/tours/forge-first-card.json) on the spotlight tour engine: the file validates, its
// guides take turns (Alice, Bob, the Dummy, Formless, as data), every control it lights is rendered by the Forge and
// every choice it names is on offer, and the tour finishes, with no browser, on a model of the Forge page built from the
// Forge's own pure modules: the intended line ends with a saved card in the Market, and off-script lines (Just save it,
// a full Market, a Kata, a recipe, wandering off, pausing, skipping) all end too.
import test from "node:test";
import assert from "node:assert/strict";
import { parseRoute, serializeRoute } from "../../app/shell/routing.ts";
import { readFileSync } from "node:fs";
import { FORGE_KINDS, FORGE_MENU, cleanDesign } from "../../app/forge/card-forge.ts";
import { ALL_AUTO, effectChoices, finishPlan, newDesign, recipeDesign, RECIPES, stepBeside, withChange } from "../../app/forge/forge-flow.ts";
import { activeFive, emptyBinder, saveDesign, swapFive, toggleFive } from "../../app/forge/forge-binder.ts";
import { forgeReadiness } from "../../app/forge/forge-readiness.ts";
import { forgeTourFacts } from "../../app/learn/tour/forge-tour-facts.ts";
import { TourRunner } from "../../app/learn/tour/tour-runner.ts";
import { readTours, startTour, tourEntry } from "../../app/learn/tour/tour-progress.ts";
import { factAt, guideFor, litTargets, placeholders, tourHooks } from "../../app/learn/tour/tour-script.ts";
import { tourById, TOURS, toursUnder } from "../../app/learn/tour/tours.ts";
import { withSwitch } from "../../app/play/edition-policy.ts";

const TOUR = tourById("forge-first-card");
const fundamentals = JSON.parse(readFileSync(new URL("../../content/fundamentals.json", import.meta.url), "utf8"));
const source = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const FORGE_SOURCES = ["app/forge/card-forge-page.tsx", "app/forge/forge-home.tsx", "app/forge/forge-builder.tsx", "app/forge/forge-steps.tsx", "app/forge/forge-slip.tsx", "app/forge/forge-segment.tsx", "app/forge/forge-card-screen.tsx"].map(source).join("\n");

/** A small seeded generator (mulberry32), so every run draws the same names. */
function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

const memoryStore = () => { const data = new Map(); return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }; };

/**
 * The Forge page, as far as the tour can tell: its screen, the builder step, the draft, where Finish sends the card and
 * the binder. Each hook the tour lights does what the real control does (app/forge/card-forge-page.tsx), through the same
 * pure functions.
 */
class ForgeModel {
  constructor({ binder = emptyBinder(), slots = 1 } = {}) {
    this.random = seededRandom(11);
    this.binder = binder;
    this.slots = slots;
    this.screen = "home";
    this.step = null;
    this.onePage = false;
    this.design = cleanDesign({});
    this.dest = "market";
    this.swapOut = null;
    this.made = null;
    /** Why the Market cannot take a card even when it is ready (the page's Second Printing line), or null. */
    this.marketClosed = null;
  }
  get taken() { return this.binder.designs.map((entry) => entry.design.name); }
  get blockedBy() { const ready = forgeReadiness(this.design, 1); return ready.ready ? this.marketClosed ?? null : ready.reasons[0]; }
  get plan() { return finishPlan({ dest: this.dest, binder: this.binder, slots: this.slots, uid: null, swapOut: this.swapOut, blockedBy: this.blockedBy }); }
  change(patch) { this.design = withChange(this.design, patch, ALL_AUTO, this.taken, this.random); }
  facts() {
    const plan = this.plan;
    const made = this.made ? this.binder.designs.find((entry) => entry.uid === this.made) : null;
    return forgeTourFacts({
      screen: this.screen, step: this.screen === "build" ? this.step : null, onePage: this.onePage, design: this.design, dest: this.dest, plan, marketOpen: !this.blockedBy,
      startLabel: this.binder.designs.length ? "+ New card" : "Start my first card", saveLabel: plan.kind === "room" || plan.kind === "swap" ? "★ Save and add to my Market" : "Save to My cards",
      made: made ? { name: made.design.name, inMarket: activeFive(this.binder, this.slots).includes(made.uid) } : null,
    });
  }
  /** What tapping a control does. */
  press(hook, value) {
    const actions = {
      "forge-start": () => { this.design = newDesign(this.taken, this.random); this.dest = "market"; this.screen = "build"; this.step = "type"; },
      "forge-type": () => this.change({ kind: value }),
      "forge-zone": () => this.change({ zone: value }),
      "forge-next": () => { this.step = stepBeside(this.step, 1); },
      "forge-power-plus": () => this.change({ power: this.design.power + 1 }),
      "forge-effect": () => { const on = this.design.effects.some((effect) => effect.id === value); this.change({ effects: on ? this.design.effects.filter((effect) => effect.id !== value) : [...this.design.effects, { id: value, amount: 1 }] }); },
      "forge-name": () => this.change({ name: "Desk Sweep" }),
      "forge-dest": () => { this.dest = value; },
      "forge-swap": () => { this.swapOut = activeFive(this.binder, this.slots)[0]; },
      "forge-save": () => this.save(),
      "forge-recipe": () => { this.design = recipeDesign(RECIPES.find((recipe) => recipe.id === value), this.taken, this.random); this.screen = "build"; this.step = "finish"; },
    };
    assert.ok(actions[hook], `the model knows what ${hook} does`);
    actions[hook]();
  }
  save() {
    const plan = this.plan;
    if (plan.kind === "swap" && !plan.out) return; // Save waits until a card is picked to swap out
    const { binder, entry } = saveDesign(this.binder, this.design, { openUid: null, now: "2026-12-11T00:00:00Z", random: this.random });
    let next = binder;
    if (plan.kind === "room") next = toggleFive(next, entry.uid, this.slots).binder;
    if (plan.kind === "swap") next = swapFive(next, plan.out, entry.uid);
    this.binder = next;
    this.made = entry.uid;
    this.screen = "card";
    this.step = null;
  }
}

/** A binder with `count` saved cards, all in the Forge Five. */
function fullBinder(count) {
  const random = seededRandom(3);
  let binder = emptyBinder();
  for (let index = 0; index < count; index += 1) {
    const saved = saveDesign(binder, cleanDesign({ name: `Old Card ${index}` }), { openUid: null, now: "2026-12-01T00:00:00Z", random });
    binder = toggleFive(saved.binder, saved.entry.uid, count).binder;
  }
  return binder;
}

/**
 * Plays the tour on the model the way a player would: on a do step, press the first control it lights to be pressed
 * (with its value); on an explain step, press Next. `detour(stepId, model, runner)` may act off script first (while
 * paused, as the page then is the player's). Returns the step ids seen, the views and the run's outcome.
 */
function play(model, { store = memoryStore(), detour = () => undefined, limit = 60 } = {}) {
  if (!tourEntry(TOUR.id, store) || tourEntry(TOUR.id, store).status !== "in-progress") startTour(TOUR, store);
  const runner = new TourRunner(TOUR, store);
  const seen = [];
  const views = [];
  for (let turn = 0; turn < limit; turn += 1) {
    runner.settle(model.facts(), false);
    const view = runner.view(model.facts(), false);
    if (view.status === "ended") break;
    if (view.status === "outro") { views.push(view); runner.finish(); break; }
    const step = view.step;
    if (seen.at(-1) !== step.id) { seen.push(step.id); views.push(view); }
    if (detour(step.id, model, runner)) continue;
    if (view.status === "paused") { runner.resume(); continue; }
    if (step.waiting) assert.fail(`the tour waits on "${step.id}" (${step.waiting}) with no way on`);
    if (step.kind === "explain") { runner.next(model.facts(), false); continue; }
    const press = litTargets(TOUR.steps.find((entry) => entry.id === step.id), model.facts()).find((target) => !target.look);
    assert.ok(press, `do step "${step.id}" lights something to press`);
    model.press(press.tour, press.value);
  }
  return { runner, seen, views, store };
}

test("the Forge's how-to validates, is registered for the forge surface and starts from Settings or Show me how", () => {
  assert.ok(TOUR, "content/tours/forge-first-card.json is in app/learn/tour/tours.ts");
  assert.equal(TOUR.surface, "forge");
  assert.equal(TOURS.filter((tour) => tour.surface === "forge").length, 1, "the Forge page runs the one Forge tour");
  assert.match(source("app/learn/tour/tour-starters.ts"), /"forge-first-card":/);
  assert.match(source("app/forge/card-forge-page.tsx"), /data-tour="forge-show-me-how" onClick=\{howTo\.start\}/, "Show me how on the Forge's home starts it");
  assert.ok(!("offer" in TOUR.extra), "no first-visit sheet: the owner removed it on Dec 14, so its words are gone too");
});

test("the guide is Alice, Bob, the Dummy or Formless, taking turns run by run, each with a portrait from The Fundamentals", () => {
  const names = TOUR.guides.map((guide) => guide.name);
  assert.deepEqual(names, ["Alice", "Bob", "The Dummy", "Formless"]);
  assert.ok(!JSON.stringify(TOUR).includes("Karen"), "the Forge's guide is not Coach Karen");
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((run) => guideFor(TOUR, run).name), ["Alice", "Bob", "The Dummy", "Formless", "Alice", "Bob"]);
  const examiners = new Set(fundamentals.examiners.map((examiner) => examiner.name));
  for (const guide of TOUR.guides) assert.ok(examiners.has(guide.art ?? guide.name), `${guide.name}'s portrait is an examiner's (app/mat/examiner-actors.ts)`);
  for (const guide of TOUR.guides) assert.ok(guide.say?.start && guide.say?.done && guide.outro, `${guide.name} has a voice of their own`);
  const code = [source("app/forge/forge-how-to.tsx"), source("app/forge/card-forge-page.tsx"), source("app/learn/tour/forge-tour-facts.ts")].join("\n");
  for (const name of names) assert.doesNotMatch(code, new RegExp(`"${name}"`), `no code names ${name}: the rotation is data`);
});

test("every control the tour lights is rendered by the Forge, and every choice it names is on offer", () => {
  for (const hook of tourHooks(TOUR)) assert.match(FORGE_SOURCES, new RegExp(`(data-tour|tour)=[^\\n>]{0,40}"${hook}"`), `the Forge renders data-tour="${hook}"`);
  const values = TOUR.steps.flatMap((step) => step.targets.filter((target) => target.value).map((target) => `${target.tour}=${target.value}`));
  const offered = new Set([
    ...FORGE_KINDS.map((kind) => `forge-type=${kind}`),
    ...FORGE_MENU.zones.map((zone) => `forge-zone=${zone}`),
    ...effectChoices("Attack").picks.map((effect) => `forge-effect=${effect.id}`),
    "forge-dest=market", "forge-dest=binder",
  ]);
  for (const value of values) assert.ok(offered.has(value), `${value} is a choice a new Attack shows (first picks only, no "More effects" to open)`);
  assert.match(source("app/forge/forge-steps.tsx"), /options=\{\["market", "binder"\]\}[^\n]*tour="forge-dest"/);
});

test("every {fact} the copy uses is a fact the Forge provides", () => {
  const facts = new ForgeModel().facts();
  for (const path of placeholders(TOUR)) assert.notEqual(factAt(facts, path), undefined, `{${path}}`);
  const facts2 = new ForgeModel({ binder: fullBinder(1) }).facts();
  assert.equal(facts2.startLabel, "New card", "a returning player is told to tap New card");
  assert.equal(facts.startLabel, "Start my first card");
});

test("the intended line: ten steps from the Forge's home to a saved card in the Market of the next Quick Duel", () => {
  const model = new ForgeModel();
  const { runner, seen, views, store } = play(model);
  assert.deepEqual(seen, ["start", "type", "zone", "power", "price", "effect", "card", "name", "save", "done"]);
  assert.equal(runner.outcome, "completed");
  assert.equal(readTours(store)[TOUR.id].status, "completed");
  assert.deepEqual(views.map((view) => view.step.number), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.ok(views.every((view) => view.step.total === 10), "Step n of 10 throughout");
  assert.equal(views[0].step.text, TOUR.guides[0].say.start.replace("{startLabel}", "Start my first card"), "the first run's guide (Alice) speaks in her own words");
  const card = model.binder.designs.find((entry) => entry.uid === model.made);
  assert.deepEqual({ kind: card.design.kind, zone: card.design.zone, power: card.design.power, effects: card.design.effects.map((effect) => effect.id) }, { kind: "Attack", zone: "Low", power: 3, effects: ["wetfloor"] });
  assert.match(views[4].step.text, /It costs 4 Focus to buy/, "the price is the engine's, filled in live");
  assert.ok(activeFive(model.binder, model.slots).includes(model.made), "the card is in the Forge Five: in the Market of the player's matches");
  assert.ok(forgeReadiness(card.design, card.uid).ready, "and it is playable");
  assert.equal(views.at(-1).step.nextLabel, "Finish");
  assert.match(views.at(-1).step.text, new RegExp(`${card.design.name} is in the Market of your next Quick Duel`));
});

test("the next run has the next guide, with the same steps", () => {
  const store = memoryStore();
  play(new ForgeModel(), { store });
  startTour(TOUR, store);
  const second = play(new ForgeModel(), { store });
  assert.equal(second.runner.guide.name, "Bob");
  assert.equal(second.runner.outcome, "completed");
  startTour(TOUR, store);
  assert.equal(new TourRunner(TOUR, store).guide.name, "The Dummy");
});

test("off script: Just save it on the way to Finish brings in the step that picks the Market", () => {
  const model = new ForgeModel();
  const { runner, seen } = play(model, {
    detour: (id, forge, run) => {
      if (id !== "name" || forge.step !== "look" || forge.dest !== "market") return false;
      run.pause();
      forge.press("forge-next");
      forge.press("forge-dest", "binder");
      run.resume();
      return true;
    },
  });
  assert.deepEqual(seen.slice(-3), ["pick-market", "save", "done"]);
  assert.equal(runner.outcome, "completed");
  assert.ok(activeFive(model.binder, model.slots).includes(model.made));
});

test("off script: with every Forge Five slot full, the tour asks for a card to swap out, then saves into its slot", () => {
  const model = new ForgeModel({ binder: fullBinder(2), slots: 2 });
  const { runner, seen } = play(model);
  assert.deepEqual(seen.slice(-3), ["swap", "save", "done"]);
  assert.equal(runner.outcome, "completed");
  assert.ok(activeFive(model.binder, model.slots).includes(model.made));
  assert.equal(model.binder.designs.length, 3, "the card swapped out stays in My cards");
});

test("off script: a Kata (no zone, no power, no Wet Floor) still finishes, in the Market", () => {
  const model = new ForgeModel();
  const { runner, seen } = play(model, {
    detour: (id, forge, run) => {
      if (id !== "type" || forge.design.kind === "Kata") return false;
      run.pause();
      forge.press("forge-type", "Kata");
      run.resume();
      return true;
    },
  });
  assert.ok(!seen.includes("power"), "no power to raise: the step is passed over");
  assert.deepEqual(seen.slice(-2), ["save", "done"]);
  assert.equal(runner.outcome, "completed");
  assert.equal(model.binder.designs[0].design.kind, "Kata");
  assert.ok(activeFive(model.binder, model.slots).includes(model.made));
});

test("off script: when the Market cannot take the card (the matches deal the Second Printing), it saves to My cards and the ending says so", () => {
  const model = new ForgeModel();
  model.marketClosed = "Your matches deal the Second Printing, which leaves forged cards out for now.";
  const { runner, seen, views } = play(model);
  assert.ok(!seen.includes("pick-market"), "the tour never asks for a Market that cannot take the card");
  assert.deepEqual(seen.slice(-2), ["save-cards", "done-cards"]);
  assert.match(views.at(-2).step.text, /^Tap Save to My cards to keep your card/);
  assert.match(views.at(-1).step.text, /is saved in My cards/);
  assert.equal(runner.outcome, "completed");
  assert.ok(!activeFive(model.binder, model.slots).includes(model.made));
});

test("off script: starting from a recipe skips the steps it already answered and goes straight to saving it", () => {
  const model = new ForgeModel();
  const { runner, seen } = play(model, {
    detour: (id, forge, run) => {
      if (id !== "start" || forge.screen !== "home") return false;
      run.pause();
      forge.press("forge-recipe", RECIPES[0].id);
      run.resume();
      return true;
    },
  });
  assert.deepEqual(seen, ["start", "save", "done"]);
  assert.equal(runner.outcome, "completed");
});

test("off script: wandering back to the home mid-way waits with a chip, and Continue picks the tour up where it was", () => {
  const model = new ForgeModel();
  let wandered = false;
  const { runner } = play(model, {
    detour: (id, forge, run) => {
      if (id !== "effect" || wandered) return false;
      wandered = true;
      forge.screen = "home";
      const view = run.view(forge.facts(), false);
      assert.equal(view.step.id, "effect");
      assert.equal(view.step.waiting, "Go to step 3, Effect");
      forge.screen = "build"; // Continue: the draft opens on the step it stopped at
      return true;
    },
  });
  assert.ok(wandered);
  assert.equal(runner.outcome, "completed");
});

test("pause and resume at every step: the same ten steps and a card in the Market", () => {
  const model = new ForgeModel();
  const paused = new Set();
  const { runner, seen } = play(model, {
    detour: (id, forge, run) => {
      if (paused.has(id)) return false;
      paused.add(id);
      run.pause();
      assert.equal(run.view(forge.facts(), false).status, "paused");
      run.resume();
      return true;
    },
  });
  assert.deepEqual(seen, ["start", "type", "zone", "power", "price", "effect", "card", "name", "save", "done"]);
  assert.equal(runner.outcome, "completed");
});

test("Skip at any step ends the run for good and leaves the draft as it was", () => {
  for (const at of ["start", "zone", "effect", "name", "save"]) {
    const model = new ForgeModel();
    const store = memoryStore();
    let draft = null;
    const { runner } = play(model, { store, detour: (id, forge, run) => { if (id !== at) return false; draft = JSON.stringify(forge.design); run.skip(); return true; } });
    assert.equal(runner.outcome, "skipped", at);
    assert.equal(readTours(store)[TOUR.id].status, "skipped");
    assert.equal(JSON.stringify(model.design), draft, `skipping at ${at} keeps the draft`);
  }
});

test("a reload mid-tour resumes at the saved step, with the same guide", () => {
  const store = memoryStore();
  startTour(TOUR, store);
  startTour(TOUR, store);
  const model = new ForgeModel();
  const first = new TourRunner(TOUR, store);
  first.settle(model.facts(), false);
  model.press("forge-start");
  first.settle(model.facts(), false);
  first.next(model.facts(), false);
  assert.equal(tourEntry(TOUR.id, store).step, "zone");
  const reloaded = new TourRunner(TOUR, store);
  assert.equal(reloaded.guide.name, "Bob");
  assert.equal(reloaded.view(model.facts(), false).step.id, "zone");
});

test("Settings → Guided tours lists one first match and the Forge's how-to in either printing", () => {
  const starters = source("app/learn/tour/tour-starters.ts");
  for (const policy of [withSwitch(false), withSwitch(true)]) {
    const ids = toursUnder(policy).map((tour) => tour.id);
    assert.deepEqual([...ids].sort(), ["first-match", "forge-first-card"], "one row per tour id, whatever the printing");
    for (const id of ids) assert.match(starters, new RegExp(`"${id}":`), `${id} keeps its "Show me again" starter`);
  }
  assert.ok(toursUnder(withSwitch(true)).some((tour) => tour.extra.match?.edition === "second-printing"), "the switch deals the Second Printing Orientation tour");
  assert.equal(toursUnder(withSwitch(true)).find((tour) => tour.id === "forge-first-card"), TOUR, "the Forge's how-to has no printing of its own");
});


test("Quick Start links directly to Guided Tours and Forge's replay stays behind its mode access", () => {
  const guidedTours = { page: "settings", tab: "play", setting: "guided-tours" };
  assert.equal(serializeRoute(guidedTours), "#settings/play/guided-tours");
  assert.deepEqual(parseRoute("#settings/play/guided-tours"), guidedTours);
  assert.match(source("app/learn/reference-pages.tsx"), /setting: "guided-tours"[^\n]*Guided tours in Settings/);
  assert.match(source("app/shell/settings-page.tsx"), /label="Guided tours"[^\n]*addressed=\{routeSetting === "guided-tours"\}/);
  const settings = source("app/learn/tour/guided-tours.tsx");
  assert.match(settings, /Requires Clearance Level \$\{access.level\}/);
  assert.match(settings, /locked && modeId === "forge"[^\n]*serializeRoute\(\{ page: "forge" \}\)/);
  assert.match(settings, /!locked && start && <button[^\n]*onClick=\{start\}/);
});
