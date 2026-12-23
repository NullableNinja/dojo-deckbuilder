// The Story Mode v2 screens' view model (app/story/story-view.ts): what the phone screens read from the chapter run. It must
// only name and classify what the engine decided: where a die lands is the engine's own answer, the roll stays inside
// its time budget, options show their costs first, and no app/saga-* file reads the rules (framework §7, SM2-256).
import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { demoEnv, CLASSIC } from "../helpers/story-fixtures.mjs";
import { createChapterRun, step } from "../../engine/story/chapter-run.mjs";
import { autoAction, simBout } from "../../engine/story/sim.mjs";
import { ROLL_MS, arcChapters, decisionOf, goldStarsOf, logNotes, optionView, receiptView, stageScene, travelOf, travelTimes } from "../../app/story/story-view.ts";
import { actingCast } from "../../app/story/story-acting.ts";
import acting from "../../content/story/stage-acting.json" with { type: "json" };

const names = { fighter: (id) => `F:${id}`, card: (id) => `C:${id}` };

test("an acting cue appears at its beat and an action can pose a silent cast member", () => {
  const cast = [
    { id: "DDB-CHR-CORE-001", side: "right" },
    { id: "DDB-CHR-CORE-014", side: "left" },
  ];
  const images = (scene, beat) => actingCast(cast, scene, beat).map(({ art }) => art);
  assert.deepEqual(images("parry-1.open", "v03-field-agent"), ["parry-listens", "gramma-listens"]);
  assert.deepEqual(images("parry-1.open", "b3"), ["parry-reads-invoices", "gramma-listens"]);
  assert.deepEqual(images("parry-1.open", "b3~2"), images("parry-1.open", "b3"));
  assert.deepEqual(images("parry-1.won", "b5"), ["parry-listens", "gramma-stops-knitting"]);
  assert.deepEqual(images("parry-1.won", "v05-parry-close"), ["parry-holds-lid", "gramma-listens"]);
  assert.deepEqual(images("parry-1.won", "v05-parry-room"), ["parry-listens", "gramma-listens"]);
  assert.equal("art" in cast[0], false);
});

test("each authored acting cue points to an actual scene, cast slot, beat, and image", () => {
  const chapters = new URL("../../content/story/packages/act-one-invoices/chapters/", import.meta.url);
  const scenes = new Map();
  for (const chapter of readdirSync(chapters)) {
    const script = JSON.parse(readFileSync(new URL(`${chapter}/script.json`, chapters), "utf8"));
    for (const [id, scene] of Object.entries(script.scenes)) scenes.set(id, scene);
  }
  const image = (art) => new URL(`../../app/assets/story/acting/${art}.webp`, import.meta.url);
  for (const art of Object.values(acting.resting)) assert.ok(existsSync(image(art)), `Missing ${art}`);
  for (const [sceneId, cues] of Object.entries(acting.scenes)) {
    const scene = scenes.get(sceneId);
    assert.ok(scene, `Missing ${sceneId}`);
    for (const [beatId, placements] of Object.entries(cues)) {
      assert.ok(scene.beats.some(({ id }) => id === beatId), `Missing ${sceneId}/${beatId}`);
      const occupied = new Set();
      const staged = actingCast(scene.cast, sceneId, beatId);
      for (const { actor, art, side } of placements) {
        const slot = scene.cast.find((member) => side ? member.side === side : member.id === actor);
        assert.ok(slot && !occupied.has(slot.side), `Invalid stage placement ${sceneId}/${beatId}/${actor}`);
        occupied.add(slot.side);
        assert.ok(existsSync(image(art)), `Missing ${art}`);
        assert.ok(staged.some((member) => member.id === actor && member.art === art && member.side === slot.side));
      }
    }
  }
});

function playChapter(seed, visit = () => {}) {
  const env = demoEnv();
  let state = createChapterRun(env, { arcId: "arc-parry", chapterId: "parry-1", seed });
  for (let guard = 0; guard < 600 && state.status === "active"; guard += 1) {
    const decision = decisionOf(env, state);
    visit(env, state, decision);
    const action = decision.kind === "bout" ? simBout(env, state) : autoAction(env, state);
    state = step(env, state, action).state;
  }
  return { env, state };
}

test("every decision of a whole chapter is classified, and the chapter ends", () => {
  const kinds = new Set();
  const { state } = playChapter(7, (env, run, decision) => kinds.add(decision.kind));
  assert.notEqual(state.status, "active");
  for (const kind of ["roll", "keep", "choice", "levelUp", "scene", "bout"]) assert.ok(kinds.has(kind), `saw a ${kind}`);
});

test("a level-up counts the level-ups queued behind it", () => {
  playChapter(7, (env, state, decision) => {
    if (decision.kind !== "levelUp") return;
    const queued = state.queue.filter((pending) => pending.source === "levelUp").length;
    assert.equal(decision.more, queued - 1);
  });
});

test("both landing spaces shown before a keep are where the engine then moves the peg", () => {
  let checked = 0;
  playChapter(11, (env, state, decision) => {
    if (decision.kind !== "keep") return;
    for (const keep of decision.keeps) {
      const { state: after, log } = step(env, state, keep.action);
      const travel = travelOf(log);
      assert.deepEqual(keep.landing, travel);
      if (travel.stop === "land") assert.equal(after.peg, keep.landing.at);
      checked += 1;
    }
  });
  assert.ok(checked > 10, `keeps checked: ${checked}`);
});

test("a 6 is rolled, travelled and revealed in under 1.2 s, and at once under reduced motion", () => {
  const six = travelTimes(6, false);
  assert.ok(ROLL_MS.tumble + six.reveal <= 1200, `roll to reveal ${ROLL_MS.tumble + six.reveal} ms`);
  assert.ok(ROLL_MS.tumble + travelTimes(12, false).reveal <= 1200, "a long move hops faster");
  assert.deepEqual(travelTimes(6, true), { hops: [0, 0, 0, 0, 0, 0], reveal: 0 });
  assert.equal(six.hops.length, 6);
  assert.ok(six.hops.every((time, index) => index === 0 || time > six.hops[index - 1]), "one hop per space, in order");
});

test("Parry's first choice keeps its saved indices and shows the matching victory beat", () => {
  const env = demoEnv();
  // The choice is at the falling class (the mid stop): play on until it is the decision waiting.
  const scene = "parry-1.mid";
  let run = createChapterRun(env, { arcId: "arc-parry", chapterId: "parry-1", seed: 5 });
  for (let guard = 0; guard < 400 && run.queue[0]?.scene !== scene; guard += 1) {
    run = step(env, run, run.queue[0]?.kind === "bout" ? { type: "boutResult", won: true, hpAfter: run.hp, how: "sim" } : autoAction(env, run)).state;
  }
  const beat = "c1";
  assert.equal(run.queue[0].scene, scene);
  const pick = (option) => step(env, run, { type: "sceneDone", picks: [{ scene, beat, option }] });
  const room = pick(0);
  const close = pick(1);
  assert.deepEqual(room.log[0], { kind: "storyChoice", scene, beat, option: 0 });
  assert.deepEqual(close.log[0], { kind: "storyChoice", scene, beat, option: 1 });
  assert.equal(room.state.xp, close.state.xp + 3);
  assert.equal(close.state.boutNext.you.focus, 1);

  const won = "parry-1.won";
  const callback = (state) => stageScene(env, state, won).beatsOf(won)
    .filter(({ beat }) => beat.when).map(({ beat }) => beat.id);
  assert.deepEqual(callback(room.state), ["v05-parry-room"]);
  assert.deepEqual(callback(close.state), ["v05-parry-close"]);
  assert.deepEqual(callback(run), ["v05-parry-undecided"]);
  assert.deepEqual(callback({ ...run, flags: [...room.state.flags, ...close.state.flags] }), ["v05-parry-undecided"]);
});

test("an option shows what it costs first, then what it gives", () => {
  const view = optionView({ label: "Laminate", effects: [{ kind: "xp", amount: 4 }, { kind: "receipts", amount: -3 }, { kind: "hp", amount: -2 }, { kind: "card.copy" }, { kind: "flag.set", flag: "run.x" }] }, names);
  assert.deepEqual(view.costs, ["−3 Receipts", "−2 HP"]);
  assert.deepEqual(view.gains, ["+4 XP", "Copy a card"]);
  assert.equal(optionView({ label: "Walk away", walkAway: true }).nothing, true);
  assert.equal(optionView({ label: "DDB-X", card: "DDB-X", effects: [{ kind: "card.add", cardId: "DDB-X" }] }, names).label, "C:DDB-X");
});

test("an option says where a move goes, what the next bout changes and what the board gains", () => {
  const gains = (effects) => optionView({ label: "x", effects }, names).gains;
  assert.deepEqual(gains([{ kind: "move", steps: 2 }, { kind: "move", steps: -1 }, { kind: "move", range: [1, 3] }, { kind: "move", to: { nearest: "witness" } }]),
    ["Move 2 ahead", "Move 1 back", "Move 1–3 spaces", "Move to the nearest Witness"]);
  assert.deepEqual(gains([{ kind: "bout.next", seat: "opponent", hp: -2 }, { kind: "bout.next", seat: "you", focus: 1 }, { kind: "bout.next", seat: "you", hand: ["X"] }]),
    ["Next opponent: −2 HP", "Next bout: +1 Focus", "Changes your next bout"]);
  assert.deepEqual(gains([{ kind: "board.plant", tileKind: "rest", ahead: [2, 6] }, { kind: "board.state", nearest: "shop", state: "closed" }, { kind: "board.reveal", ahead: 6 }]),
    ["Puts a Rest stop ahead", "Closes the nearest Bake Sale", "Reveals 6 spaces ahead"]);
  assert.deepEqual(gains([{ kind: "modifier", stat: "healOnWin", amount: 0.25 }, { kind: "modifier", stat: "opponentHp", amount: -1 }, { kind: "modifier", stat: "opponentHp", amount: 1 }]), ["+25% of damage healed after a win", "+1 opponent HP in bouts", "−1 opponent HP in bouts"]);
});

test("the receipt files the goal against its count and prints a short case number", () => {
  const { env, state } = playChapter(7);
  const receipt = receiptView(env, state, names);
  const objective = env.pkg.chapters.get("parry-1").objective;
  assert.equal(receipt.goal.count, objective.count);
  assert.equal(receipt.goal.label, objective.label);
  assert.equal(receipt.caseLabel, `No. ${state.seed}`);
});

test("the receipt says how each bout was played: by hand, watched or quick-filed", () => {
  const { env, state } = playChapter(7);
  const bouts = [{ how: "hand" }, { how: "watched" }, { how: "quick" }, { how: "quick" }].map((way, index) => ({ ...state.bouts[0], ...way, attempt: index }));
  assert.equal(receiptView(env, { ...state, bouts }, names).boutsLine, "4 bouts (1 by hand, 1 watched, 2 quick-filed)");
});

test("the receipt says Gold Stars on a win, and the chapter list reads the data", () => {
  const { env, state } = playChapter(7);
  const receipt = receiptView(env, state, names);
  const stars = goldStarsOf(env.pkg.chapters.get("parry-1"));
  assert.ok(stars > 0);
  assert.equal(receipt.goldStars, state.status === "won" ? stars : 0);
  assert.equal(receipt.number, 1);
  const chapters = arcChapters(env, CLASSIC.arcId, { won: [CLASSIC.chapters[0]], current: CLASSIC.chapters[1] });
  assert.equal(chapters[0].won, true);
  assert.equal(chapters[1].current, true);
  assert.ok(chapters.every((chapter) => chapter.number >= 1 && typeof chapter.playable === "boolean"));
});

test("the ticker names what the engine logged", () => {
  assert.deepEqual(logNotes([{ kind: "xp", amount: 3 }, { kind: "levelUp", level: 2 }, { kind: "lap", lapsDone: 1 }, { kind: "hop", to: "t01" }]), ["+3 XP", "Tier 2!", "Lap 2 begins"]);
  assert.deepEqual(logNotes([{ kind: "reveal", tiles: [{ id: "t01", kind: "rest" }, { id: "t02", kind: "witness" }] }]), ["Default route ahead: Rest stop, Witness"]);
});

test("no app/saga-* file reads the rules or branches on a story id", () => {
  const files = readdirSync(new URL("../../app/story/", import.meta.url)).filter((name) => /^story-.*\.tsx?$/.test(name));
  assert.ok(files.length >= 8);
  for (const name of files) {
    const text = readFileSync(new URL(`../../app/story/${name}`, import.meta.url), "utf8");
    assert.doesNotMatch(text, /DEFAULT_RULES|pkg\.rules|\.rules\.|mergeRules/, `${name} reads the rules`);
    assert.doesNotMatch(text, /["'](?:arc-parry|arc-bento|parry-\d|bento-\d|DDB-CHR-[A-Z]+-\d+)["']/, `${name} names a story or fighter id`);
  }
});
