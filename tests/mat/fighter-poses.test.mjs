// Fighter sprite poses (docs/art/sprite-audit-2026-12.md): the pose map in content/fighter-poses/ names only real
// poses and never a fighter; every pose reaches something a drawn pack has; the mat and the bout reel use the poses that
// used to sit unused (Dodge, Retreat, Entrance, Critical Strike, the status reactions); file names map to poses by the
// 32-pose contract; phones get the half-size twins; and every roster fighter has its pack or a portrait to fall back on.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ALL_POSE_IDS, DIALOGUE_POSES, PACK_ORDER, poseFromFileName } from "../../app/mat/pose-ids.ts";
import { POSE_FALLBACKS } from "../../app/mat/pose-fallbacks.ts";
import { poseForMoment, REEL_POSES, restingPose, sequenceFor } from "../../app/mat/pose-map.ts";
import { posesFor } from "../../app/mat/bout-reel.ts";
import { halfSpriteUrl, spriteScaleFor, twinFormat } from "../../app/mat/sprite-size.ts";
import { derivedFileName, derivedFor } from "../../scripts/build/fighter-sprite-sizes.mjs";
import { DERIVED } from "../../scripts/build/art-derived.mjs";

const ROOT = new URL("../../", import.meta.url).pathname;
const FIGHTERS = join(ROOT, "app/assets/fighters");
const PACK = new Set(PACK_ORDER);

/** Every pose ID the map names: fallbacks, sequence frames, moments, idle and reel. */
function posesNamed() {
  const map = { ...JSON.parse(readFileSync(join(ROOT, "content/fighter-poses/fallbacks.json"), "utf8")), ...JSON.parse(readFileSync(join(ROOT, "content/fighter-poses/acting.json"), "utf8")) };
  const named = new Set();
  for (const [pose, substitutes] of Object.entries(map.fallbacks)) [pose, ...substitutes].forEach((id) => named.add(id));
  for (const sequence of map.sequences) for (const frame of sequence.frames) [frame.pose, frame.heavy].filter((id) => id && id !== "$main").forEach((id) => named.add(id));
  const { reel } = map;
  [...Object.values(map.moments), ...Object.values(map.idle), reel.opening, reel.evade, reel.heavyStrike, reel.boost, ...Object.values(reel.break), ...Object.values(reel.status)].forEach((id) => named.add(id));
  return [...named].sort();
}

/** The pose a fighter with exactly `drawn` would show for `pose` (the loader's breadth-first fallback, minus images). */
function standIn(pose, drawn) {
  if (drawn.has(pose)) return pose;
  const seen = new Set([pose]);
  const queue = [...(POSE_FALLBACKS[pose] ?? [])];
  while (queue.length) {
    const next = queue.shift();
    if (seen.has(next)) continue;
    seen.add(next);
    if (drawn.has(next)) return next;
    queue.push(...(POSE_FALLBACKS[next] ?? []));
  }
  return drawn.has("ready-stance") ? "ready-stance" : null;
}

test("the pose map names only real poses", () => {
  const unknown = posesNamed().filter((pose) => !ALL_POSE_IDS.has(pose));
  assert.deepEqual(unknown, []);
});

test("the pose map is never keyed by a fighter", () => {
  const text = ["fallbacks", "acting"].map((name) => readFileSync(join(ROOT, `content/fighter-poses/${name}.json`), "utf8")).join("\n");
  const folders = readdirSync(FIGHTERS, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  assert.deepEqual(folders.filter((slug) => text.includes(`"${slug}`)), []);
  assert.doesNotMatch(text, /DDB-CHR/);
});

test("every pose, dialogue poses included, finds a drawn stand-in on a 32-pose pack", () => {
  for (const pose of ALL_POSE_IDS) assert.ok(standIn(pose, PACK), `${pose} has no stand-in`);
  // The dialogue poses act out their meaning instead of dropping to Ready Stance.
  assert.equal(standIn("surprised", PACK), "hit-reel");
  assert.equal(standIn("sad", PACK), "defeat");
  assert.equal(standIn("laugh", PACK), "victory");
  assert.equal(standIn("walk", PACK), "advance-lunge");
  assert.equal(standIn("point", PACK), "taunt");
  assert.equal(standIn("listen", PACK), "thinking");
  // Steve has them drawn, so he shows his own.
  const steve = new Set([...PACK_ORDER, ...DIALOGUE_POSES]);
  for (const pose of DIALOGUE_POSES) assert.equal(standIn(pose, steve), pose);
});

test("on the mat a status that helps powers up; one that hurts afflicts", () => {
  const gained = { hp: 0, focus: 0, equipment: 0, statuses: 1, kata: 0, items: 0 };
  const lands = (effect, player = 1) => ({ type: "arena-effect", kind: "applied", player, effect });
  assert.equal(poseForMoment(1, { gained, events: [lands("haste")] }), "power-up");
  assert.equal(poseForMoment(1, { gained, events: [lands("poison")] }), "status-afflicted");
  assert.equal(poseForMoment(1, { gained, events: [lands("barrier"), lands("burn")] }), "status-afflicted", "any harm wins");
  assert.equal(poseForMoment(1, { gained, events: [] }), "status-afflicted", "an unknown status stays afflicted");
});

test("an unblocked strike that does no damage is a Dodge on the mat, not a flinch", () => {
  assert.equal(poseForMoment(1, { vfx: "hit", damage: 0 }), "dodge");
  assert.equal(poseForMoment(1, { vfx: "hit", damage: 3 }), "hit-reel");
  assert.equal(poseForMoment(1, { vfx: "hit", damage: 7 }), "heavy-hit");
  assert.equal(poseForMoment(1, { vfx: "hit" }), "hit-reel", "an unknown amount stays a hit");
  const frames = sequenceFor("dodge", 0, () => true, 1200);
  assert.deepEqual(frames.map((frame) => frame.pose), ["dodge", "retreat"]);
  assert.equal(frames.reduce((sum, frame) => sum + frame.ms, 0), 1200, "the same beat as a hit");
  assert.deepEqual(sequenceFor("dodge", 0, () => false, 1200).map((frame) => frame.pose), ["dodge"]);
});

test("a fighter with the idle poses drawn thinks over its own shopping and folds its arms while the other shops", () => {
  const seat = { id: 0, hp: 30, maxHp: 30 };
  const shopping = (activePlayer) => ({ winner: null, activePlayer, phase: "Ascend" });
  const steve = (pose) => [...PACK_ORDER, ...DIALOGUE_POSES].includes(pose);
  const pack = (pose) => PACK.has(pose);
  assert.equal(restingPose(seat, shopping(0), steve), "thinking");
  assert.equal(restingPose(seat, shopping(1), steve), "arms-crossed");
  assert.equal(restingPose(seat, shopping(1), pack), "ready-stance", "without the pose drawn, nothing changes");
  assert.equal(restingPose(seat, shopping(0)), "ready-stance");
  assert.equal(restingPose({ ...seat, hp: 5 }, shopping(1), steve), "winded", "low HP still shows first");
});

const named = [{ name: "Left", maxHp: 30 }, { name: "Right", maxHp: 30 }];
const attack = (fields) => ({ kind: "attack", round: 2, attacker: 0, damage: 4, zone: "Mid", card: "x", reversal: false, blocked: false, hp: [30, 26], at: 0, ...fields });

test("the bout reel opens with an Entrance and evades a strike that does nothing", () => {
  assert.deepEqual(posesFor(null, false, [30, 30], named), ["entrance", "entrance"]);
  assert.deepEqual(posesFor(attack({ damage: 0 }), true, [30, 30], named), ["strike-mid", "dodge"]);
  assert.deepEqual(posesFor(attack({ damage: 0, blocked: true }), true, [30, 30], named), ["strike-mid", "guard-mid"]);
  assert.deepEqual(posesFor(attack({ damage: 4 }), true, [30, 26], named), ["strike-mid", "hit-reel"]);
  assert.deepEqual(posesFor(attack({ damage: 4 }), false, [30, 30], named), ["attack-windup", "ready-stance"]);
});

test("a heavy strike in the reel is a Critical Strike; a Reversal stays a Reversal", () => {
  assert.deepEqual(posesFor(attack({ damage: 9, zone: "High" }), true, [30, 21], named), ["critical-strike", "heavy-hit"]);
  assert.deepEqual(posesFor(attack({ damage: 9, reversal: true }), true, [30, 21], named), ["reversal", "heavy-hit"]);
});

test("a round break has the leader Taunt and the trailer Retreat", () => {
  assert.deepEqual(posesFor({ kind: "break", round: 3, hp: [12, 20] }, false, [12, 20], named), ["retreat", "taunt"]);
  assert.deepEqual(posesFor({ kind: "break", round: 3, hp: [20, 12] }, false, [20, 12], named), ["taunt", "retreat"]);
  assert.deepEqual(posesFor({ kind: "break", round: 3, hp: [20, 20] }, false, [20, 20], named), ["ready-stance", "ready-stance"]);
});

test("status beats in the reel get their reaction", () => {
  const status = (kind, player = 1) => ({ kind: "status", round: 2, player, moment: { kind }, hp: [30, 30], at: 0 });
  const lands = (kind, effect, player = 1) => ({ ...status(kind, player), moment: { kind, effect } });
  assert.deepEqual(posesFor(lands("applied", "burn"), false, [30, 30], named), ["ready-stance", "status-afflicted"]);
  // A status that helps its wearer (status-effects.json "buff": Rush Order, Barrier) powers up instead of flinching.
  assert.deepEqual(posesFor(lands("applied", "haste", 0), false, [30, 30], named), ["power-up", "ready-stance"]);
  assert.deepEqual(posesFor(lands("stacked", "barrier"), false, [30, 30], named), ["ready-stance", "power-up"]);
  assert.deepEqual(posesFor(status("tick", 0), false, [30, 30], named), ["hit-reel", "ready-stance"]);
  assert.deepEqual(posesFor(status("reimburse"), false, [30, 30], named), ["ready-stance", "recovering"]);
  assert.deepEqual(posesFor(status("prevented"), false, [30, 30], named), ["ready-stance", "dodge"]);
  assert.deepEqual(posesFor(status("ended"), false, [30, 5], named), ["ready-stance", "winded"], "a beat with no reaction rests");
  for (const pose of Object.values(REEL_POSES.status)) assert.ok(ALL_POSE_IDS.has(pose), pose);
});

test("file names map to poses by name, and a bare number by the 32-pose contract", () => {
  assert.equal(poseFromFileName("01-ready-stance.webp"), "ready-stance");
  assert.equal(poseFromFileName("10-dodge.webp"), "dodge");
  assert.equal(poseFromFileName("01 Ready Stance.png"), "ready-stance");
  assert.equal(poseFromFileName("sensei-ducktape_strike-high.png", "sensei-ducktape"), "strike-high");
  assert.equal(poseFromFileName("43-arms-crossed.webp"), "arms-crossed");
  assert.equal(poseFromFileName("07.webp"), "guard-low", "07 is Guard Low in every drawn pack");
  assert.equal(poseFromFileName("32.webp"), "defeat");
  assert.equal(poseFromFileName("33.webp"), null);
});

test("phones load the half-size twins; large screens the full sprites", () => {
  // Viewports measured for docs/art/sprite-audit-2026-12.md.
  const half = [[360, 800, 3], [390, 844, 3], [412, 915, 2.625], [430, 932, 3], [844, 390, 3], [1920, 1080, 1], [1366, 768, 1], [2560, 1440, 1]];
  const full = [[820, 1180, 2], [1440, 900, 2], [2560, 1440, 2], [1024, 1366, 2]];
  for (const [width, height, dpr] of half) assert.equal(spriteScaleFor({ width, height, dpr }), "half", `${width}x${height}@${dpr}`);
  for (const [width, height, dpr] of full) assert.equal(spriteScaleFor({ width, height, dpr }), "full", `${width}x${height}@${dpr}`);
  assert.equal(halfSpriteUrl("/dojo-deckbuilder/assets/01-ready-stance-AbC12.webp"), "/dojo-deckbuilder/assets/01-ready-stance-AbC12.half.webp");
  assert.equal(halfSpriteUrl("/app/assets/fighters/boo-fu/sprites/02-strike-high.webp?v=1"), "/app/assets/fighters/boo-fu/sprites/02-strike-high.half.webp?v=1");
  assert.equal(halfSpriteUrl("/dojo-deckbuilder/assets/01-ready-stance-AbC12.webp", "avif"), "/dojo-deckbuilder/assets/01-ready-stance-AbC12.half.avif", "the AVIF twin sits beside the WebP one");
  assert.equal(twinFormat(), "webp", "without a browser that decodes AVIF, the WebP twin");
});

test("the build serves each sprite's twin and AVIF twin beside it, or the nearest file it has", () => {
  const bundle = {
    a: { type: "asset", fileName: "assets/01-ready-stance-AAA.webp", source: "full-a", originalFileNames: ["app/assets/fighters/boo-fu/sprites/01-ready-stance.webp"] },
    b: { type: "asset", fileName: "assets/02-strike-high-BBB.webp", source: "full-b", originalFileNames: ["content/additions/fighters/new-kid/sprites/02-strike-high.webp"] },
    c: { type: "asset", fileName: "assets/portrait-CCC.webp", source: "portrait", originalFileNames: ["app/assets/fighters/boo-fu/portrait.webp"] },
    d: { type: "asset", fileName: "assets/ready-DDD.webp", source: "actor", originalFileNames: ["app/assets/forge/actors-runtime/alice/ready.webp"] },
    e: { type: "chunk", fileName: "assets/main.js", code: "" },
  };
  const read = (path) => (path.endsWith("/boo-fu/sprites/half/01-ready-stance.webp") ? "half-a" : path.endsWith("/boo-fu/sprites/half/01-ready-stance.avif") ? "avif-a" : null);
  assert.deepEqual(derivedFor(bundle, "/repo", read), [
    { fileName: "assets/01-ready-stance-AAA.half.webp", source: "half-a", missing: false },
    { fileName: "assets/01-ready-stance-AAA.half.avif", source: "avif-a", missing: false },
    { fileName: "assets/02-strike-high-BBB.half.webp", source: "full-b", missing: true },
    { fileName: "assets/02-strike-high-BBB.half.avif", source: "full-b", missing: true },
  ]);
  // An AVIF twin not made yet ships the WebP twin's bytes when there is one.
  const twinOnly = (path) => (path.endsWith("/half/01-ready-stance.webp") ? "half-a" : null);
  assert.equal(derivedFor({ a: bundle.a }, "/repo", twinOnly)[1].source, "half-a");
  const avif = DERIVED.find((kind) => kind.format === "avif");
  assert.equal(derivedFileName("assets/x-1.png", avif), "assets/x-1.half.avif");
});

// ---------- The art on disk ----------

const packs = readdirSync(FIGHTERS, { withFileTypes: true }).filter((entry) => entry.isDirectory() && existsSync(join(FIGHTERS, entry.name, "sprites"))).map((entry) => entry.name);
const spriteFiles = (slug) => readdirSync(join(FIGHTERS, slug, "sprites"), { withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => entry.name);

test("every drawn pack is a complete 32-pose WebP set, each pose read from its name", () => {
  assert.ok(packs.length >= 33, `${packs.length} packs`);
  for (const slug of packs) {
    const files = spriteFiles(slug);
    assert.deepEqual(files.filter((file) => !file.endsWith(".webp")), [], `${slug} ships only WebP (the art intake converts masters)`);
    const poses = files.map((file) => poseFromFileName(file, slug));
    assert.deepEqual(files.filter((_, index) => !poses[index]), [], `${slug}: files with no pose`);
    assert.deepEqual(PACK_ORDER.filter((pose) => !poses.includes(pose)), [], `${slug}: missing contract poses`);
    // The number in front of a file agrees with the contract's order.
    for (const file of files) {
      const number = Number(file.slice(0, 2));
      if (number >= 1 && number <= 32) assert.equal(poseFromFileName(file, slug), PACK_ORDER[number - 1], `${slug}/${file}`);
    }
  }
});

test("every sprite has its half-size twin", () => {
  const missing = packs.flatMap((slug) => spriteFiles(slug).filter((file) => !existsSync(join(FIGHTERS, slug, "sprites", "half", file))).map((file) => `${slug}/${file}`));
  assert.deepEqual(missing, [], "run npm run art:intake");
});

test("every roster fighter has a sprite pack or a portrait to fall back on", () => {
  const cards = JSON.parse(readFileSync(join(ROOT, "content/cards.json"), "utf8")).cards.filter((card) => /^DDB-CHR-CORE-\d+$/.test(card.catalogId));
  assert.equal(cards.length, 41);
  const slug = (name) => name.toLocaleLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const without = cards.filter((card) => {
    const folder = slug(card.name);
    return !packs.includes(folder) && !existsSync(join(FIGHTERS, folder, "portrait.webp"));
  });
  assert.deepEqual(without.map((card) => card.name), []);
});
