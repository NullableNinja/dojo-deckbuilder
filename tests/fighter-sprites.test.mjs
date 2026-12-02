import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { POSES, fallbackPose, indexSpriteFiles, poseForMoment, poseFromFileName, restingPose } from "../app/fighter-pose-standard.ts";

const artistGuide = readFileSync(new URL("../app/assets/sprites/README.md", import.meta.url), "utf8");

test("the 32 ordered production slots agree with the art handoff and are all importable", () => {
  assert.equal(POSES.length, 32);
  assert.equal(new Set(POSES.map(({ id }) => id)).size, 32);
  const expectedOrder = [
    "ready-stance", "strike-high", "strike-mid", "strike-low", "guard-high", "guard-mid", "guard-low", "block-impact",
    "hit-reel", "dodge", "attack-windup", "attack-recovery", "advance-lunge", "retreat", "counterattack", "knockdown",
    "get-up", "critical-strike", "critical-impact", "focus", "kata", "use-item", "signature-attack", "power-up",
    "recover-heal", "thinking", "status-affliction", "weakened", "entrance", "taunt", "victory", "defeat",
  ];
  assert.deepEqual(POSES.map(({ id }) => id), expectedOrder);
  POSES.forEach(({ number, id, name }, index) => {
    assert.equal(number, index + 1);
    const slot = String(number).padStart(2, "0");
    assert.equal(poseFromFileName(`${slot}-${id}.webp`), id);
    assert.ok(artistGuide.includes(`| ${slot} | ${name} | \`${id}\` |`), id);
  });
});

test("a known name, never the old or new slot number, decides which pose the art shows", () => {
  assert.equal(poseFromFileName("06-guard-low.webp"), "guard-low");
  assert.equal(poseFromFileName("baron-von-backflip_07 Guard Low.png", "baron-von-backflip"), "guard-low");
  assert.equal(poseFromFileName("07-hit-reel.webp"), "hit-reel");
  assert.equal(poseFromFileName("08-heavy-hit.webp"), "heavy-hit");
  assert.equal(poseFromFileName("08-block-impact.webp"), "block-impact");
  for (const file of ["07.png", "08 wrong label.webp", "09 I tripped over guard low.png", "32.png"]) {
    assert.equal(poseFromFileName(file), null, file);
  }
});

test("a replacement with the current slot takes precedence over an older duplicate", () => {
  const files = [
    ["06-guard-low.webp", "old.webp"], ["07-guard-low.png", "new.png"],
    ["07-guard-low.webp", "new.webp"], ["07.png", "ambiguous"],
  ];
  for (const input of [files, [...files].reverse()]) {
    assert.deepEqual(indexSpriteFiles(input), { poses: { "guard-low": "new.webp" }, unmatched: ["07.png"] });
  }
});

test("all committed original sprite files resolve, without being counted as 32-pose art", () => {
  for (const fighter of ["sensei-ducktape", "auntie-parry", "coupon-carl-black-belt-in-fine-print"]) {
    const dir = new URL(`../app/assets/sprites/${fighter}/`, import.meta.url);
    const files = readdirSync(dir).filter((file) => /\.(png|webp)$/.test(file));
    const { poses, unmatched } = indexSpriteFiles(files.map((file) => [file, file]), fighter);
    assert.deepEqual(unmatched, []);
    assert.equal(Object.keys(poses).length, files.length, fighter);
    assert.equal(fallbackPose(poses, "guard-low"), "guard-low");
    assert.equal(fallbackPose(poses, "guard-mid"), "guard-high");
    assert.equal(fallbackPose(poses, "critical-impact"), "heavy-hit");
    assert.equal(fallbackPose(poses, "counterattack"), "reversal");
    assert.equal(fallbackPose(poses, "weakened"), "winded");
    assert.equal(fallbackPose(poses, "block-impact"), "guard-high");
  }
  assert.equal(fallbackPose({}, "dodge"), null);
  assert.equal(fallbackPose({ "guard-high": "guard" }, "defeat"), null);
});

test("live pose cues use the new names without changing combat rules", () => {
  assert.equal(poseForMoment(0, { vfx: "block", zone: "Mid" }), "guard-mid");
  assert.equal(poseForMoment(0, { vfx: "attack", reversal: true }), "counterattack");
  assert.equal(poseForMoment(0, { vfx: "attack", zone: "High", damage: 7 }), "critical-strike");
  assert.equal(poseForMoment(0, { vfx: "attack", zone: "High", damage: 7 }, () => false), "strike-high");
  assert.equal(poseForMoment(0, { vfx: "hit", damage: 6 }), "hit-reel");
  assert.equal(poseForMoment(0, { vfx: "hit", damage: 7 }), "critical-impact");
  assert.equal(poseForMoment(0, { events: [{ type: "reaction", player: 0, activated: false }] }), "use-item");
  assert.equal(poseForMoment(1, { events: [{ type: "reaction", player: 0, activated: false }] }), null);
  assert.equal(restingPose({ id: 0, hp: 3, maxHp: 12 }, { winner: null, activePlayer: 1, phase: "Yell" }), "weakened");
});
