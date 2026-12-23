// The Saga save, shape v2 (framework §8.3): carry-over from a v1 Story Mode save (chapters won, the Corkboard, the
// Night Book, confidential records, the finale, a run in progress), the archive's union-merge with an old tab's
// writes, and chapter results that grant Gold Stars once, keyed by canon.
import test from "node:test";
import assert from "node:assert/strict";
import { ARCHIVE_KEY, SAGA_KEY, SAGA_VERSION, V1_KEY, alignArcs, arcGrantKey, carryChapterWins, canWrite, carryFor, chapterGrantKey, emptyArchive, emptySaga, mergeArchive, migrateV1, parseSaga, recordChapterResult } from "../../engine/story/saga.mjs";
import { createChapterRun } from "../../engine/story/chapter-run.mjs";
import { consolationFor } from "../../engine/story/consolation.mjs";
import { indexPackage } from "../../engine/story/package.mjs";
import { loadV1Campaigns } from "../../scripts/lib/story-package-fs.mjs";
import { demoEnv, demoRaw, CLASSIC } from "../helpers/story-fixtures.mjs";

const PKG = indexPackage(demoRaw());
const CAMPAIGNS = loadV1Campaigns(".");

/** A v1 save deep into Act III, mid-run, with finds in every permanent collection. */
const V1_SAVE = {
  version: 1, plan: 1, settings: { path: "key", length: "standard" },
  story: {
    corkboard: ["key-mustard-receipt", "torn-wx19-s4"], recordAdded: [1, 2], actsFiled: ["I", "II"], rulingsFiled: [1, 2], witnessesHelped: ["DDB-CHR-CORE-014"],
    pagesFiled: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-023", "DDB-CHR-CORE-006"], retries: { "DDB-CHR-CORE-001": 2 },
    nightBook: { flags: ["borrowed-pen", "one-hp-win"], seenScenes: ["001-chapter-1:preMatch", "se-cold-open"], outtakes: ["outtake-1"], tally: { "borrowed-pen": 3 } }, gratitude: ["DDB-CHR-CORE-033"],
    finale: { presented: { "claim-deferrals": 3 }, bossWon: false, codaSeen: false },
  },
  run: { version: 1, status: "active", page: CLASSIC.fighterId, act: "III", seed: 991, deskItems: ["desk-orange-lid", "desk-borrowed-pen"] },
};
const WON = ["001-chapter-1", "001-chapter-2", "001-chapter-3", "023-chapter-1", `${CLASSIC.number}-chapter-1`];

test("the v2 keys sit beside v1's, which v2 only reads", () => {
  assert.equal(V1_KEY, "paper-fu:paper-fu-story-mode-v1", "the retired Classic boards' save, read once to migrate");
  assert.notEqual(SAGA_KEY, V1_KEY);
  assert.notEqual(ARCHIVE_KEY, V1_KEY);
});

test("a v1 save carries over: chapters won, the archive shelf, scenes read, and the run in progress closed with a receipt", () => {
  const { saga, archive } = migrateV1(PKG, V1_SAVE, { wonNodes: WON, campaigns: CAMPAIGNS });
  assert.equal(saga.version, SAGA_VERSION);
  assert.deepEqual(Object.keys(saga.arcs["arc-parry"].chapters), ["parry-1"], "Parry's three v1 chapters win her case");
  assert.equal(saga.arcs["arc-parry"].complete, true);
  assert.equal(saga.arcs["arc-bento"], undefined, "one of Bento's three v1 chapters does not win his case");
  assert.deepEqual(saga.credits, [], "no Gold Stars retroactively (owner question Q3)");
  assert.deepEqual(saga.grants, { "saga:arc:DDB-CHR-CORE-001:arc-parry": true }, "the carried case's arc is booked, never paid");
  assert.deepEqual(archive.corkboard, V1_SAVE.story.corkboard);
  assert.deepEqual(archive.recordAdded, [1, 2]);
  assert.deepEqual(archive.nightBook.tally, { "borrowed-pen": 3 });
  assert.deepEqual(archive.finale.presented, { "claim-deferrals": 3 });
  const shelf = Object.fromEntries(saga.archiveShelf.map((entry) => [entry.act, entry]));
  assert.ok(shelf.II.filed);
  // Every fighter's chapters are Saga arcs now (scripts/story/story-classic-plan.mjs): a v1 player deep in Act III sees their
  // progress on day one, on the arc itself rather than on the shelf.
  assert.ok(saga.arcs[CLASSIC.arcId].chapters[CLASSIC.chapters[0]].won);
  assert.ok(saga.archiveShelf.every((entry) => !(entry.chaptersWon ?? []).includes(`${CLASSIC.number}-chapter-1`)));
  assert.ok(saga.seen.scenes.includes("parry-1.open"), "a scene read in v1 stays read");
  assert.equal(saga.receipts[0].kind, "case-closed-early");
  assert.deepEqual(saga.keepsakeOffer, ["desk-orange-lid", "desk-borrowed-pen"]);
});

test("empty, corrupt and finished v1 saves migrate without throwing", () => {
  for (const v1 of [null, {}, { version: 1, story: "nonsense" }, { ...V1_SAVE, run: null }, { ...V1_SAVE, run: { status: "filed" } }]) {
    const { saga, archive } = migrateV1(PKG, v1, { wonNodes: [], campaigns: CAMPAIGNS });
    assert.equal(saga.receipts.length, 0);
    assert.ok(Array.isArray(archive.corkboard));
  }
});

test("the archive union-merges an old tab's v1 writes on every load and never loses a find", () => {
  const { archive } = migrateV1(PKG, V1_SAVE, { wonNodes: WON, campaigns: CAMPAIGNS });
  const withV2Find = { ...archive, corkboard: [...archive.corkboard, "v2-find"] };
  const oldTab = structuredClone(V1_SAVE);
  oldTab.story.corkboard.push("old-tab-find");
  oldTab.story.finale.bossWon = true;
  oldTab.story.nightBook.tally["borrowed-pen"] = 2;
  const merged = mergeArchive(withV2Find, oldTab);
  assert.ok(merged.corkboard.includes("v2-find") && merged.corkboard.includes("old-tab-find"));
  assert.equal(merged.finale.bossWon, true);
  assert.equal(merged.nightBook.tally["borrowed-pen"], 3, "tallies merge by max");
  assert.deepEqual(mergeArchive(emptyArchive(), null), emptyArchive());
});

test("Saga saves parse field by field; corrupt or other-version saves read as empty; stale writes are refused", () => {
  const { saga } = migrateV1(PKG, V1_SAVE, { wonNodes: WON, campaigns: CAMPAIGNS });
  assert.deepEqual(parseSaga(JSON.stringify(saga)), saga);
  assert.deepEqual(parseSaga("{not json"), emptySaga());
  assert.deepEqual(parseSaga(JSON.stringify({ ...saga, version: 1 })), emptySaga());
  assert.equal(canWrite({ revision: 4 }, { revision: 5 }), true);
  assert.equal(canWrite({ revision: 5 }, { revision: 5 }), false);
});

test("a chapter's first clear pays Gold Stars once, keyed by canon; finishing the arc pays the arc's bundle once", () => {
  let saga = emptySaga(PKG);
  const grants = [];
  for (const chapterId of [CLASSIC.chapters[0], CLASSIC.chapters[0], CLASSIC.chapters[1], CLASSIC.chapters[2], CLASSIC.chapters[3]]) {
    const result = recordChapterResult(PKG, saga, { arcId: CLASSIC.arcId, chapterId, won: true, receipt: { chapterId } });
    saga = result.saga;
    grants.push(...result.grants);
  }
  assert.deepEqual(grants.map((grant) => grant.key), [...[1, 2, 3].map((at) => `saga:chapter:${CLASSIC.number}-chapter-${at}`), `saga:chapter:${CLASSIC.fighterId}:${CLASSIC.number}-ending`, `saga:arc:${CLASSIC.fighterId}:${CLASSIC.arcId}`]);
  for (const grant of grants) for (const reward of grant.rewards) {
    assert.equal(reward.kind, "forgeMaterial");
    assert.equal(reward.id, "gold-star");
    assert.equal(reward.for, CLASSIC.fighterId, "credited to the protagonist, even on a Story loan");
  }
  const arcBundle = PKG.arcs.get(CLASSIC.arcId).rewards.onComplete[0].amount;
  assert.equal(grants.reduce((sum, grant) => sum + grant.rewards[0].amount, 0), 2 + 2 + 2 + 2 + arcBundle);
  assert.ok(saga.arcs[CLASSIC.arcId].complete);
  assert.equal(recordChapterResult(PKG, saga, { arcId: CLASSIC.arcId, chapterId: CLASSIC.chapters[1], won: true }).grants.length, 0, "a replay never pays twice");
  assert.equal(chapterGrantKey(PKG, "parry-1"), "saga:chapter:001-chapter-1");
  assert.equal(arcGrantKey(PKG, "arc-parry"), "saga:arc:DDB-CHR-CORE-001:arc-parry");
  // A case is its arc: its first clear pays the chapter's Gold Stars and the arc's bundle together, once.
  const solved = recordChapterResult(PKG, emptySaga(PKG), { arcId: "arc-parry", chapterId: "parry-1", won: true });
  assert.deepEqual(solved.grants.map((grant) => grant.key), ["saga:chapter:001-chapter-1", "saga:arc:DDB-CHR-CORE-001:arc-parry"]);
  assert.deepEqual(recordChapterResult(PKG, solved.saga, { arcId: "arc-parry", chapterId: "parry-1", won: true }).grants, []);
});

test("a migrated chapter is not paid again by a package that keys it the same way, and a loss pays nothing", () => {
  const { saga } = migrateV1(PKG, V1_SAVE, { wonNodes: WON, campaigns: CAMPAIGNS });
  const granted = { ...saga, grants: { ...saga.grants, "saga:chapter:001-chapter-1": true } };
  assert.equal(recordChapterResult(PKG, granted, { arcId: "arc-parry", chapterId: "parry-1", won: true }).grants.length, 0, "neither the chapter nor the arc pays again");
  assert.equal(recordChapterResult(PKG, emptySaga(PKG), { arcId: "arc-bento", chapterId: "bento-1", won: false }).grants.length, 0);
});

test("what an arc carries into its next chapter: arc flags, drawn events, the Keepsake and the kept card", () => {
  const env = demoEnv();
  const { saga } = recordChapterResult(PKG, emptySaga(PKG), { arcId: CLASSIC.arcId, chapterId: CLASSIC.chapters[0], won: true, carry: { flags: ["arc.carried-first", "run.temporary"], arcDrawn: ["g01-laminator-warm"], keepsake: "desk-orange-lid", card: "DDB-KAT-CORE-001" } });
  const carry = carryFor(PKG, saga, CLASSIC.arcId);
  assert.deepEqual(carry.arcFlags, ["arc.carried-first"]);
  const run = createChapterRun(env, { arcId: CLASSIC.arcId, chapterId: CLASSIC.chapters[1], seed: 5, carry });
  assert.ok(run.flags.includes("arc.carried-first"));
  assert.ok(run.arcDrawn.includes("g01-laminator-warm"));
  assert.deepEqual(run.deskItems, ["desk-orange-lid"]);
  assert.equal(run.maxHp, PKG.rules.startingHp + 3);
  assert.deepEqual(run.deck.added, ["DDB-KAT-CORE-001"]);
  assert.ok(carry.chaptersWon.includes(CLASSIC.chapters[0]));
});

test("a lost run is never wasted: its consolation becomes a head start, a Torn Page and shards toward a Gold Star", () => {
  const env = demoEnv();
  const lost = { ...createChapterRun(env, { arcId: CLASSIC.arcId, chapterId: CLASSIC.chapters[1], seed: 3 }), xp: 30, bouts: [{ kind: "boss", won: false }] };
  const consolation = consolationFor(env, lost);
  assert.deepEqual(consolation, { run: `${lost.seed}:${lost.actions}`, xp: 7, spareUniforms: 1, shard: { material: "gold-star", amount: 1 }, tornPage: PKG.chapters.get(CLASSIC.chapters[1]).consolation.tornPage });
  const tryNumber = (n) => ({ ...consolation, run: `try-${n}` });
  let saga = emptySaga(PKG);
  const grants = [];
  for (const [n, chapterId] of [CLASSIC.chapters[1], CLASSIC.chapters[1], CLASSIC.chapters[1], CLASSIC.chapters[2]].entries()) {
    const result = recordChapterResult(PKG, saga, { arcId: CLASSIC.arcId, chapterId, won: false, consolation: tryNumber(n) });
    saga = result.saga;
    grants.push(...result.grants);
  }
  assert.equal(saga.arcs[CLASSIC.arcId].chapters[CLASSIC.chapters[1]].shards, 2, "at most two shards from one chapter's losses");
  assert.deepEqual(grants.map((grant) => grant.key), [`saga:shards:${CLASSIC.fighterId}:gold-star:1`], "three shards pay one Gold Star, once");
  assert.deepEqual(grants[0].rewards, [{ kind: "forgeMaterial", id: "gold-star", amount: 1, for: CLASSIC.fighterId }]);
  assert.deepEqual(saga.tornPages, [consolation.tornPage.id]);
  assert.equal(parseSaga(JSON.stringify(saga)).shards[`${CLASSIC.fighterId}:gold-star`].paid, 1, "shards survive a reload");

  const carry = carryFor(PKG, saga, CLASSIC.arcId, [], CLASSIC.chapters[1]);
  assert.deepEqual(carry.retry, { xp: 7, spareUniforms: 1 });
  const retry = createChapterRun(env, { arcId: CLASSIC.arcId, chapterId: CLASSIC.chapters[1], seed: 4, carry });
  assert.equal(retry.headStart, 7);
  assert.equal(retry.xp, 7);
  assert.equal(retry.level, 1, "the head start can level up at once");
  assert.equal(retry.queue[0].source, "levelUp");
  assert.equal(retry.tokens.spareUniform, PKG.rules.spareUniforms + 1);

  const cleared = recordChapterResult(PKG, saga, { arcId: CLASSIC.arcId, chapterId: CLASSIC.chapters[1], won: true }).saga;
  assert.equal(carryFor(PKG, cleared, CLASSIC.arcId, [], CLASSIC.chapters[1]).retry, null, "a win clears the head start");
  const afterClear = recordChapterResult(PKG, cleared, { arcId: CLASSIC.arcId, chapterId: CLASSIC.chapters[1], won: false, consolation: tryNumber(9) }).saga;
  assert.equal(afterClear.arcs[CLASSIC.arcId].chapters[CLASSIC.chapters[1]].shards, 2, "a cleared chapter pays no more shards");
});

test("one lost run pays its consolation once: filing it again (a reload) adds no shard", () => {
  const env = demoEnv();
  const lost = { ...createChapterRun(env, { arcId: "arc-parry", chapterId: "parry-1", seed: 11 }), xp: 12, actions: 40 };
  const receipt = { chapterId: "parry-1", consolation: consolationFor(env, lost) };
  const once = recordChapterResult(PKG, emptySaga(PKG), { arcId: "arc-parry", chapterId: "parry-1", won: false, receipt }).saga;
  const twice = recordChapterResult(PKG, once, { arcId: "arc-parry", chapterId: "parry-1", won: false, receipt }).saga;
  assert.equal(twice.arcs["arc-parry"].chapters["parry-1"].shards, 1);
  assert.deepEqual(twice.shards, once.shards);
  assert.deepEqual(carryFor(PKG, twice, "arc-parry", [], "parry-1").retry, carryFor(PKG, once, "arc-parry", [], "parry-1").retry);
  const nextTry = { ...lost, seed: 12 };
  const third = recordChapterResult(PKG, twice, { arcId: "arc-parry", chapterId: "parry-1", won: false, consolation: consolationFor(env, nextTry) }).saga;
  assert.equal(third.arcs["arc-parry"].chapters["parry-1"].shards, 2, "a new try is a new run");
});

test("a head start is a share of the XP that try earned, never of the head start it began with", () => {
  const env = demoEnv();
  const carried = createChapterRun(env, { arcId: "arc-parry", chapterId: "parry-1", seed: 5, carry: { retry: { xp: 8, spareUniforms: 0 } } });
  assert.equal(carried.headStart, 8);
  assert.equal(consolationFor(env, { ...carried, xp: 8 + 20 }).xp, 5, "a quarter of the 20 earned");
  assert.equal(consolationFor(env, carried).xp, 1, "a try that earned nothing still keeps 1");
});

// A carried-over case (one chapter for a fighter's whole testimony) completes its arc without paying (owner question Q3),
// so its first replay must not pay the arc's bundle either: each carry-over path takes the arc's grant key.
test("a case carried over from v1, the Living Dojo or an older save pays no arc Gold Stars on its first replay", () => {
  const nodes = ["001-chapter-1", "001-chapter-2", "001-chapter-3"];
  const replay = (saga) => recordChapterResult(PKG, saga, { arcId: "arc-parry", chapterId: "parry-1", won: true }).grants;
  const { saga: fromV1 } = migrateV1(PKG, V1_SAVE, { wonNodes: nodes, campaigns: CAMPAIGNS });
  assert.ok(fromV1.arcs["arc-parry"].complete);
  assert.deepEqual(replay(fromV1), [], "v1");
  const living = carryChapterWins(PKG, emptySaga(PKG), nodes);
  assert.ok(living.arcs["arc-parry"].complete);
  assert.deepEqual(replay(living), [], "Living Dojo");
  const older = { ...emptySaga(PKG), grants: { "saga:chapter:001-chapter-1": true }, arcs: { "arc-parry": { chapters: { "parry-1": { won: true, bestReceipt: null }, "parry-2": { won: true, bestReceipt: null } }, complete: false, keepsake: null, card: null, flags: [] } } };
  const aligned = alignArcs(PKG, older);
  assert.ok(aligned.arcs["arc-parry"].complete);
  assert.deepEqual(replay(aligned), [], "an older save read against the current chapters");
  assert.equal(alignArcs(PKG, aligned), aligned, "idempotent");
});

test("a case lost often enough still pays one Gold Star from its shards (its cap is one star's worth, not a chapter's)", () => {
  const env = demoEnv();
  const lost = { ...createChapterRun(env, { arcId: "arc-parry", chapterId: "parry-1", seed: 3 }), xp: 30, bouts: [{ kind: "boss", won: false }] };
  const consolation = consolationFor(env, lost);
  let saga = emptySaga(PKG);
  const grants = [];
  for (const n of [1, 2, 3, 4, 5]) {
    const result = recordChapterResult(PKG, saga, { arcId: "arc-parry", chapterId: "parry-1", won: false, consolation: { ...consolation, run: `try-${n}` } });
    saga = result.saga;
    grants.push(...result.grants);
  }
  assert.deepEqual(grants.map((grant) => grant.key), ["saga:shards:DDB-CHR-CORE-001:gold-star:1"], "three losses pay one Gold Star, and no more");
  assert.equal(saga.arcs["arc-parry"].chapters["parry-1"].shards, PKG.rules.consolation.shardsPerStar);
});
