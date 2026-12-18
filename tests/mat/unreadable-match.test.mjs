// A saved match this build can't read (lead review of #278): the mat says so, "This match can't be read", with Back,
// and Remove when it is the mat's own save. It never shows a blank mat, and never deletes the save without the player
// asking (app/mat/use-match-session.ts openingSession, app/play/retired-match-notice.tsx MatchNotice).
import "../helpers/tsx-hooks.mjs";
import assert from "node:assert/strict";
import test from "node:test";

function area() {
  const data = new Map();
  return { data, get length() { return data.size; }, key: (index) => [...data.keys()][index] ?? null, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) };
}
const memory = area();
globalThis.window = { localStorage: memory, sessionStorage: area(), location: { hash: "" }, addEventListener() {}, removeEventListener() {}, dispatchEvent() {} };
const { setSaveBackend } = await import("../../app/platform/save-store.ts");
setSaveBackend("local", () => memory);
setSaveBackend("visit", () => area());
const { EngineSession } = await import("../../app/mat/engine-session.ts");
const { openingSession } = await import("../../app/mat/use-match-session.ts");
const { MatchNotice } = await import("../../app/play/retired-match-notice.tsx");
const { UNREADABLE_MATCH_MESSAGE } = await import("../../app/play/retired-match.ts");
const { clashData } = await import("../../app/mat/clash-engine.ts");

EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => false;
const OPTIONS = { rulesVersion: "test", table: {}, difficulty: "certified" };
const [first, second] = clashData().cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId);
const fresh = new EngineSession({ mode: "quick-duel", seed: 9, fighters: [first, second], humanSeats: [0], rulesVersion: "test", difficulty: "certified" });
for (let beat = 0; beat < 40 && !fresh.over; beat += 1) {
  if (!fresh.personToAct()) fresh.stepBots({ maxSteps: 1 });
  else if (fresh.game.pendingChoice) fresh.choose(fresh.game.defaultChoice().optionId);
  else fresh.act(fresh.game.defaultAction(fresh.legalFor(0)));
}
const readable = JSON.parse(JSON.stringify(fresh.save()));
/** The same save with a move that no longer replays: this build can't read it. */
const unreadable = { ...readable, decisions: [...readable.decisions, { seat: 0, action: { type: "no-such-move" } }] };
const launch = { mode: "quick-duel", fighterId: first, opponentId: second, seed: 9, table: {}, difficulty: "certified", event: { kind: "case", id: "c-1" } };

test("a launch whose save can't be read opens the notice, with nothing kept to remove", () => {
  assert.ok(openingSession({ ...launch, restore: readable }, OPTIONS, null).session, "a readable save still opens");
  assert.deepEqual(openingSession({ ...launch, restore: unreadable }, OPTIONS, null), { session: null, notice: { kind: "unreadable", kept: false } });
});

test("the mat's own save that can't be read opens the notice and is kept until the player removes it", () => {
  const stored = JSON.stringify(unreadable);
  assert.deepEqual(openingSession("resume", OPTIONS, stored), { session: null, notice: { kind: "unreadable", kept: true } });
  assert.ok(openingSession("resume", OPTIONS, JSON.stringify(readable)).session, "a readable save still resumes");
});

test("the notice says the match can't be read and offers the page's actions in order", () => {
  const actions = [{ label: "Back", onClick() {} }, { label: "Remove", onClick() {}, ariaLabel: "Remove this saved match" }];
  const slip = MatchNotice({ kind: "unreadable", actions });
  assert.equal(slip.props.role, "status");
  const [message, buttons] = slip.props.children;
  assert.equal(message.props.children, UNREADABLE_MATCH_MESSAGE);
  assert.deepEqual(buttons.map((button) => [button.props.children, button.props["aria-label"], button.props.className]), [["Back", undefined, "button ghost retired-match-action"], ["Remove", "Remove this saved match", "button ghost retired-match-action"]]);
});
