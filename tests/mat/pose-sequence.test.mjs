// Pose sequences: a 32-pose sheet plays wind-up, strike and recovery; a smaller sheet holds the one pose.
import test from "node:test";
import assert from "node:assert/strict";
import { poseSequence } from "../../app/mat/pose-sequence.ts";

const all = () => true, none = () => false;
const poses = (frames) => frames.map((frame) => frame.pose);

test("a full sheet plays the lead-in and follow-through frames", () => {
  assert.deepEqual(poses(poseSequence("strike-high", { vfx: "attack", zone: "High" }, all)), ["attack-windup", "strike-high", "attack-recovery"]);
  assert.deepEqual(poses(poseSequence("strike-low", { vfx: "attack", zone: "Low", damage: 9 }, all)), ["attack-windup", "critical-strike", "attack-recovery"]);
  assert.deepEqual(poses(poseSequence("guard-mid", { vfx: "block" }, all)), ["guard-mid", "block-impact"]);
  assert.deepEqual(poses(poseSequence("heavy-hit", { vfx: "hit", damage: 8 }, all)), ["heavy-hit", "get-up"]);
  assert.deepEqual(poses(poseSequence("ko-flat", { vfx: "ko" }, all)), ["knockdown", "ko-flat"]);
});

test("a sheet without the extra frames holds the main pose for the usual time", () => {
  for (const main of ["strike-mid", "guard-high", "heavy-hit", "ko-flat", "hit-reel", "recovering"]) {
    const frames = poseSequence(main, {}, none, 1200);
    assert.equal(frames.length, 1, main);
    assert.equal(frames[0].pose, main);
  }
  assert.equal(poseSequence("hit-reel", {}, none, 1200)[0].ms, 1200);
});

test("sequences stay short", () => {
  for (const main of ["strike-high", "reversal", "guard-low", "heavy-hit", "ko-flat", "belt-up-bow", "combo-flourish"]) {
    const total = poseSequence(main, { damage: 9 }, all, 1200).reduce((sum, frame) => sum + frame.ms, 0);
    assert.ok(total <= 2000, `${main} lasts ${total}ms`);
  }
});

test("a mat moment lasts as long as its longest fighter sequence, and at least long enough to read", async () => {
  const { beatLength } = await import("../../app/mat/pose-sequence.ts");
  assert.equal(beatLength({ kinds: [] }), 0);
  assert.equal(beatLength({ kinds: [], cue: true }), 1100);
  assert.equal(beatLength({ kinds: ["attack", "hit"] }), 1200);
  assert.equal(beatLength({ kinds: ["attack", "hit"], damage: 8 }), 1240);
  assert.ok(beatLength({ kinds: ["attack", "ko"] }) > beatLength({ kinds: ["attack", "hit"] }));
  assert.ok(beatLength({ kinds: ["promotion"] }) >= 1900);
  // Reduced motion: one still frame held to read, a little longer for a promotion.
  assert.equal(beatLength({ kinds: ["attack", "block"] }, true), 700);
  assert.ok(beatLength({ kinds: ["promotion"] }, true) > 700);
});

test("a wind-up is held long enough to read, not just to flip through", () => {
  const frames = poseSequence("strike-mid", { vfx: "attack", zone: "Mid" }, all, 1200);
  assert.ok(frames[0].ms >= 300, `wind-up holds ${frames[0].ms}ms`);
  assert.equal(frames.reduce((sum, frame) => sum + frame.ms, 0), 1200);
});

test("a fighter waits for the mat's own moment before posing for a strike, K.O. or promotion", async () => {
  const { awaitsMatMoment } = await import("../../app/mat/pose-sequence.ts");
  assert.equal(awaitsMatMoment([{ type: "focus-gained" }, { type: "attack" }]), true);
  assert.equal(awaitsMatMoment([{ type: "knockout" }]), true);
  assert.equal(awaitsMatMoment([{ type: "promotion" }]), true);
  assert.equal(awaitsMatMoment([{ type: "purchase" }, { type: "defense-practice" }]), false);
  assert.equal(awaitsMatMoment([]), false);
});

test("a fresh pose turns in, a frame of a moment in progress pops, and reduced motion just cuts", async () => {
  const { poseChange, MIN_POSE_MS, TURN_AFTER_MS } = await import("../../app/mat/pose-sequence.ts");
  assert.equal(poseChange(5000, false), "turn");
  assert.equal(poseChange(TURN_AFTER_MS, false), "turn");
  assert.equal(poseChange(360, false), "pop");
  assert.equal(poseChange(5000, true), "cut");
  // Every planned frame outlasts the minimum hold, so the minimum never stretches a moment.
  for (const main of ["strike-high", "reversal", "guard-low", "heavy-hit", "ko-flat", "belt-up-bow", "combo-flourish"]) {
    for (const frame of poseSequence(main, { damage: 9 }, all, 1200)) assert.ok(frame.ms >= MIN_POSE_MS, `${main} ${frame.pose} ${frame.ms}ms`);
  }
});

test("the computer waits out the moment on screen and its rest, else only as long as a card takes to land", async () => {
  const { botWait, BOT_THINK_MS, BOT_THINK_STILL_MS, BEAT_GAP_MS } = await import("../../app/mat/pose-sequence.ts");
  const { CARD_MOTION_DURATION } = await import("../../app/cards/card-motion.ts");
  assert.ok(BOT_THINK_MS >= Math.max(...Object.values(CARD_MOTION_DURATION)) + 80, "a purchase's card flight is never cut off by the next move");
  assert.ok(BOT_THINK_MS < 650, "a quiet step is quicker than it was");
  assert.equal(botWait(0, false), BOT_THINK_MS);
  assert.equal(botWait(1200, false), 1200 + BEAT_GAP_MS, "owner decision 153: the whole moment, then a 250 ms rest");
  assert.equal(botWait(0, true), BOT_THINK_STILL_MS);
  assert.equal(botWait(700, true), 700, "reduced motion holds the still moment, with no extra rest");
});
