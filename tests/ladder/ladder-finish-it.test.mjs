// "Finish it" (x-factor proposal 7): an auto reel on the Ladder pauses at the first turn of yours with a knockout on
// the table (engine/bout/knockout.mjs), offers Finish it or Let it play (no countdown), Finish it takes that turn over
// on the mat, and a knockout landed by hand there is stamped "Closed it yourself". Flow only: nothing about pay changes.
import "../equivalence/base-roster-pin.mjs"; // first: pins the roster before any app module copies it
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "../helpers/tsx-hooks.mjs";
import { hostHook } from "../helpers/hook-host.mjs";
import { autoContinueSource } from "../helpers/mat-source.mjs";

const { setSaveBackend } = await import("../../app/platform/save-store.ts");
const memory = () => { const data = new Map(); return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key), key: (index) => [...data.keys()][index] ?? null, get length() { return data.size; } }; };
const local = memory();
setSaveBackend("local", () => local);

const { autoBattle, takeOverSave } = await import("../../app/ladder/ladder-bout.ts");
const { newRun } = await import("../../app/ladder/ladder-run.ts");
const { withEdition } = await import("../../app/play/editions.ts");
const { EngineSession } = await import("../../app/mat/engine-session.ts");
const { knockoutAvailable, knockoutLine } = await import("../../engine/bout/knockout.mjs");
const { useFinishPrompt, finishPromptsOn, finishItMeasure, noteChainStarted } = await import("../../app/ladder/ladder-finish-it.tsx");
const { armFinish, closedItYourself } = await import("../../app/ladder/finish-it-armed.ts");
const { receiptLines } = await import("../../app/result/receipt-lines.ts");
const { matchIdFor } = await import("../../app/career/career.ts");

const TABLE = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "second-printing");
const AT = "2026-12-01T08:00:00Z";
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
/** A module's code without its comments (its words may name what it avoids). */
const code = (path) => read(path).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

/** Ladder bouts with a finish chance, from a few seeds. */
const chances = [];
for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
  const run = newRun("DDB-CHR-CORE-001", seed, AT);
  const bout = autoBattle(run, { table: TABLE, style: "balanced", names: String, finishChance: true });
  if (bout.reel.finish) chances.push({ run, bout });
}

test("a Ladder auto reel notes the first turn of yours with a knockout on the table, and watching for it changes nothing", () => {
  assert.ok(chances.length >= 2, `found in ${chances.length} of 8 bouts`);
  for (const { run, bout } of chances) {
    const plain = autoBattle(run, { table: TABLE, style: "balanced", names: String });
    assert.deepEqual(plain.session.save().decisions, bout.session.save().decisions, "the bout plays exactly the same");
    assert.equal(plain.reel.finish, null, "off: nothing is searched");
    assert.equal(bout.reel.finish.matchId, matchIdFor(bout.session.setup));
  }
});

test("Finish it's cut lands on that turn of yours, with the knockout still on the table", () => {
  for (const { bout } of chances) {
    const saved = takeOverSave(bout, bout.reel.finish.eventIndex);
    const session = EngineSession.restore(saved);
    assert.ok(session, "the cut replays");
    assert.equal(session.game.activePlayer, 0, "your turn");
    assert.equal(session.game.round, bout.reel.finish.round, "the round the reel paused before");
    assert.ok(knockoutAvailable(session.game, 0, { limit: 2000 }), "and you can still finish it");
  }
});

/** The prompt hook for a reel; `calls` records what reached the host. */
function hostPrompt(reel, { inChain = false, resumeAt } = {}) {
  const calls = { finish: [], beats: [] };
  const host = hostHook(() => useFinishPrompt(reel, { finish: (at) => calls.finish.push(at), onBeat: (index) => calls.beats.push(index), inChain, resumeAt }));
  return { host, calls };
}

test("the reel pauses before the finishing turn on a brass prompt: Let it play plays the rest, Finish it takes the turn", () => {
  const { reel } = chances[0].bout;
  const { host, calls } = hostPrompt(reel);
  const at = host.current.beats.length - 1;
  const pause = host.current.beats[at];
  assert.equal(pause.kind, "break");
  assert.equal(pause.caption, "Knockout on the table.");
  assert.deepEqual(host.current.beats.slice(0, at), reel.beats.slice(0, at), "the reel up to the pause is the bout's own");
  assert.ok(host.current.between, "the prompt shows on the pause");
  host.current.onBeat(at);
  assert.deepEqual(calls.beats, [], "the pause is not the reel's last beat: the watch verdict waits");

  host.current.between.props.onLetItPlay();
  host.rerender();
  assert.equal(host.current.between, undefined, "Let it play: the prompt goes");
  assert.equal(host.current.beats.length, reel.beats.length + 1, "and the rest of the bout follows the pause");
  host.current.onBeat(reel.beats.length);
  assert.deepEqual(calls.beats, [reel.beats.length - 1], "the host hears its own beat numbers");

  const second = hostPrompt(reel, { inChain: true });
  noteChainStarted("run:1");
  const before = finishItMeasure();
  second.host.current.between.props.onFinish();
  second.host.current.between.props.onFinish();
  assert.deepEqual(second.calls.finish, [reel.finish.eventIndex, reel.finish.eventIndex], "Finish it is the reel's Take over at that beat");
  const after = finishItMeasure();
  assert.equal(after.taken, before.taken + 2);
  assert.equal(after.chainsFinished, before.chainsFinished + 1, "a chain with a Finish it counts once");
  assert.ok(after.offered >= 2 && after.chains >= 1);
});

test("the prompt has two equal choices; by hand nothing times the player out; the Standing Orders switch turns it off", () => {
  const { reel } = chances[0].bout;
  const source = read("app/ladder/ladder-finish-it.tsx");
  assert.match(source, /<button type="button" ref=\{first\} className="button finish-it__choice" onClick=\{onFinish\}>Finish it<\/button>/);
  assert.match(source, /<button type="button" className="button finish-it__choice" onClick=\{onLetItPlay\}>Let it play<\/button>/);
  // Only Auto-continue counts an unanswered offer down (lead, Dec 22; ladder-finish-it-countdown.test.mjs): by hand it waits.
  assert.match(code("app/ladder/ladder-finish-it.tsx"), /countdown=\{inChain && letPlayUnansweredOn\(\) \? LET_PLAY_SECONDS : null\}/, "by hand nothing times the player out");
  assert.match(read("app/ladder/ladder-orders-ui.tsx"), /<FinishPromptsOption \/>/, "the switch is in Standing Orders");
  local.setItem("paper-fu:paper-fu-ladder-finish-it-v1", JSON.stringify({ ...JSON.parse(local.getItem("paper-fu:paper-fu-ladder-finish-it-v1") ?? "{}"), prompts: false }));
  assert.equal(finishPromptsOn(), false);
  const off = hostPrompt(reel);
  assert.deepEqual(off.host.current.beats, reel.beats, "off: the reel plays straight through");
  assert.equal(off.host.current.between, undefined);
  local.setItem("paper-fu:paper-fu-ladder-finish-it-v1", JSON.stringify({ prompts: true }));
});

test("Closed it yourself: only a won match taken by Finish it, closed by your own last play; it changes no pay", () => {
  armFinish("quick-duel:1:a+b");
  {
    const yours = [{ seat: 0, auto: true }, { seat: 0, auto: false }, { seat: 1, auto: false }];
    assert.equal(closedItYourself("quick-duel:1:a+b", true, yours, 0), true, "your last play by hand, then the rival's answer");
    assert.equal(closedItYourself("quick-duel:1:a+b", false, yours, 0), false, "a loss is not closed");
    assert.equal(closedItYourself("quick-duel:1:a+b", true, [{ seat: 0, auto: false }, { seat: 0, auto: true }, { seat: 1, auto: false }], 0), false, "Auto's last play is not yours, whoever answered it");
    assert.equal(closedItYourself("quick-duel:2:a+b", true, yours, 0), false, "another match was not taken by Finish it");
    assert.deepEqual(receiptLines({ won: true, practice: false, payroll: null, closedItYourself: true }), [{ id: "finish-it", label: "Closed it yourself", text: "Auto set it up; you landed the knockout." }]);
    assert.doesNotMatch(code("app/ladder/ladder-finish-it.tsx") + code("app/ladder/finish-it-armed.ts"), /fileResult|payroll|careerStore|\brate\b/i, "flow only: no pay path");
  }
});

test("Closed it yourself on real sessions: landing the offered line by hand earns it; an Auto knockout never does", () => {
  let handedBackWins = 0;
  for (const { bout } of chances) {
    const matchId = bout.reel.finish.matchId;
    armFinish(matchId);
    const session = EngineSession.restore(takeOverSave(bout, bout.reel.finish.eventIndex));
    const line = knockoutLine(session.game, 0, { answer: (sim, pending) => session.policyOf(session.controllerOf(pending.playerId)).chooseChoice(sim, pending) });
    for (const step of line) {
      if (session.game.winner !== null) break;
      assert.ok(step.choice ? session.choose(step.choice.optionId) : session.act(step.action));
      session.runToEnd();
    }
    assert.equal(session.game.winner, 0);
    assert.equal(closedItYourself(matchId, true, session.marks, 0), true, "you landed it");
    const handedBack = EngineSession.restore(takeOverSave(bout, bout.reel.finish.eventIndex));
    assert.ok(handedBack.setController(0, { kind: "auto", style: "balanced" }), "Finish it, then hand the turn back to Auto");
    handedBack.runToEnd();
    if (handedBack.game.winner !== 0) continue;
    handedBackWins += 1;
    assert.equal(closedItYourself(matchId, true, handedBack.marks, 0), false, "Auto landed it, whoever answered last");
  }
  assert.ok(handedBackWins > 0, "Auto closed at least one handed-back match");
  assert.match(read("app/result/match-result.tsx"), /closedItYourself: closedItYourself\(matchIdFor\(session\.setup\), won, session\.marks, human\)/, "the result page asks about your seat");
});

test("a reel reopened after a reload past its pause plays on (Let it play was chosen); before it, the offer is still there (Codex on #478)", () => {
  const { reel } = chances[0].bout;
  const pause = hostPrompt(reel).host.current.beats.length - 1;
  const past = hostPrompt(reel, { inChain: true, resumeAt: pause + 2 });
  assert.equal(past.host.current.between, undefined, "kept past the pause: no old offer");
  assert.equal(past.host.current.beats.length, reel.beats.length + 1, "the whole bout follows the pause");
  assert.equal(past.host.current.initialBeat, pause + 3, "the kept beat, counted with the pause before it");
  assert.equal(past.host.current.beats[past.host.current.initialBeat], reel.beats[pause + 2], "the very beat that was on screen");
  past.host.current.onBeat(pause + 3);
  assert.deepEqual(past.calls.beats, [pause + 2], "and the host still hears the reel's own beat numbers");

  const before = hostPrompt(reel, { inChain: true, resumeAt: pause - 1 });
  assert.ok(before.host.current.between, "kept before the pause: the offer comes again");
  assert.equal(before.host.current.initialBeat, pause - 1);
});

test("the hosts wire it: both Ladder reels pause, the chain searches only in Watch, and the prompt is tokens and 44px", () => {
  const slot = read("app/ladder/ladder-reel-slot.tsx");
  assert.match(slot, /useFinishPrompt\(reel, \{ finish: chain\.takeOver, onBeat: chain\.reelBeat, inChain: true, resumeAt: chain\.reelStart \}\)/);
  assert.match(slot, /initialBeat=\{prompt\.initialBeat\}/, "the chain reel reopens at its kept beat, counted in the beats shown");
  assert.match(slot, /useFinishPrompt\(reel, \{ finish: onTakeOver, onBeat, inChain: false \}\)/);
  const chain = autoContinueSource();
  assert.match(chain, /finishChance: finishChanceDue\(battleRun, view === "watch"\)/, "Brief has no reel to pause");
  assert.match(chain, /noteChainStarted\(`\$\{current\.id\}:\$\{current\.stop\}`\);/);
  const css = read("app/ladder/ladder-finish-it.css");
  assert.match(css, /\.finish-it__choice \{ min-height: 44px;/);
  assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ""), /#[0-9a-f]{3,6}\b|rgb\(|green/i);
});
