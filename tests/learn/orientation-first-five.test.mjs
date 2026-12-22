// Orientation Day's first five minutes (docs/decisions/first-five-minutes.md, the lead's calls of Dec 22): every line the
// tour shows is short (detail lives behind More), the face-off before the first match rings its own bell soon, and the
// initiative tag the welcome points at is lit, so it reads at full contrast in both themes instead of under the scrim.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ALL_TOURS } from "../../app/learn/tour/tours.ts";
import { TourRunner } from "../../app/learn/tour/tour-runner.ts";
import { parseTour } from "../../app/learn/tour/tour-script.ts";
import { startTour } from "../../app/learn/tour/tour-progress.ts";
import { THEMES, contrast, resolve, tokenOf } from "../helpers/theme-contrast.mjs";
import { tableMatSource } from "../helpers/mat-source.mjs";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { orientationSetup } from "../../app/learn/orientation.ts";
import { matchOf } from "../../app/learn/tour/first-match.ts";
import { matTourFacts } from "../../app/learn/tour/mat-tour-facts.ts";
import { withEdition } from "../../app/play/editions.ts";

EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => false;

const source = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const ORIENTATION_TOURS = ALL_TOURS.filter((tour) => tour.id === "first-match");
const WORD_CAP = 20;

/** Every line an Orientation tour can show on its own (More's detail is opened on purpose, so it is not capped). */
function visibleLines(tour) {
  const lines = [["summary", tour.summary], ["outro", tour.outro]];
  for (const guide of tour.guides) {
    for (const [id, text] of Object.entries(guide.say ?? {})) lines.push([`${guide.name} on ${id}`, text]);
    if (guide.outro) lines.push([`${guide.name}'s outro`, guide.outro]);
  }
  for (const step of tour.steps) {
    for (const key of ["text", "brief", "waitText"]) if (step[key]) lines.push([`${step.id}.${key}`, step[key]]);
    for (const cue of step.cues ?? []) lines.push([`${step.id} cue "${cue.title}".text`, cue.text], [`${step.id} cue "${cue.title}".brief`, cue.brief]);
  }
  return lines;
}

test("every line Orientation Day shows is at most 20 words, in both printings' tour files (lead decision, Dec 22)", () => {
  assert.equal(ORIENTATION_TOURS.length, 2);
  for (const tour of ORIENTATION_TOURS) {
    for (const [where, text] of visibleLines(tour)) {
      const words = text.trim().split(/\s+/).length;
      assert.ok(words <= WORD_CAP, `${tour.extra.match.edition} ${where}: ${words} words: "${text}"`);
    }
  }
});

test("the detail a trimmed line gave up is behind More: Belts keeps Ascend and Combos, damage keeps Crumpled, defend keeps DEF", () => {
  const tour = ORIENTATION_TOURS.find((entry) => entry.extra.match.edition === "second-printing");
  const step = (id) => tour.steps.find((entry) => entry.id === id);
  assert.match(step("belt").more, /Ascend[\s\S]*Combo[\s\S]*Momentum/);
  assert.match(step("damage").more, /Crumpled/);
  assert.match(step("defend").more, /adds its Guard to your DEF/);
  assert.match(step("throw-card").more, /printed Power/);
});

test("a step's More detail reaches the view, its lead-in's first, and steps aside once a cue speaks", () => {
  const tour = parseTour({ id: "more", version: 1, surface: "mat", title: "M", summary: "s", outro: "o", guide: { name: "G" }, steps: [
    { id: "lesson", title: "L", text: "Short.", more: "The long part.", advance: "next" },
    { id: "act", title: "A", text: "Do it.", more: "Why it matters.", cues: [{ when: { fact: "half", is: true }, title: "Half", text: "Nearly.", brief: "Nearly." }], target: { tour: "go" }, advance: { when: { fact: "done", is: true } } },
  ] });
  const store = { data: new Map(), getItem(key) { return this.data.get(key) ?? null; }, setItem(key, value) { this.data.set(key, value); } };
  startTour(tour, store);
  const runner = new TourRunner(tour, store, { fold: true });
  runner.settle({ done: false, half: false }, false);
  assert.equal(runner.view({ done: false, half: false }, false).step.more, "The long part. Why it matters.");
  assert.equal(runner.view({ done: false, half: true }, false).step.more, null);
});

test("Orientation Day's face-off: both bubbles pop at 0.2 s and the bell rings 1.6 s after they are shown; other matches keep the ceremony", async () => {
  const { BRIEF_BUBBLE_AT_MS, BRIEF_BUBBLE_POP_MS, BRIEF_HOLD_MS, BRIEF_BELL_MS } = await import("../../app/mat/face-off-bell.ts");
  assert.deepEqual([BRIEF_BUBBLE_AT_MS, BRIEF_BUBBLE_POP_MS, BRIEF_HOLD_MS, BRIEF_BELL_MS], [200, 100, 1600, 1900]);
  const faceOff = source("app/mat/face-off.tsx");
  assert.match(faceOff, /const HOLD_MS = 5200;/, "the full face-off is unchanged");
  assert.match(faceOff, /const timer = heldTimer\(BRIEF_BELL_MS, \(\) => done\.current\(\)\);/, "one beat, with or without reduced motion");
  assert.match(faceOff, /return brief \? Math\.max\(1, turnCount\) : shown;/, "each side's line shows at once");
  assert.match(source("app/mat/face-off.css"), /@media \(prefers-reduced-motion: no-preference\) \{ \.face-off\.is-brief:not\(\.is-still\) \.face-off-bubble \{ animation: face-off-pop \.1s \.2s both; \} \}/, "the pop is motion only");
  assert.match(tableMatSource(), /<FaceOff [^\n]* brief=\{orienting\} /, "only Orientation Day's match is brief");
});

test("the initiative tag is lit to read at step 1, so it is never read through the scrim, and its words pass 4.5:1 in both themes", () => {
  for (const tour of ORIENTATION_TOURS) {
    const welcome = tour.steps.find((step) => step.id === "welcome");
    assert.ok(welcome.targets.some((target) => target.tour === "goes-first" && target.look), `${tour.extra.match.edition}: the welcome rings the tag`);
  }
  assert.match(tableMatSource(), /className=\{`goes-first goes-first--\$\{variant\}[^\n]*data-tour="goes-first"/);
  // The tag lets taps through (pointer-events: none); the spotlight tests reach through its nearest holder that takes taps.
  assert.match(source("app/learn/tour/spotlight-measure.ts"), /while \(owner\.parentElement && window\.getComputedStyle\(owner\)\.pointerEvents === "none"\) owner = owner\.parentElement;/);
  const paper = tokenOf("app/play/goes-first.css", ".goes-first", "background");
  for (const [theme, tokens] of Object.entries(THEMES)) {
    for (const selector of [".goes-first > span", ".goes-first"]) {
      const ink = tokenOf("app/play/goes-first.css", selector, "color");
      const ratio = contrast(resolve(tokens, `var(${ink})`), resolve(tokens, `var(${paper})`));
      assert.ok(ratio >= 4.5, `${theme}: ${selector} ${ink} on ${paper} is ${ratio.toFixed(2)}:1`);
    }
  }
});

/** Orientation Day's match on the second printing, played to Wild Swing's bonus sheet the way the tour asks. */
function toWildSwingBonus(tour) {
  const match = matchOf(tour);
  const session = new EngineSession({ mode: "quick-duel", seed: match.seed, fighters: [match.fighterId, match.opponent.catalogId], humanSeats: [0], rulesVersion: "test", table: withEdition(match.table, match.edition), difficulty: match.difficulty, event: { kind: "orientation" }, ...orientationSetup(match) });
  const throwCard = (target) => {
    const card = session.game.players[0].hand.find((entry) => entry.catalogId === target.card);
    session.act(session.legalFor(0).find((action) => action.cardId === card.instanceId && action.type === "play-attack"));
  };
  const step = (id) => tour.steps.find((entry) => entry.id === id);
  session.act(session.legalFor(0).find((action) => action.type === "pass"));
  throwCard(step("choose-card").targets[0]);
  for (let guard = 0; guard < 50 && !session.humanToAct(); guard += 1) session.stepBots();
  throwCard(step("wild-swing").targets.find((target) => target.tour === "hand-card"));
  return session;
}

test("Orientation's two sheets get a strip line naming what to tap, and only the scripted option is lit (lead decision, Dec 22)", () => {
  const tour = ORIENTATION_TOURS.find((entry) => entry.extra.match.edition === "second-printing");
  const session = toWildSwingBonus(tour);
  const pending = session.game.pendingChoice;
  assert.equal(pending?.kind, "sp-precommit", "Wild Swing asks for its bonus");
  const store = { data: new Map(), getItem(key) { return this.data.get(key) ?? null; }, setItem(key, value) { this.data.set(key, value); } };
  startTour(tour, store);
  const runner = new TourRunner(tour, store, { fold: true });
  runner.index = tour.steps.findIndex((entry) => entry.id === "wild-swing");
  const facts = matTourFacts(session.game, 0, { standingCardId: null, deskOpen: false });
  runner.settle(facts, false);
  const { step } = runner.view(facts, false);
  assert.match(step.brief, /^Pick Gain 1 Focus: it keeps the Dummy standing for your Reversal\.$/);
  const live = step.targets.filter((target) => !target.look);
  assert.deepEqual(live.map((target) => target.tour), ["choice-option"], "one option is lit, not the whole sheet");
  assert.match(pending.options.find((option) => option.id === live[0].value).label, /Focus/, "the lit option is the one the line names");
  for (const entry of ORIENTATION_TOURS) {
    const buy = entry.steps.find((candidate) => candidate.id === "buy");
    assert.match(buy.brief, /^Buy the highlighted card, /, `${entry.extra.match.edition}: the Market line`);
    assert.deepEqual(buy.targets.map((target) => target.tour), ["market-card"], "the scripted card's Buy is the one lit");
  }
});

test("outside Orientation the sheets are unchanged: their options only carry hooks, and nothing reads the tour", () => {
  const dialog = source("app/mat/mat-choice-dialog.tsx");
  assert.equal(dialog.match(/ data-tour="choice-option" data-tour-value=\{option\.id\}/g)?.length, 2, "the glyph and card options carry the hook");
  for (const file of ["app/mat/mat-choice-dialog.tsx", "app/mat/phone-desk.tsx"]) assert.doesNotMatch(source(file), /useTour|orienting|tourStep|data-tour-lit/, `${file} draws the same with or without a tour`);
  assert.match(tableMatSource(), /const orienting = session\.setup\.event\?\.kind === "orientation"/, "only Orientation Day runs the tour that lights them");
});

test("on Wild Swing's bonus sheet the unscripted option says Orientation picks +1 Focus, is aria-disabled, and its number key does nothing", async () => {
  const { markUnavailable, shortcutOffLimits } = await import("../../app/learn/tour/page-inert.ts");
  const tour = ORIENTATION_TOURS.find((entry) => entry.extra.match.edition === "second-printing");
  const lit = tour.steps.find((step) => step.id === "wild-swing").targets.find((target) => target.tour === "choice-option");
  assert.equal(lit.othersNote, "Orientation picks +1 Focus");
  assert.equal(lit.value, "0");
  const node = (attributes = {}, children = []) => { const self = { attributes: { ...attributes }, children, getAttribute: (name) => self.attributes[name] ?? null, setAttribute: (name, value) => { self.attributes[name] = String(value); }, removeAttribute: (name) => { delete self.attributes[name]; }, contains: (other) => other === self || children.includes(other) }; return self; };
  const focus = node({ "aria-keyshortcuts": "1" }), power = node({ "aria-keyshortcuts": "2" });
  const page = { querySelectorAll: (selector) => [focus, power].filter((entry) => selector.includes(`"${entry.attributes["aria-keyshortcuts"]}"`)) };
  assert.equal(shortcutOffLimits("2", [focus], page), true, "2 would pick the unscripted option: swallowed");
  assert.equal(shortcutOffLimits("1", [focus], page), false, "1 picks the lit option");
  assert.equal(shortcutOffLimits("Escape", [focus], page), false, "only number shortcuts");
  assert.equal(shortcutOffLimits("3", [focus], page), false, "a key with no control is left alone");
  const undo = markUnavailable([power]);
  assert.equal(power.getAttribute("aria-disabled"), "true");
  undo();
  assert.equal(power.getAttribute("aria-disabled"), null, "restored when the step ends");
  const css = source("app/learn/tour/spotlight.css");
  assert.match(css, /\.tour-tag \{[^}]*color: var\(--pf-ink\); background: var\(--pf-surface-raised\);/, "drawn above the scrim in ink on paper");
  for (const [theme, tokens] of Object.entries(THEMES)) assert.ok(contrast(resolve(tokens, "var(--pf-ink)"), resolve(tokens, "var(--pf-surface-raised)")) >= 4.5, theme);
  assert.match(source("app/learn/tour/spotlight-overlay.tsx"), /window\.addEventListener\("keydown", onKey, true\);/, "the overlay hears number keys before the sheet does");
});
