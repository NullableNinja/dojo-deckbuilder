// The Classic boards (Story Mode v1) are retired (owner, Dec 12): their screens, run and tests are gone. What a player
// earned there is kept: chapters won stay won (the Living Dojo save) and reach Story Mode's arcs on every load, the
// confidential records they opened stay open, v1's finds go on the Arc Ledger's Classic shelf (the story archive), the
// v1 save itself is never changed, and every old address lands on Story Mode's board.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { demoEnv } from "../helpers/story-fixtures.mjs";
import { ARCHIVE_KEY, SAGA_KEY, V1_BACKUP_KEY, V1_KEY, carryFor, emptySaga, recordChapterResult } from "../../engine/story/saga.mjs";
import { boutChapter } from "../../app/story/story-chapter.ts";
import { absorbV1, readSaga } from "../../app/story/story-store.ts";
import { parseRoute, serializeRoute } from "../../app/shell/routing.ts";
import { CAMPAIGNS } from "../../app/story/classic-story-data.ts";
import { campaignDone, parseLivingSave, recordOpen } from "../../app/career/living-dojo.ts";
import { SAVE_RECORDS } from "../../app/platform/save-manifest.ts";

const ENV = demoEnv();
const LIVING_KEY = "paper-fu:paper-fu-living-dojo-v1";
const CAREER_KEY = "paper-fu:paper-fu-career-v1";
const STAMP = "2026-11-20T10:00:00Z";

function memoryStorage(seed = {}) {
  const map = new Map(Object.entries(seed));
  return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key), key: (index) => [...map.keys()][index] ?? null, get length() { return map.size; } };
}

/** A veteran's device as the Classic boards left it: three acts filed, a run on in Act IV, Night Book reading, chapters
 * won for Parry (all three of her Living Dojo chapters), Bento (one) and a fighter Story Mode has no arc for yet. */
function veteranDevice({ sagaWritten }) {
  const other = CAMPAIGNS.find((campaign) => !["DDB-CHR-CORE-001", "DDB-CHR-CORE-023"].includes(campaign.id));
  const campaigns = {
    "DDB-CHR-CORE-001": { nodes: ["001-chapter-1", "001-chapter-2", "001-chapter-3"], completedAt: STAMP, startedAt: STAMP },
    "DDB-CHR-CORE-023": { nodes: ["023-chapter-1"], completedAt: "", startedAt: STAMP },
    [other.id]: { nodes: other.chapters.map((chapter) => chapter.nodeId), completedAt: STAMP, startedAt: STAMP },
  };
  const v1 = {
    version: 1, plan: 1, settings: { path: "full", length: "standard" },
    story: {
      corkboard: ["clue-stapler", "torn-page-3"], recordAdded: [1, 2], actsFiled: ["I", "II", "III"], rulingsFiled: [1], witnessesHelped: ["w-1"],
      pagesFiled: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-023", other.id], retries: { "DDB-CHR-CORE-001": 2 },
      nightBook: { flags: ["borrowed-pen"], seenScenes: ["DDB-CHR-CORE-001:opening"], outtakes: [], tally: { "borrowed-pen": 3 } }, gratitude: ["w-1"],
      finale: { presented: {}, bossWon: false, codaSeen: false },
    },
    run: { version: 1, plan: 1, status: "active", act: "IV", page: "DDB-CHR-CORE-015", seed: 99, deskItems: ["desk-lamp"], hp: 20, maxHp: 30 },
  };
  // A Saga already in use: Parry's case won (with its best run), a retry note on Bento's.
  const saga = emptySaga(ENV.pkg);
  saga.revision = 5;
  saga.arcs = {
    "arc-parry": { chapters: { "parry-1": { won: true, bestReceipt: { score: 9 } } }, complete: true, keepsake: null, card: null, flags: ["met-bento"] },
    "arc-bento": { chapters: { "bento-1": { won: false, retry: { hp: 3 } } }, complete: false, keepsake: null, card: null, flags: [] },
  };
  const career = JSON.stringify({ checksum: 1, data: { merit: 48000 } });
  return {
    other,
    store: memoryStorage({
      [V1_KEY]: JSON.stringify(v1), [LIVING_KEY]: JSON.stringify({ version: 1, campaigns, seenPostCredits: [] }), [CAREER_KEY]: career,
      ...(sagaWritten ? { [SAGA_KEY]: JSON.stringify(saga) } : {}),
    }),
  };
}

test("a veteran's Classic wins reach Story Mode's arcs, keeping what the Saga already held, once and for good", () => {
  const { store, other } = veteranDevice({ sagaWritten: true });
  const before = { v1: store.getItem(V1_KEY), career: store.getItem(CAREER_KEY), living: store.getItem(LIVING_KEY) };
  const saga = absorbV1(ENV, readSaga(store), store);
  assert.equal(store.getItem(V1_BACKUP_KEY), before.v1, "the v1 record is copied aside before the first carry");
  const parry = saga.arcs["arc-parry"];
  assert.equal(parry.chapters["parry-1"].won, true);
  assert.deepEqual(parry.chapters["parry-1"].bestReceipt, { score: 9 }, "the Saga's own best run is kept");
  assert.equal(parry.chapters["parry-1"].fromV1, undefined, "a chapter won in the Saga stays its own");
  assert.deepEqual(parry.flags, ["met-bento"]);
  // A case is a fighter's whole testimony: one Living Dojo chapter of Bento's three does not win it.
  assert.equal(saga.arcs["arc-bento"].chapters["bento-1"].won, false, "a case with campaign chapters still to win stays open");
  assert.deepEqual(saga.arcs["arc-bento"].chapters["bento-1"].retry, { hp: 3 }, "what else a chapter held is kept");
  // A Classic win counts as a chapter finish (decision 301): a run of it carries it won, so its boss bout is a replay
  // (the replay share of Merit), and it pays no Gold Stars now or when it is won again.
  const otherArc = [...ENV.pkg.arcs.values()].find((arc) => arc.protagonistId === other.id);
  const otherChapter = otherArc.chapters.at(-1);
  assert.ok(otherArc.chapters.every((id) => saga.arcs[otherArc.id].chapters[id].won), "every Living Dojo chapter won is won");
  assert.equal(saga.arcs[otherArc.id].chapters[otherChapter].fromV1, true);
  assert.ok(carryFor(ENV.pkg, saga, otherArc.id).chaptersWon.includes(otherChapter));
  assert.deepEqual(boutChapter({ kind: "boss", chapterId: otherChapter, chapterWon: true }), { chapter: otherChapter, finishes: true, finishedBefore: 1 });
  assert.deepEqual(recordChapterResult(ENV.pkg, saga, { arcId: otherArc.id, chapterId: otherChapter, won: true }).grants.filter((grant) => grant.key.startsWith("saga:chapter:")), [], "no chapter Gold Stars for a Classic win");
  // Idempotent: a second load changes nothing.
  assert.equal(absorbV1(ENV, saga, store), saga);
  // v1's finds are on the Classic shelf; the v1 save, the Living Dojo and the career (Merit) are untouched.
  const archive = JSON.parse(store.getItem(ARCHIVE_KEY));
  assert.deepEqual(archive.actsFiled, ["I", "II", "III"]);
  assert.deepEqual(archive.nightBook.tally, { "borrowed-pen": 3 });
  assert.ok(archive.pagesFiled.includes("DDB-CHR-CORE-001") && archive.corkboard.includes("clue-stapler"));
  assert.deepEqual({ v1: store.getItem(V1_KEY), career: store.getItem(CAREER_KEY), living: store.getItem(LIVING_KEY) }, before);
});

test("a veteran opening Story Mode for the first time gets the same wins, the Classic run closed with its Desk Items", () => {
  const { store } = veteranDevice({ sagaWritten: false });
  const saga = absorbV1(ENV, readSaga(store), store);
  assert.equal(saga.arcs["arc-parry"].chapters["parry-1"].won, true, "Parry's three Living Dojo chapters win her case");
  assert.equal(saga.run, null);
  assert.equal(saga.receipts.at(-1).kind, "case-closed-early");
  assert.deepEqual(saga.keepsakeOffer, ["desk-lamp"]);
  assert.ok(saga.archiveShelf.some((shelf) => shelf.act === "I" && shelf.filed), "the Arc Ledger's Classic shelf shows the filed acts");
  assert.deepEqual(absorbV1(ENV, saga, store), saga, "and a later load changes nothing");
});

test("chapters won on the Classic boards keep the confidential records they opened", () => {
  const { store, other } = veteranDevice({ sagaWritten: true });
  const living = parseLivingSave(store.getItem(LIVING_KEY));
  for (const id of ["DDB-CHR-CORE-001", other.id]) {
    assert.ok(campaignDone(living, id), id);
    assert.equal(recordOpen({ classification: "confidential", unlock: { kind: "campaign_completed", fighterId: id } }, id, { completed: (fighter) => campaignDone(living, fighter), mastered: () => false }), true);
  }
  assert.equal(campaignDone(living, "DDB-CHR-CORE-023"), false);
});

test("every Classic address lands on Story Mode's board (the picker when no run is on), and nothing writes one", () => {
  for (const hash of ["#campaigns/story/classic", "#campaigns/story/ii", "#campaigns/story/VI", "#campaigns/story/hearing", "#campaigns/story/night-book", "#campaigns/DDB-CHR-CORE-001"]) {
    assert.deepEqual(parseRoute(hash), { page: "campaigns", story: { view: "board" } }, hash);
  }
  assert.deepEqual(parseRoute("#campaigns"), { page: "campaigns", story: {} });
  assert.deepEqual(parseRoute("#campaigns/story"), { page: "campaigns", story: {} });
  assert.deepEqual(parseRoute("#campaigns/story/ledger"), { page: "campaigns", story: { view: "ledger" } });
  assert.equal(serializeRoute(parseRoute("#campaigns/story/ii")), "#campaigns/story/board");
  const app = readdirSync("app", { recursive: true }).filter((file) => /\.(tsx?|css)$/.test(file)).map((file) => [file, readFileSync(`app/${file}`, "utf8")]);
  for (const [file, source] of app) {
    assert.doesNotMatch(source, /view: "(classic|hearing|night-book)"|story-mode-(page|status|store|verdict)|story-runner|"\.\/story-mode"/, `${file} names a retired Classic screen or module`);
  }
});

test("the v1 save stays in the save bundle: Story Mode still reads it to carry a device's Classic progress in", () => {
  assert.ok(SAVE_RECORDS.some((record) => V1_KEY.endsWith(`:${record.name}`)), "paper-fu-story-mode-v1 is a save record");
});
