// The art intake (scripts/build/art-intake.mjs): a PNG master dropped in an art folder becomes the WebP the loaders
// find, at the shipped size, keeping alpha where the shipped files have it; the master moves to art-sources/; a second
// run changes nothing; a WebP without a master is never touched. Everything runs on a temporary root
// (ART_INTAKE_ROOT), so the real art folders are never read or written.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const PYTHON = process.env.PYTHON || "python3";
const hasPillow = spawnSync(PYTHON, ["-I", "-c", "import PIL.features as f; assert f.check('webp')"]).status === 0;
const skip = hasPillow ? false : "needs python3 with Pillow (WebP); CI installs it";

// On CI these tests must run: if the runner lost Pillow, say so in red instead of skipping all of them quietly.
test("CI has Pillow with WebP for the art intake tests", { skip: process.env.CI ? false : "only checked on CI" }, () => {
  assert.ok(hasPillow, `${PYTHON} cannot import Pillow with WebP on CI, so every art intake test would be skipped`);
});

const ROOT = mkdtempSync(join(tmpdir(), "paperfu-art-intake-"));
test.after(() => rmSync(ROOT, { recursive: true, force: true }));

/** Runs a short Python snippet with Pillow; `args` is passed as JSON in sys.argv[1]. Returns its stdout. */
function python(code, args) {
  const result = spawnSync(PYTHON, ["-I", "-c", `import json, sys\nfrom PIL import Image\nargs = json.loads(sys.argv[1])\n${code}`, JSON.stringify(args)], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

/** Writes a PNG at root/rel: an opaque block, or (transparent) a block on a clear canvas. */
function png(rel, [width, height], transparent = false) {
  mkdirSync(dirname(join(ROOT, rel)), { recursive: true });
  python(`image = Image.new("RGBA", tuple(args["size"]), (0, 0, 0, 0) if args["clear"] else (230, 220, 200, 255))
w, h = args["size"]
image.paste((40, 50, 90, 255), (w // 4, h // 4, w // 2, h // 2))
image.save(args["path"])`, { path: join(ROOT, rel), size: [width, height], clear: transparent });
}

/** { size: [w, h], format, minAlpha } of an image under root. */
function inspect(rel) {
  return JSON.parse(python(`image = Image.open(args["path"])
alpha = image.getchannel("A").getextrema()[0] if image.mode == "RGBA" else 255
print(json.dumps({"size": list(image.size), "format": image.format, "minAlpha": alpha}))`, { path: join(ROOT, rel) }));
}

/** Runs the derived-file step under root and returns the half-size sprite twins it made (repository paths). */
async function spriteTwinsMade() {
  const { makeDerived } = await import("../../scripts/build/art-derived.mjs");
  return (root) => makeDerived(root).filter((file) => file.kind === "half-size sprite twin").map((file) => file.out);
}

async function intake() {
  process.env.ART_INTAKE_ROOT = ROOT;
  const { runIntake } = await import("../../scripts/build/art-intake.mjs");
  return runIntake();
}

test("a dropped card PNG becomes a 640x480 WebP and its master is archived", { skip }, async () => {
  png("app/assets/editions/second-printing/DDB-ATK-CORE-001.png", [1536, 1152]);
  png("app/assets/fighters/test-fighter/sprites/ready-stance.png", [2294, 2744], true);
  png("app/assets/fighters/test-fighter/sprites/01-ready-stance.png", [1147, 1372], true);
  png("app/assets/story/campaigns/001/001-chapter-1.png", [3840, 2160]);
  png("content/additions/fighters/test-fighter/portrait.png", [1440, 2160], true);
  writeFileSync(join(ROOT, "app/assets/editions/second-printing/ddb-atk-core-002.webp"), "not a master's output");

  const records = await intake();
  assert.deepEqual(records.map((record) => record.webp).sort(), [
    "app/assets/editions/second-printing/ddb-atk-core-001.webp",
    "app/assets/fighters/test-fighter/sprites/01-ready-stance.webp",
    "app/assets/fighters/test-fighter/sprites/ready-stance.webp",
    "app/assets/story/campaigns/001/001-chapter-1.webp",
    "content/additions/fighters/test-fighter/portrait.webp",
  ]);

  const card = inspect("app/assets/editions/second-printing/ddb-atk-core-001.webp");
  assert.deepEqual(card.size, [640, 480]);
  assert.equal(card.format, "WEBP");
  assert.ok(!existsSync(join(ROOT, "app/assets/editions/second-printing/DDB-ATK-CORE-001.png")), "the master left the art folder");
  assert.deepEqual(inspect("art-sources/app/assets/editions/second-printing/DDB-ATK-CORE-001.png").size, [1536, 1152]);

  const sprite = inspect("app/assets/fighters/test-fighter/sprites/ready-stance.webp");
  assert.deepEqual(sprite.size, [1147, 1372]);
  assert.equal(sprite.minAlpha, 0, "the sprite keeps its transparent background");
  assert.equal(inspect("content/additions/fighters/test-fighter/portrait.webp").minAlpha, 0);
  assert.deepEqual(inspect("app/assets/story/campaigns/001/001-chapter-1.webp").size, [1920, 1080]);

  // A numbered sprite pack converts like any other sprite: the loader reads the pose from the name, not the format.
  assert.ok(!existsSync(join(ROOT, "app/assets/fighters/test-fighter/sprites/01-ready-stance.png")));
  assert.deepEqual(inspect("app/assets/fighters/test-fighter/sprites/01-ready-stance.webp").size, [1147, 1372]);
  // Every sprite gets a half-size twin for phones (app/mat/sprite-size.ts), transparent like the full one.
  const half = inspect("app/assets/fighters/test-fighter/sprites/half/01-ready-stance.webp");
  assert.deepEqual(half.size, [574, 686]);
  assert.equal(half.minAlpha, 0);
  assert.deepEqual(inspect("app/assets/fighters/test-fighter/sprites/half/ready-stance.webp").size, [574, 686]);
  // A WebP with no master is never touched.
  assert.equal(readFileSync(join(ROOT, "app/assets/editions/second-printing/ddb-atk-core-002.webp"), "utf8"), "not a master's output");
});

test("a WebP sprite without a half-size twin gets one, and only once", { skip }, async () => {
  const halfSprites = await spriteTwinsMade();
  png("app/assets/fighters/test-fighter/sprites/02-strike-high.png", [1147, 1372], true);
  python(`Image.open(args["src"]).save(args["dst"], "WEBP")`, { src: join(ROOT, "app/assets/fighters/test-fighter/sprites/02-strike-high.png"), dst: join(ROOT, "app/assets/fighters/test-fighter/sprites/02-strike-high.webp") });
  rmSync(join(ROOT, "app/assets/fighters/test-fighter/sprites/02-strike-high.png"));
  assert.deepEqual(halfSprites(ROOT), ["app/assets/fighters/test-fighter/sprites/half/02-strike-high.webp"]);
  assert.deepEqual(inspect("app/assets/fighters/test-fighter/sprites/half/02-strike-high.webp").size, [574, 686]);
  assert.deepEqual(halfSprites(ROOT), []);
});

/** The colour of a twin's centre pixel (the sprites drawn here are one block, so it tells the art apart). */
const centre = (rel) => JSON.parse(python(`image = Image.open(args["path"]).convert("RGBA")
print(json.dumps(list(image.getpixel((image.width * 3 // 8, image.height * 3 // 8)))))`, { path: join(ROOT, rel) }));

/** Whether a twin's centre is about `colour` (the twin is lossy WebP, so a channel may be off by a few). */
const looksLike = (rel, colour) => centre(rel).slice(0, 3).every((channel, index) => Math.abs(channel - colour[index]) <= 6);

/** Writes a WebP sprite at rel: a solid block of `colour` on a clear 1147x1372 canvas. */
function webpSprite(rel, colour) {
  mkdirSync(dirname(join(ROOT, rel)), { recursive: true });
  python(`image = Image.new("RGBA", (1147, 1372), (0, 0, 0, 0))
image.paste(tuple(args["colour"]) + (255,), (286, 343, 573, 686))
image.save(args["path"], "WEBP", lossless=True)`, { path: join(ROOT, rel), colour });
}

test("a replaced sprite gets a fresh twin; a removed sprite loses its twin", { skip }, async () => {
  const halfSprites = await spriteTwinsMade();
  const sprite = "app/assets/fighters/twin-fighter/sprites/03-strike-mid.webp";
  const twin = "app/assets/fighters/twin-fighter/sprites/half/03-strike-mid.webp";
  webpSprite(sprite, [200, 30, 30]);
  assert.deepEqual(halfSprites(ROOT), [twin]);
  assert.ok(looksLike(twin, [200, 30, 30]));
  // The WebP is replaced in place (an upload of a new WebP): the twin follows it.
  webpSprite(sprite, [30, 30, 200]);
  assert.deepEqual(halfSprites(ROOT), [twin]);
  assert.ok(looksLike(twin, [30, 30, 200]), "the twin shows the new art");
  assert.deepEqual(halfSprites(ROOT), [], "an unchanged sprite is left alone");
  // A new PNG master for the same pose: the intake converts it and the twin follows.
  png("app/assets/fighters/twin-fighter/sprites/03-strike-mid.png", [1147, 1372], true);
  await intake();
  assert.ok(looksLike(twin, [40, 50, 90]), "the twin shows the new master");
  // The sprite is deleted: its twin goes too, so the build never serves art the pack no longer has.
  rmSync(join(ROOT, sprite));
  halfSprites(ROOT);
  assert.ok(!existsSync(join(ROOT, twin)));
});

test("a run that only makes twins still writes the commit message the deploy commits with", { skip }, () => {
  webpSprite("app/assets/fighters/twin-only/sprites/01-ready-stance.webp", [90, 160, 60]);
  const message = join(ROOT, "intake-message.txt");
  const run = spawnSync(process.execPath, ["scripts/build/art-intake.mjs", "--commit-message", message], { cwd: new URL("../../", import.meta.url).pathname, env: { ...process.env, ART_INTAKE_ROOT: ROOT }, encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  assert.ok(existsSync(message), "the deploy's git commit --file needs this file");
  assert.match(readFileSync(message, "utf8"), /^Art intake: 0 images, 2 derived files\n[\s\S]*twin-only\/sprites\/half\/01-ready-stance\.webp\n[\s\S]*twin-only\/sprites\/half\/01-ready-stance\.avif/);
});

test("a second run changes nothing", { skip }, async () => {
  const before = readFileSync(join(ROOT, "app/assets/editions/second-printing/ddb-atk-core-001.webp"));
  assert.deepEqual(await intake(), []);
  assert.ok(before.equals(readFileSync(join(ROOT, "app/assets/editions/second-printing/ddb-atk-core-001.webp"))));
});

test("a new master for the same picture archives the older one instead of overwriting it", { skip }, async () => {
  png("app/assets/editions/second-printing/DDB-ATK-CORE-001.png", [1600, 1200]);
  const [record] = await intake();
  assert.match(record.archived, /^art-sources\/app\/assets\/editions\/second-printing\/DDB-ATK-CORE-001\.[0-9a-f]{8}\.png$/);
  assert.deepEqual(inspect(record.archived).size, [1536, 1152]);
  assert.deepEqual(inspect("art-sources/app/assets/editions/second-printing/DDB-ATK-CORE-001.png").size, [1600, 1200]);
  assert.deepEqual(inspect("app/assets/editions/second-printing/ddb-atk-core-001.webp").size, [640, 480]);
});

test("content:check and the intake agree on what is a waiting master", async () => {
  const { intakeRuleFor } = await import("../../scripts/build/art-intake.mjs");
  assert.equal(intakeRuleFor("app/assets/editions/second-printing/ddb-atk-core-001.png").kind, "card art");
  assert.equal(intakeRuleFor("app/assets/story/stamps/won.png").alpha, true);
  assert.equal(intakeRuleFor("app/assets/locations/backdrops/copy-room.jpg").kind, "location backdrop");
  assert.equal(intakeRuleFor("app/assets/fighters/auntie-parry/sprites/01-ready-stance.png").kind, "fighter sprite");
  assert.equal(intakeRuleFor("app/assets/fighters/auntie-parry/sprites/half/01-ready-stance.webp"), null);
  assert.equal(intakeRuleFor("app/assets/editions/second-printing/ddb-atk-core-001.webp"), null);
  assert.equal(intakeRuleFor("app/assets/forge/props-runtime/desk.png"), null);
});

test("a sprite also gets an AVIF twin: smaller than the WebP twin and the same picture", { skip }, async () => {
  const { makeDerived } = await import("../../scripts/build/art-derived.mjs");
  webpSprite("app/assets/fighters/avif-fighter/sprites/01-ready-stance.webp", [120, 60, 30]);
  makeDerived(ROOT);
  const twin = "app/assets/fighters/avif-fighter/sprites/half/01-ready-stance.webp";
  const avif = "app/assets/fighters/avif-fighter/sprites/half/01-ready-stance.avif";
  assert.equal(inspect(avif).format, "AVIF");
  assert.deepEqual(inspect(avif).size, [574, 686]);
  assert.ok(readFileSync(join(ROOT, avif)).length < readFileSync(join(ROOT, twin)).length, "smaller than the WebP twin");
  assert.ok(looksLike(avif, [120, 60, 30]));
  const sources = JSON.parse(readFileSync(join(ROOT, "app/assets/fighters/avif-fighter/sprites/half/sources.json"), "utf8"));
  assert.deepEqual(Object.keys(sources), ["01-ready-stance.avif", "01-ready-stance.webp"], "each derived file records its source's hash");
});

test("the derived files are known by their place, so checks leave them to the pipeline", async () => {
  const { isDerivedFile } = await import("../../scripts/build/art-derived.mjs");
  assert.ok(isDerivedFile("app/assets/fighters/boo-fu/sprites/half/02-strike-high.webp"));
  assert.ok(isDerivedFile("app/assets/fighters/boo-fu/sprites/half/02-strike-high.avif"));
  assert.ok(isDerivedFile("content/additions/fighters/new-kid/sprites/half/01-ready-stance.avif"));
  assert.ok(!isDerivedFile("app/assets/fighters/boo-fu/sprites/02-strike-high.webp"), "a sprite itself is art, not derived");
  assert.ok(!isDerivedFile("app/assets/fighters/boo-fu/portrait.webp"));
  assert.ok(!isDerivedFile("app/assets/editions/second-printing/half/ddb-atk-core-001.webp"), "no kind makes card-art halves");
});
