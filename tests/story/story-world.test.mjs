// World Changes (framework §1.3, M3): the story changes the game. A chapter's World Changes fire once ever, on its first
// win (or a canon event's reveal), write the Saga's world record, print a Bulletin, and are read outside Story Mode
// through one reader (engine/world-flags.mjs): the Job Board, the Corporate Ladder, the mat's backdrops and Home.
import test from "node:test";
import assert from "node:assert/strict";
import { demoEnv, demoRaw } from "../helpers/story-fixtures.mjs";
import { emptySaga, parseSaga, recordChapterResult } from "../../engine/story/saga.mjs";
import { fireWorldChanges, packageWorldChanges, revealedBy } from "../../engine/story/world.mjs";
import { worldAllows, worldFlags, worldState, worldVariant } from "../../engine/world-flags.mjs";
import { boardFor } from "../../app/today/job-board.ts";
import { incidentFor, newRun } from "../../app/ladder/ladder-run.ts";
import { readFileSync } from "node:fs";
import { selectPreMatch, withWorldLines, WORLD_CONTEXT } from "../../app/mat/banter.ts";
import { checkPackage } from "../../engine/story/package-check.mjs";
import { loadRefs } from "../../scripts/lib/story-package-fs.mjs";

const ENV = demoEnv();
const PKG = ENV.pkg;
const changes = packageWorldChanges(PKG);
const winChapter = (saga, chapterId) => recordChapterResult(PKG, saga, { arcId: "arc-parry", chapterId, won: true });

test("the demo package carries World Changes that reach outside Story Mode", () => {
  assert.ok(changes.length >= 2);
  const kinds = new Set(changes.flatMap((change) => change.effects.map((effect) => effect.kind)));
  for (const kind of ["location.variant", "jobBoard.add", "ladder.eventAdd", "banter.add", "home.pin"]) assert.ok(kinds.has(kind), kind);
});

test("a chapter's first win fires its World Changes once, with a Bulletin, and a reload or a replay never fires them again", () => {
  const change = changes.find((entry) => (entry.when ?? "win") === "win");
  const first = winChapter(emptySaga(PKG), change.chapterId);
  assert.deepEqual(first.worldChanges.map((bulletin) => bulletin.id), [change.id]);
  assert.equal(first.worldChanges[0].headline, change.bulletin.headline);
  const flags = change.effects.filter((effect) => effect.flag).map((effect) => effect.flag);
  for (const flag of flags) assert.ok(worldFlags(first.saga).has(flag));
  const reloaded = parseSaga(JSON.stringify(first.saga));
  assert.deepEqual(worldState(JSON.stringify(reloaded)).flags, worldState(first.saga).flags, "the world survives a reload");
  const replay = winChapter(reloaded, change.chapterId);
  assert.deepEqual(replay.worldChanges, [], "a replayed win fires nothing");
  assert.equal(worldState(replay.saga).bulletins.length, worldState(first.saga).bulletins.length);
  const lost = recordChapterResult(PKG, emptySaga(PKG), { arcId: "arc-parry", chapterId: change.chapterId, won: false });
  assert.deepEqual(lost.worldChanges, [], "a lost run fires nothing");
});

test("a World Change waiting on a canon event fires when a beat reveals it, whichever chapter showed it", () => {
  const pkg = { ...PKG, chapters: new Map([...PKG.chapters].map(([id, chapter]) => [id, id === "parry-1" ? { ...chapter, worldChanges: [{ id: "wc-test-reveal", when: { revealed: "EVT-X" }, bulletin: { headline: "Revealed" }, effects: [{ kind: "flag.set", flag: "world.test" }] }] } : chapter])) };
  const quiet = fireWorldChanges(pkg, emptySaga(pkg), { chapterId: "parry-2", won: true, revealed: [] });
  assert.ok(!quiet.fired.some((entry) => entry.id === "wc-test-reveal"));
  const shown = fireWorldChanges(pkg, emptySaga(pkg), { chapterId: "parry-3", won: false, revealed: ["EVT-X"] });
  assert.deepEqual(shown.fired.map((entry) => entry.id), ["wc-test-reveal"]);
  assert.ok(worldFlags(shown.saga).has("world.test"));
  assert.deepEqual(revealedBy(PKG, "parry-1", []), []);
});

test("the one reader: flags, variants and gates; an unreadable save is an empty world", () => {
  const change = changes.find((entry) => entry.effects.some((effect) => effect.kind === "location.variant"));
  const { saga } = winChapter(emptySaga(PKG), change.chapterId);
  const variant = change.effects.find((effect) => effect.kind === "location.variant");
  assert.equal(worldVariant(saga, variant.location), variant.variant);
  assert.equal(worldVariant("{not json", variant.location), null);
  assert.equal(worldFlags(null).size, 0);
  assert.ok(worldAllows(undefined, new Set()));
  assert.ok(worldAllows({ worldFlag: "world.a" }, new Set(["world.a"])));
  assert.ok(!worldAllows({ worldFlag: ["world.a", "world.b"] }, new Set(["world.a"])));
  assert.ok(!worldAllows({ notWorldFlag: "world.a" }, new Set(["world.a"])));
});

test("the Job Board posts a World Change's contract only once its flag is set, and everyone's shared board is unchanged", () => {
  const change = changes.find((entry) => entry.effects.some((effect) => effect.kind === "jobBoard.add"));
  const effect = change.effects.find((entry) => entry.kind === "jobBoard.add");
  for (const day of ["2026-12-01", "2026-12-12", "2027-03-04"]) {
    const plain = boardFor(day);
    assert.ok(!plain.some((contract) => effect.contracts.includes(contract.id)));
    const changed = boardFor(day, new Set([effect.flag]));
    assert.deepEqual(changed.filter((contract) => !effect.contracts.includes(contract.id)).map((contract) => contract.id).sort(), plain.map((contract) => contract.id).sort(), "the shared contracts stay the same");
    assert.ok(effect.contracts.every((id) => changed.some((contract) => contract.id === id)));
  }
});

test("the Corporate Ladder deals a World Change's event stop only in a run begun after it", () => {
  const change = changes.find((entry) => entry.effects.some((effect) => effect.kind === "ladder.eventAdd"));
  const effect = change.effects.find((entry) => entry.kind === "ladder.eventAdd");
  const dealt = (flags) => {
    const seen = new Set();
    for (let seed = 1; seed <= 400; seed += 1) {
      const run = newRun("DDB-CHR-CORE-001", seed, "2026-12-12T00:00:00.000Z", 0, null, flags);
      for (let stop = 0; stop < 12; stop += 1) { const incident = incidentFor({ ...run, stop }); if (incident) seen.add(incident.id); }
    }
    return seen;
  };
  assert.ok(effect.events.every((id) => !dealt([]).has(id)), "never without the flag");
  assert.ok(effect.events.some((id) => dealt([effect.flag]).has(id)), "dealt once the story has set it");
});

test("perspective links come from data: the other side of a retold event, and a character who leads a later arc", async () => {
  const { crossedPaths, laterLeads } = await import("../../app/story/story-view.ts");
  const bento = crossedPaths(ENV, "bento-1");
  assert.ok(bento.length >= 1);
  const parrySide = bento.find((path) => path.lead === PKG.arcs.get("arc-parry").protagonistId);
  assert.ok(parrySide, "Bento's Crossed Paths chapter points at Parry's side");
  assert.equal(parrySide.arcNumber, 1);
  assert.equal(parrySide.chapterNumber, PKG.arcs.get("arc-parry").chapters.indexOf("parry-1") + 1);
  assert.equal(parrySide.place, "Arc 1", "a one-chapter case is named by its arc alone");
  assert.deepEqual(crossedPaths(ENV, "ch-006-1"), [], "a chapter that retells nothing has no note");
  assert.deepEqual(crossedPaths(ENV, "parry-1"), [], "the note only points back: Bento's side is told after Parry's, so the first case says nothing");
  const introduced = PKG.arcs.get("arc-bento").introducedIn;
  assert.ok(laterLeads(ENV, introduced.chapterId, introduced.scene).has(PKG.arcs.get("arc-bento").protagonistId));
  assert.equal(laterLeads(ENV, "parry-1", "parry-1.open").size, 0);
});

test("banter: a World Change's lines join the pre-match talk only once its flag is set, and every line it names is gated on that flag", () => {
  const worldLines = JSON.parse(readFileSync(new URL("../../content/world-banter.json", import.meta.url), "utf8")).lines;
  const dir = new URL("../../app/data/living-dojo/", import.meta.url);
  const index = JSON.parse(readFileSync(new URL("index.json", dir), "utf8"));
  const voice = (id) => JSON.parse(readFileSync(new URL(`voices/${id}.json`, dir), "utf8"));
  const voices = Object.fromEntries(index.fighters.map((entry) => [entry.id, voice(entry.id)]));
  const change = changes.find((entry) => entry.effects.some((effect) => effect.kind === "banter.add"));
  const effect = change.effects.find((entry) => entry.kind === "banter.add");
  for (const line of worldLines) {
    assert.ok(voices[line.speakerId], `${line.id}: the speaker has a voice file`);
    assert.ok(line.text.length <= 140 && line.requires?.worldFlag, `${line.id}: 140 characters or fewer, gated on the world`);
  }
  for (const id of effect.lines) assert.deepEqual(worldLines.find((line) => line.id === id)?.requires, { worldFlag: effect.flag }, id);
  const said = (flags) => {
    const allows = (requires) => worldAllows(requires, new Set(flags));
    const ids = new Set();
    for (const line of worldLines.filter((entry) => effect.lines.includes(entry.id))) {
      for (const opponent of index.fighters.map((entry) => entry.id).filter((id) => id !== line.speakerId && !index.juniorFighterIds.includes(id))) for (let match = 0; match < 4; match += 1) {
        const context = { matchId: `world-${match}`, mode: "match", voices: withWorldLines(voices, worldLines, allows), triggers: [], juniorIds: index.juniorFighterIds, recent: {}, legacyRivalry: null };
        const talk = selectPreMatch(context, { left: line.speakerId, right: opponent, priorPairMatches: 1, facts: {} });
        if (talk.kind === "lines") for (const entry of talk.lines) if (entry?.kind === "world") ids.add(entry.id);
      }
    }
    return ids;
  };
  assert.equal(said([]).size, 0, "never before the World Change");
  assert.ok(effect.lines.every((id) => said([effect.flag]).has(id)), "each line is said once the story has set the flag");
  assert.equal(withWorldLines(voices, worldLines, () => false), voices, "no flag, no change to the voice files");
  const parry = withWorldLines(voices, worldLines, () => true)[worldLines[0].speakerId];
  assert.ok(parry.lines.some((line) => line.context === WORLD_CONTEXT));
});

test("banter: story:check rejects a banter.add line that is missing or not gated on the change's flag", () => {
  const refs = { ...loadRefs("."), banterLines: new Map([["gated", { worldFlag: "world.other" }]]) };
  const chapter = [...PKG.chapters.values()].find((entry) => entry.worldChanges?.length);
  const raw = demoRaw();
  const target = raw.chapters.find((entry) => entry.chapter.id === chapter.id);
  target.chapter.worldChanges = [{ id: "wc-test", bulletin: { headline: "Test" }, effects: [{ kind: "flag.set", flag: "world.test" }, { kind: "banter.add", lines: ["gated", "missing"], flag: "world.test" }] }];
  const report = checkPackage(raw, refs);
  assert.ok(report.errors.some((line) => line.includes("\"missing\" is not in content/world-banter.json")), report.errors.join("\n"));
  assert.ok(report.errors.some((line) => line.includes("\"gated\" in content/world-banter.json must be gated")), report.errors.join("\n"));
});

test("a world. flag an authored story choice set is kept on a win, so a later case can call back to it; a loss keeps none", () => {
  const carry = { flags: ["world.callback-choice", "run.only-this-run", "arc.only-this-arc"] };
  const won = recordChapterResult(PKG, emptySaga(PKG), { arcId: "arc-parry", chapterId: "parry-1", won: true, carry });
  assert.ok(worldFlags(won.saga).has("world.callback-choice"));
  assert.ok(!worldFlags(won.saga).has("run.only-this-run"));
  assert.ok(worldFlags(parseSaga(JSON.stringify(won.saga))).has("world.callback-choice"), "it survives a reload");
  const lost = recordChapterResult(PKG, emptySaga(PKG), { arcId: "arc-parry", chapterId: "parry-1", won: false, carry });
  assert.ok(!worldFlags(lost.saga).has("world.callback-choice"));
});

test("a replay never adds a callback flag: the first clear's answer is the one later cases remember", () => {
  const first = recordChapterResult(PKG, emptySaga(PKG), { arcId: "arc-parry", chapterId: "parry-1", won: true, carry: { flags: ["world.parry-let-steve-fall"] } }).saga;
  const replay = recordChapterResult(PKG, first, { arcId: "arc-parry", chapterId: "parry-1", won: true, carry: { flags: ["world.parry-asked-steve-first"] } }).saga;
  assert.ok(worldFlags(replay).has("world.parry-let-steve-fall"));
  assert.ok(!worldFlags(replay).has("world.parry-asked-steve-first"), "two contradictory answers are never both remembered");
});
