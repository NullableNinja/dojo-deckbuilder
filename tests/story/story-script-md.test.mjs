// The Markdown script (framework §2.4, SM2-109): a screenplay-style script.md converts to the script JSON the engine
// reads, every demo chapter's script round-trips (JSON -> Markdown -> the same JSON), names resolve through aliases,
// the cast registry and full names, and story:check keeps a script.md and its script.json in step.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync, cpSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseScriptMd, renderScriptMd } from "../../engine/story/script-md.mjs";
import { checkScriptMds, scriptNames } from "../../scripts/story/story-script.mjs";
import { loadPackageDir, loadRefs } from "../../scripts/lib/story-package-fs.mjs";
import { checkPackage } from "../../engine/story/package-check.mjs";

const PACKAGE = "content/story/packages/act-one-invoices";
const names = scriptNames(PACKAGE);

test("the framework's example script parses to the JSON shape, with names, stage, reveals, choices, goto and when", () => {
  const md = [
    "# parry-3.open @ first-aid-certification-classroom",
    "CAST: Gramma Uppercut (left), Auntie Parry (right)",
    "",
    "NIGHT BOOK: Entry. Seven p.m. Mrs. Parry went into Mrs. Gramma's falling class with the dish under one arm.",
    "GRAMMA [taunt, flat]: Is this about the lid or the boy?",
    "PARRY [thinking] {reveals EVT-17}: Both.",
    "? What does Parry say?",
    "  - Admit she has been catching him {flag arc.parry-admitted; xp +3}",
    "  - Blame the invoice printer {flag arc.parry-blamed-printer; goto parry-3.printer}",
    "GRAMMA {when arc.parry-admitted}: Then fall properly once.",
    "MEMO: To all staff. The invoice printer is not to be blamed. Signed, C.",
    "",
    "# parry-3.printer",
    "VARIANT {when world.invoices}: parry-3.printer-taped",
    "VARIANT: parry-3.printer-plain",
  ].join("\n");
  const { script, problems } = parseScriptMd(md, { resolve: names.resolve });
  assert.deepEqual(problems, []);
  const scene = script.scenes["parry-3.open"];
  assert.equal(scene.backdrop, "first-aid-certification-classroom");
  assert.deepEqual(scene.cast, [{ id: "DDB-CHR-CORE-014", side: "left" }, { id: "DDB-CHR-CORE-001", side: "right" }]);
  assert.deepEqual(scene.beats[0], { id: "b1", kind: "caption", delivery: "night_book", text: "Entry. Seven p.m. Mrs. Parry went into Mrs. Gramma's falling class with the dish under one arm." });
  assert.deepEqual(scene.beats[1], { id: "b2", kind: "line", speaker: "DDB-CHR-CORE-014", pose: "taunt", expression: "flat", text: "Is this about the lid or the boy?" });
  assert.deepEqual(scene.beats[2], { id: "b3", kind: "line", speaker: "DDB-CHR-CORE-001", pose: "thinking", reveals: "EVT-17", text: "Both." });
  assert.deepEqual(scene.beats[3].options, [
    { label: "Admit she has been catching him", effects: [{ kind: "flag.set", flag: "arc.parry-admitted" }, { kind: "xp", amount: 3 }] },
    { label: "Blame the invoice printer", effects: [{ kind: "flag.set", flag: "arc.parry-blamed-printer" }], goto: "parry-3.printer" },
  ]);
  assert.deepEqual(scene.beats[4].when, { flag: "arc.parry-admitted" });
  assert.equal(scene.beats[5].delivery, "memo");
  assert.deepEqual(script.scenes["parry-3.printer"].variants, [{ when: { flag: "world.invoices" }, scene: "parry-3.printer-taped" }, { scene: "parry-3.printer-plain" }]);
});

test("every demo chapter's script round-trips: JSON to Markdown and back is the same JSON", () => {
  let count = 0;
  for (const id of readdirSync(join(PACKAGE, "chapters"))) {
    const file = join(PACKAGE, "chapters", id, "script.json");
    if (!existsSync(file)) continue;
    const json = JSON.parse(readFileSync(file, "utf8"));
    const md = renderScriptMd(json, { nameOf: names.nameOf });
    const back = parseScriptMd(md, { resolve: names.resolve });
    assert.deepEqual(back.problems, [], id);
    assert.deepEqual(back.script, json, id);
    count += 1;
  }
  assert.ok(count >= 8);
});

test("fields without a short form survive as JSON attributes: conditions, effects, cues, accounts, own ids", () => {
  const script = { scenes: { "x.one": { backdrop: "b", legacyIds: [], cast: [{ id: "DDB-CHR-CORE-001" }], cue: { music: "cue-a" }, beats: [
    { id: "b1", kind: "line", speaker: "DDB-CHR-CORE-001", when: { allOf: [{ flag: "arc.a" }, { lapsDone: 2 }] }, cue: { sfx: "sfx-mug" }, account: { of: "EVT-3", side: "parry" }, text: "One: two {three}." },
    { id: "c9", kind: "choice", prompt: "Pick", options: [{ label: "A", effects: [{ kind: "card.add", pool: "market", offer: 3 }, { kind: "receipts", amount: -2 }], when: { flag: "arc.b" } }, { label: "B" }] },
    { id: "b3", kind: "caption", delivery: "unknown_voice", text: "Odd." },
    { id: "b4", kind: "cut", backdrop: "other" },
    { id: "b5", kind: "action", text: "" },
  ] } } };
  const md = renderScriptMd(script);
  assert.deepEqual(parseScriptMd(md).script, script, md);
});

test("an unknown speaker is an error naming the closest match; a long line is a warning", () => {
  const { problems, warnings } = parseScriptMd(`# a.b @ x\nPARY: Hello.\nNIGHT BOOK: ${"word ".repeat(40)}`, { resolve: names.resolve });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /line 2: "PARY" is not a speaker\. Did you mean "parry"\?/);
  assert.equal(warnings.length, 1);
  assert.deepEqual(parseScriptMd("NIGHT BOOK: before any scene").problems.length, 1);
});

test("story:check: a chapter's script.md must match its script.json, and a writer's script.md loads like JSON", () => {
  const dir = mkdtempSync(join(tmpdir(), "story-md-"));
  try {
    cpSync(PACKAGE, dir, { recursive: true });
    const chapter = join(dir, "chapters", "parry-1");
    const json = JSON.parse(readFileSync(join(chapter, "script.json"), "utf8"));
    writeFileSync(join(chapter, "script.md"), renderScriptMd(json, { nameOf: names.nameOf }));
    assert.deepEqual(checkScriptMds(dir).errors, [], "in step");
    const rewritten = structuredClone(json);
    const openingCaption = rewritten.scenes["parry-1.open"].beats.find((beat) => beat.kind === "caption");
    openingCaption.text = "The writer has revised this opening caption.";
    writeFileSync(join(chapter, "script.md"), renderScriptMd(rewritten, { nameOf: names.nameOf }));
    const { errors } = checkScriptMds(dir);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /script\.json is out of date with script\.md/);
    // The rewritten Markdown, converted, is a valid package.
    const parsed = parseScriptMd(readFileSync(join(chapter, "script.md"), "utf8"), { resolve: names.resolve }).script;
    writeFileSync(join(chapter, "script.json"), `${JSON.stringify(parsed, null, 2)}\n`);
    assert.deepEqual(checkScriptMds(dir).errors, []);
    assert.deepEqual(checkPackage(loadPackageDir(dir), loadRefs(".")).errors, []);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
