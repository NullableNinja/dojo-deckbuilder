// Story Mode v2 M2a (framework §11), retold as cases (docs/story/rebuild-2026-12.md): Act I's arcs of one board each, the hand-off to Bento's Crossed
// Paths chapter, the arc's Gold Stars once, the Keepsake carried between chapters, elites' rewards, Quick-file at the
// package's odds for half XP, the crossroads look-ahead, gambles drawn as a wheel of the engine's own odds, the boss-odds
// previews behind a level-up, the pay printed on each way into a bout, and the save's reconciling and carry-over.
import test from "node:test";
import assert from "node:assert/strict";
import { demoEnv, demoRaw, unstagedEnv, CLASSIC } from "../helpers/story-fixtures.mjs";
import { bossPreview, createChapterRun, describe, legalActions, replay, step, BRANCH_LOOK } from "../../engine/story/chapter-run.mjs";
import { boutPrizes, fileBout } from "../../engine/story/bouts.mjs";
import { settleIous } from "../../engine/story/spaces.mjs";
import { gambleShares } from "../../engine/story/events.mjs";
import { boutOdds, oddsKey, quickFileOpen } from "../../engine/story/odds.mjs";
import { checkPackage, topologyReport } from "../../engine/story/package-check.mjs";
import { loadRefs } from "../../scripts/lib/story-package-fs.mjs";
import { indexPackage, livingDojoNodesOf } from "../../engine/story/package.mjs";
import { ARCHIVE_KEY, SAGA_KEY, V1_KEY, actsOpened, arcHandoff, chapterStamp, emptySaga, nextOnDocket, parseSaga, pendingHandoff, recordChapterResult, sagaSpine, takeHandoff } from "../../engine/story/saga.mjs";
import { autoAction } from "../../engine/story/sim.mjs";
import { arcLive } from "../../engine/story/availability.mjs";
import { absorbV1, commitSaga, finishRun, holdsLog, pickKeepsake, readSaga, reconcileSaga, runState, startChapter, startHandoff, startRun, withActions } from "../../app/story/story-store.ts";
import { boutPay, decisionOf, levelUpPreviews } from "../../app/story/story-view.ts";
import { collectBundle } from "../../app/platform/profile-bundle.ts";

const ENV = demoEnv();
const PARRY = ENV.pkg.arcs.get("arc-parry");

function memoryStorage(seed = {}) {
  const data = new Map(Object.entries(seed));
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key), key: (index) => [...data.keys()][index] ?? null, get length() { return data.size; }, data };
}

/** Plays a run with the simulator's choices until `stop(state)` holds (or the run ends); bouts are won at full HP. */
function playUntil(env, start, stop, guard = 800) {
  let state = start;
  for (let at = 0; at < guard && state.status === "active" && !stop(state); at += 1) {
    const action = state.queue[0]?.kind === "bout" ? { type: "boutResult", won: true, hpAfter: state.hp, how: "sim" } : autoAction(env, state);
    state = step(env, state, action).state;
  }
  return state;
}

/** A Saga with every chapter of an arc won, filed one by one. */
function sagaWithArcWon(env, arc, saga = emptySaga(env.pkg)) {
  let next = saga;
  const grants = [];
  for (const chapterId of arc.chapters) {
    const result = recordChapterResult(env.pkg, next, { arcId: arc.id, chapterId, won: true });
    next = result.saga;
    grants.push(...result.grants);
  }
  return { saga: next, grants };
}

test("Act I is told as cases: each arc is one playable board naming its boss, with a tube, a crossroads and spaces that act when passed", () => {
  const actOne = [...ENV.pkg.arcs.values()].filter((arc) => arc.act === "I");
  assert.deepEqual(actOne.map((arc) => arc.id).sort(), ["arc-005", "arc-006", "arc-033", "arc-bento", "arc-parry"]);
  const shapes = topologyReport(demoRaw());
  assert.ok(Object.keys(shapes).length >= 4, JSON.stringify(shapes));
  assert.ok(shapes.hand?.includes("parry-1"), "Parry's board is hand-authored");
  assert.ok(new Set(actOne.map((arc) => ENV.pkg.chapters.get(arc.chapters[0]).board.topology)).size >= 4, "Act I's cases use four board shapes");
  for (const arc of actOne) {
    assert.equal(arc.format, "case", arc.id);
    assert.equal(arc.chapters.length, 1, arc.id);
    const chapterId = arc.chapters[0];
    const chapter = ENV.pkg.chapters.get(chapterId);
    assert.ok(chapter.board, `${chapterId} has a board`);
    assert.ok(chapter.bouts.boss.opponentId, `${chapterId} names its boss`);
    assert.ok(chapter.storyStops.some((stop) => stop.scene === chapter.setPiece.scene), `${chapterId}'s set piece is a story stop`);
    const tiles = [...chapter.board.tiles.values()];
    assert.ok(tiles.some((tile) => tile.kind === "shortcut" && tile.exit), `${chapterId} has a shortcut tube`);
    assert.ok(tiles.some((tile) => tile.kind === "crossroads"), `${chapterId} has a crossroads`);
    const passing = tiles.filter((tile) => tile.passing?.length || ["start", "hazard", "witness"].includes(tile.kind)).length;
    assert.ok(passing / tiles.length >= 0.15, `${chapterId}: ${passing} of ${tiles.length} act when passed`);
    assert.ok(chapter.objective?.label, `${chapterId} has a board goal`);
  }
  const keyPath = (ENV.pkg.meta.saga.arcs).map((id) => ENV.pkg.arcs.get(id)).filter((arc) => arc?.act === "I" && arc.path === "key");
  const kinds = keyPath.map((arc) => ENV.pkg.chapters.get(arc.chapters[0]).objective.kind);
  assert.ok(kinds.every((kind, index) => !index || kind !== kinds[index - 1]), `no two key cases in a row share a goal kind: ${kinds}`);
});

test("a crossroads shows the next three spaces down each branch", () => {
  const state = playUntil(ENV, createChapterRun(ENV, { arcId: "arc-parry", chapterId: "parry-1", seed: 11 }), (now) => now.queue[0]?.kind === "branch");
  assert.equal(state.queue[0]?.kind, "branch", "the run reached a crossroads");
  const decision = decisionOf(ENV, state);
  for (const first of decision.options) {
    assert.equal(decision.ahead[first][0].id, first);
    assert.ok(decision.ahead[first].length <= BRANCH_LOOK && decision.ahead[first].length >= 2, JSON.stringify(decision.ahead[first]));
  }
});

test("an elite won with every Desk Item held and every rare perk taken queues no empty reward: the run can go on", () => {
  const state = structuredClone(createChapterRun(ENV, { arcId: "arc-parry", chapterId: "parry-1", seed: 5 }));
  state.deskItems = [...ENV.pkg.deskItems.values()].filter((item) => !item.liability).map((item) => item.id);
  state.perks.push(...[...ENV.pkg.perks.values()].filter((perk) => perk.rarity === "rare").map((perk) => perk.id));
  fileBout(ENV, state, { kind: "bout", boutKind: "elite", tile: null, attempt: 0, opponentId: "DDB-CHR-CORE-006" }, { won: true, hpAfter: state.hp, how: "hand" }, [], settleIous);
  assert.ok(!state.queue.some((pending) => pending.kind === "choice" && !pending.options.length), "no choice with nothing to choose");
  assert.ok(legalActions(ENV, state).length > 0, "something can be done");
});

/** Files a won elite on a copy of `state` and returns the rare perk its reward offers (or undefined). */
function eliteRareAfter(state) {
  const next = structuredClone(state);
  fileBout(ENV, next, { kind: "bout", boutKind: "elite", tile: null, attempt: 0, opponentId: "DDB-CHR-CORE-006" }, { won: true, hpAfter: next.hp, how: "hand" }, [], settleIous);
  return next.queue.find((pending) => pending.source === "eliteReward")?.options.find((option) => option.perk && option.rarity === "rare")?.perk;
}

test("an elite still offers a rare perk that a level-up only showed: offered is not taken (gameplay-notes b)", () => {
  const start = createChapterRun(ENV, { arcId: "arc-parry", chapterId: "parry-1", seed: 5 });
  const rares = [...ENV.pkg.perks.values()].filter((perk) => perk.rarity === "rare" && !perk.unlock).map((perk) => perk.id);
  assert.ok(rares.length >= 2, "the fixture has rare perks to offer");
  const allSeen = structuredClone(start);
  allSeen.level = 3;
  allSeen.perksOffered.push(...rares);
  assert.ok(rares.includes(eliteRareAfter(allSeen)), "every rare seen but none taken: the elite still offers one");
  const oneFresh = structuredClone(allSeen);
  oneFresh.perksOffered = rares.slice(1);
  assert.equal(eliteRareAfter(oneFresh), rares[0], "a rare never offered this chapter comes first");
  const takenButOne = structuredClone(allSeen);
  takenButOne.perks.push(...rares.slice(1));
  assert.equal(eliteRareAfter(takenButOne), rares[0], "only taken rares are ruled out");
});

test("an elite won offers two Desk Items and a rare perk; Quick-file is for routine fights at the package's odds, for half XP", () => {
  const start = createChapterRun(ENV, { arcId: "arc-parry", chapterId: "parry-1", seed: 5 });
  const won = (boutKind, how, odds) => { const state = structuredClone(start); fileBout(ENV, state, { kind: "bout", boutKind, tile: null, attempt: 0, opponentId: "DDB-CHR-CORE-006" }, { won: true, hpAfter: state.hp, how, odds }, [], settleIous); return state; };
  const elite = won("elite", "hand");
  const reward = elite.queue.find((pending) => pending.source === "eliteReward");
  assert.ok(reward, "the elite's reward is queued");
  assert.equal(reward.options.filter((option) => option.deskItem).length, 2);
  assert.equal(reward.options.filter((option) => option.rarity === "rare" && option.perk).length, 1);
  assert.throws(() => won("elite", "quick", 0.99), /Only routine fights/);
  assert.throws(() => won("fight", "quick", 0.6), /quick-filed only at 75%/);
  const byHand = won("fight", "hand");
  const quick = won("fight", "quick", 0.8);
  const { xp, quickXp } = boutPrizes(ENV, "fight");
  assert.equal(byHand.xp - start.xp, xp);
  assert.equal(quick.xp - start.xp, quickXp);
  assert.equal(quickXp, Math.floor(xp * ENV.pkg.rules.quickFile.xpShare));
  const setup = bossPreview(ENV, start);
  assert.equal(setup.kind, "boss");
  assert.equal(setup.quickFile, null, "never for the boss");
  assert.equal(quickFileOpen({ kind: "fight", quickFile: { minOdds: 0.75 } }, { win: 0.75 }), true);
  assert.equal(quickFileOpen({ kind: "fight", quickFile: { minOdds: 0.75 } }, { win: 0.74 }), false);
});

test("bout odds are measured from a fixed seed set (the setup's own seed never moves them) and keyed without the seed", () => {
  const setup = bossPreview(ENV, createChapterRun(ENV, { arcId: "arc-parry", chapterId: "parry-1", seed: 5 }));
  const seen = [];
  const play = (seeded) => { seen.push(seeded.seed); return { won: seeded.seed % 2 === 1, hpAfter: 10 }; };
  const odds = boutOdds(setup, play);
  assert.equal(oddsKey(setup), oddsKey({ ...setup, seed: 99 }));
  assert.deepEqual(boutOdds({ ...setup, seed: 99 }, play), odds);
  assert.ok(!seen.includes(setup.seed));
  assert.equal(odds.runs, 8);
});

test("a gamble's wheel is the engine's odds, and the log names the segment drawn", () => {
  const gamble = [{ label: "Heads", weight: 3, effects: [] }, { label: "Tails", weight: 1, effects: [] }];
  assert.deepEqual(gambleShares(gamble).map((entry) => entry.share), [0.75, 0.25]);
  const events = [...ENV.pkg.events.values()].filter((event) => event.options.some((option) => option.gamble));
  assert.ok(events.length >= 1, "the demo has gambles");
  let state = createChapterRun(ENV, { arcId: "arc-parry", chapterId: "parry-1", seed: 3, carry: { seenScenes: ["parry-1.open"] } });
  const event = events[0];
  const index = event.options.findIndex((option) => option.gamble);
  state = structuredClone(state);
  state.queue.push({ kind: "choice", source: "event", event: event.id, title: event.title, options: event.options });
  const { log } = step(ENV, state, { type: "choose", option: index });
  const drawn = log.find((entry) => entry.kind === "gamble");
  assert.equal(drawn.shares.length, event.options[index].gamble.length);
  assert.equal(drawn.shares[drawn.index].label, drawn.label);
});

test("a level-up previews the boss as each pick would leave it, and the bout card prints each way's pay", () => {
  const state = playUntil(ENV, createChapterRun(ENV, { arcId: "arc-parry", chapterId: "parry-1", seed: 21 }), (now) => now.queue[0]?.source === "levelUp");
  const decision = decisionOf(ENV, state);
  assert.equal(decision.kind, "levelUp");
  const previews = levelUpPreviews(ENV, state, decision.options);
  assert.equal(previews.before.kind, "boss");
  assert.ok(previews.after.filter(Boolean).length >= 2, "at least two picks preview the boss");
  const pay = boutPay({ kind: "fight", prizes: { xp: 12, quickXp: 6, receipts: 3, deskItems: 0, rarePerk: false, cards: 0 } });
  assert.equal(pay.fight, "+12 XP · +3 Receipts");
  assert.equal(pay.quick, "+6 XP · +3 Receipts");
  assert.match(boutPay({ kind: "boss", prizes: { xp: 0, quickXp: null, receipts: 0, deskItems: 0, rarePerk: false, cards: 0 } }, 2).fight, /wins the chapter · 2 Gold Stars/);
  assert.equal(boutPay({ kind: "elite", prizes: { xp: 20, quickXp: null, receipts: 5, deskItems: 2, rarePerk: true, cards: 0 } }).quick, null);
});

test("Arc 1 complete pays its Gold Stars once and hands off to Bento's Crossed Paths chapter with the perspective switch", () => {
  const before = sagaSpine(ENV.pkg, emptySaga(ENV.pkg));
  assert.deepEqual(before.slice(0, 2).map((arc) => [arc.id, arc.open]), [["arc-parry", true], ["arc-bento", false]]);
  assert.deepEqual(before.filter((arc) => arc.open).map((arc) => arc.id), ["arc-parry"], "Parry's arc is the way in");
  assert.deepEqual(before[0].chapters.map((chapter) => chapter.open), [true], "a case is one chapter, open from the start");
  assert.equal(arcHandoff(ENV.pkg, emptySaga(ENV.pkg), "arc-parry"), null);
  const { saga, grants } = sagaWithArcWon(ENV, PARRY);
  const arcGrants = grants.filter((grant) => grant.key.startsWith("saga:arc:"));
  assert.equal(arcGrants.length, 1);
  assert.deepEqual(arcGrants[0].rewards, [{ kind: "forgeMaterial", id: "gold-star", amount: 6, for: PARRY.protagonistId }]);
  const again = recordChapterResult(ENV.pkg, saga, { arcId: "arc-parry", chapterId: "parry-1", won: true });
  assert.deepEqual(again.grants, [], "a replay pays nothing");
  const spine = sagaSpine(ENV.pkg, saga);
  assert.equal(spine[0].complete, true);
  assert.equal(spine[1].open, true);
  const handoff = arcHandoff(ENV.pkg, saga, "arc-parry");
  assert.equal(handoff.chapterId, "bento-1");
  assert.equal(handoff.stamp, "Crossed Paths");
  const taken = takeHandoff(ENV.pkg, saga, "arc-parry");
  assert.equal(chapterStamp(taken.saga, "bento-1"), "Crossed Paths");
  assert.equal(takeHandoff(ENV.pkg, taken.saga, "arc-parry").saga.stamps.length, 1, "the stamp is filed once");
  const started = startHandoff(ENV, saga, "arc-parry", 77);
  assert.equal(started.run.arcId, "arc-bento");
  const state = runState(ENV, started.run);
  assert.equal(state.protagonistId, ENV.pkg.arcs.get("arc-bento").protagonistId, "every bout of the new arc is fought as Bento");
  assert.deepEqual(decisionOf(ENV, state), { kind: "scene", scene: "bento-1.crossed", vs: false, halt: false, intro: true });
  const after = step(ENV, state, { type: "sceneDone", picks: [] }).state;
  assert.equal(decisionOf(ENV, after).kind, "roll", "the board opens after the switch");
  assert.equal(replay(ENV, createChapterRun(ENV, { arcId: "arc-bento", chapterId: "bento-1", seed: 77, carry: started.run.carry }), [{ type: "sceneDone", picks: [] }]).peg, after.peg);
});

test("a hand-off with no stamp still counts as taken once: its switch plays on the first start only, and a save keeps it", () => {
  const raw = demoRaw();
  delete raw.arcs.find((arc) => arc.id === "arc-parry").next[0].stamp;
  const env = { ...ENV, pkg: indexPackage(raw) };
  const { saga } = sagaWithArcWon(env, env.pkg.arcs.get("arc-parry"));
  const first = startChapter(env, saga, "arc-bento", "bento-1", 101);
  assert.equal(first.run.carry.introScene, "bento-1.crossed", "the first start plays the switch");
  const reloaded = parseSaga(JSON.stringify({ ...first, run: null }));
  assert.equal(pendingHandoff(env.pkg, reloaded, "arc-bento", "bento-1"), null, "the hand-off is taken");
  assert.equal(startChapter(env, reloaded, "arc-bento", "bento-1", 102).run.carry.introScene ?? null, null, "a retry goes straight to the board");
  assert.equal(chapterStamp(reloaded, "bento-1"), null, "no stamp to show");
});

test("leaving or reloading the arc complete screen still opens Bento's chapter with the perspective switch, once", () => {
  const { saga } = sagaWithArcWon(ENV, PARRY);
  assert.equal(pendingHandoff(ENV.pkg, saga, "arc-bento", "bento-1"), "arc-parry");
  assert.equal(pendingHandoff(ENV.pkg, saga, "arc-parry", "parry-1"), null, "a chapter no hand-off leads to");
  const fromSpine = startChapter(ENV, saga, "arc-bento", "bento-1", 77);
  assert.equal(fromSpine.run.carry.introScene, "bento-1.crossed", "the switch plays before the first roll");
  assert.equal(chapterStamp(fromSpine, "bento-1"), "Crossed Paths", "the stamp is filed");
  assert.equal(decisionOf(ENV, runState(ENV, fromSpine.run)).intro, true);
  assert.equal(pendingHandoff(ENV.pkg, fromSpine, "arc-bento", "bento-1"), null, "taken once");
  const retry = startChapter(ENV, { ...fromSpine, run: null }, "arc-bento", "bento-1", 78);
  assert.equal(retry.run.carry.introScene, undefined, "a second try starts on the board");
  assert.equal(retry.stamps.length, 1);
});

test("a stale tab's log never overwrites the run another tab moved on (SM2-254)", () => {
  const store = memoryStorage();
  commitSaga((saga) => startRun(ENV, saga, "arc-parry", "parry-1", 9), store);
  const start = runState(ENV, readSaga(store).run);
  let state = start;
  const actions = [];
  for (let at = 0; at < 4; at += 1) { const action = autoAction(ENV, state); actions.push(action); state = step(ENV, state, action).state; }
  const ahead = commitSaga((saga) => withActions(saga, actions, state), store);
  assert.ok(holdsLog(ahead, actions), "the tab that is ahead writes");
  const staleAction = autoAction(ENV, start);
  const stale = commitSaga((saga) => withActions(saga, [staleAction], step(ENV, start, staleAction).state), store);
  assert.equal(holdsLog(stale, [staleAction]), false, "the stale tab's write is refused");
  assert.deepEqual(readSaga(store).run.actions, actions, "the newer log survives");
  commitSaga((saga) => startRun(ENV, saga, "arc-bento", "bento-1", 5), store);
  const other = commitSaga((saga) => withActions(saga, actions, state), store);
  assert.equal(other.run.chapterId, "bento-1");
  assert.deepEqual(other.run.actions, [], "a log from another chapter is never written onto this one");
});

test("Gold Stars pay once across a package that renames its chapters", () => {
  const { saga } = sagaWithArcWon(ENV, PARRY);
  const raw = demoRaw();
  for (const entry of raw.chapters) if (entry.chapter.id === "parry-1") entry.chapter.id = "parry-1-recut";
  const arc = raw.arcs.find((entry) => entry.id === "arc-parry");
  arc.chapters = arc.chapters.map((id) => (id === "parry-1" ? "parry-1-recut" : id));
  raw.package.renamed = { "parry-1": "parry-1-recut" };
  const swapped = { pkg: indexPackage(raw), catalog: ENV.catalog };
  const moved = reconcileSaga(swapped, { ...saga, run: null });
  assert.equal(moved.arcs["arc-parry"].chapters["parry-1-recut"].won, true);
  assert.deepEqual(recordChapterResult(swapped.pkg, moved, { arcId: "arc-parry", chapterId: "parry-1-recut", won: true }).grants, [], "the canon key already paid");
});

test("a won chapter offers a Keepsake and a card to carry, and the arc's next chapter starts with them", () => {
  // An arc of several chapters (Act II is not yet told as cases, and is coming soon): an Act III arc's first two, staging off.
  const ENV = unstagedEnv();
  const store = memoryStorage();
  let saga = startRun(ENV, readSaga(store), CLASSIC.arcId, CLASSIC.chapters[0], 9);
  const state = playUntil(ENV, runState(ENV, saga.run), () => false, 2000);
  assert.equal(state.status, "won", `the sim wins ${CLASSIC.chapters[0]} with every bout won`);
  const finished = finishRun(ENV, { ...saga, run: { ...saga.run } }, state);
  const offer = finished.saga.arcs[CLASSIC.arcId].offer;
  assert.ok(offer.deskItems.length + offer.cards.length > 0, JSON.stringify(offer));
  saga = pickKeepsake(finished.saga, CLASSIC.arcId, { keepsake: offer.deskItems[0] ?? null, card: offer.cards[0] ?? null });
  const next = startRun(ENV, saga, CLASSIC.arcId, CLASSIC.chapters[1], 4);
  const run = runState(ENV, next.run);
  if (offer.deskItems[0]) assert.ok(run.deskItems.includes(offer.deskItems[0]), "the Keepsake is on the desk");
  if (offer.cards[0]) assert.ok(run.deck.added.includes(offer.cards[0]), "the kept card is in the deck");
  assert.equal(pickKeepsake(finished.saga, CLASSIC.arcId, { keepsake: "not-offered", card: null }).arcs[CLASSIC.arcId].keepsake, null, "only what was offered");
});

test("a run the package no longer replays closes as Case reassigned; a v1 save's finds are merged into the archive", () => {
  const saga = startRun(ENV, emptySaga(ENV.pkg), "arc-parry", "parry-1", 9);
  const broken = { ...saga, run: { ...saga.run, actions: [{ type: "choose", option: 42 }] } };
  const reassigned = reconcileSaga(ENV, broken);
  assert.equal(reassigned.run, null);
  assert.equal(reassigned.receipts.at(-1).kind, "case-reassigned");
  assert.equal(reconcileSaga(ENV, saga), saga, "a run that replays is left alone");
  const v1 = { story: { corkboard: ["pin-1"], nightBook: { flags: [], seenScenes: [], outtakes: [], tally: {} } } };
  const living = { version: 1, campaigns: { "DDB-CHR-CORE-001": { nodes: livingDojoNodesOf(ENV.pkg.chapters.get("parry-1")) } }, seenPostCredits: [] };
  const store = memoryStorage({ [V1_KEY]: JSON.stringify(v1), "paper-fu:paper-fu-living-dojo-v1": JSON.stringify(living), [ARCHIVE_KEY]: JSON.stringify({ corkboard: ["pin-v2"] }) });
  const migrated = absorbV1(ENV, readSaga(store), store);
  assert.equal(migrated.arcs["arc-parry"].chapters["parry-1"].won, true, "v1's chapter won carries over");
  assert.deepEqual(JSON.parse(store.getItem(ARCHIVE_KEY)).corkboard.sort(), ["pin-1", "pin-v2"], "a v2 find survives an old tab's v1 write");
});

test("the Saga's keys travel in the save bundle (export, import and sync use it)", () => {
  const store = memoryStorage({ [SAGA_KEY]: "{}", [ARCHIVE_KEY]: "{}", "unrelated": "x" });
  const bundle = collectBundle(store);
  assert.ok(Object.keys(bundle.keys).includes(SAGA_KEY.split(":").at(-1)));
  assert.ok(Object.keys(bundle.keys).includes(ARCHIVE_KEY.split(":").at(-1)));
});

test("the hand-off scene is validated against the chapter it opens", () => {
  assert.ok(legalActions(ENV, createChapterRun(ENV, { arcId: "arc-bento", chapterId: "bento-1", seed: 1, carry: { introScene: "bento-1.crossed" } })).some((action) => action.type === "sceneDone"));
  assert.equal(describe(ENV, createChapterRun(ENV, { arcId: "arc-bento", chapterId: "bento-1", seed: 1 })).pending, null, "a replay from the arc screen starts on the board");
});

test("an old save that won Parry's first three chapters (not the fourth) opens the rest of Act I once Act I is told as cases", () => {
  // The Classic-era shape (Codex review on #111): parry-1..3 won, parry-4 never, so the arc was saved as not complete.
  const old = { ...emptySaga(ENV.pkg), revision: 3, arcs: { "arc-parry": { chapters: { "parry-1": { won: true, bestReceipt: null }, "parry-2": { won: true, bestReceipt: null }, "parry-3": { won: true, bestReceipt: null } }, complete: false, keepsake: null, card: null, flags: ["arc.parry-stands-back"] } } };
  const loaded = reconcileSaga(ENV, old);
  assert.deepEqual(Object.keys(loaded.arcs["arc-parry"].chapters), ["parry-1"], "chapters the arc no longer holds are dropped");
  assert.equal(loaded.arcs["arc-parry"].complete, true, "completion is read against the arc's current chapters");
  assert.deepEqual(loaded.arcs["arc-parry"].flags, ["arc.parry-stands-back"], "everything else the arc held is kept");
  const open = new Map(sagaSpine(ENV.pkg, loaded).map((arc) => [arc.id, arc.open]));
  assert.ok(open.get("arc-006") && open.get("arc-bento"), "Carl's and Bento's cases open");
  assert.notEqual(nextOnDocket(ENV.pkg, loaded).kind, "caught-up");
  assert.equal(reconcileSaga(ENV, loaded), loaded, "a save already in line is returned as it is");
});

test("a case's opening stop marked atStart plays before the first roll on a first try, and a retry that saw it starts on the board", () => {
  const chapter = ENV.pkg.chapters.get("parry-1");
  const opening = chapter.storyStops.find((stop) => stop.atStart);
  assert.equal(opening?.scene, "parry-1.open", "the cold open is Parry's opening stop");
  const first = createChapterRun(ENV, { arcId: "arc-parry", chapterId: "parry-1", seed: 7 });
  assert.equal(first.queue[0]?.kind, "scene");
  assert.equal(first.queue[0]?.scene, "parry-1.open", "nothing is dealt before the cold open");
  const retry = createChapterRun(ENV, { arcId: "arc-parry", chapterId: "parry-1", seed: 8, carry: { seenScenes: ["parry-1.open"] } });
  assert.equal(retry.queue.length, 0, "a retry that already saw it rolls straight away");
});

test("the text budget (S1-15): every Act I case's stop shows four boxes or fewer plus its choice, and story:check holds new ones to it", () => {
  assert.deepEqual(checkPackage(demoRaw(), loadRefs(".")).errors.filter((line) => line.includes("storyStops.")), []);
  const raw = demoRaw();
  const carl = raw.chapters.find((entry) => entry.chapter.id === "ch-006-1");
  const open = carl.script.scenes["ch-006-1.open"].beats;
  open.splice(1, 0, { id: "x1", kind: "action", text: "A fifth box." });
  const errors = checkPackage(raw, loadRefs(".")).errors.filter((line) => line.includes("storyStops."));
  assert.equal(errors.length, 1);
  assert.match(errors[0], /"ch-006-1\.open" shows 5/);
  // Lines that answer world flags excluding each other count once: a run sees one of them.
  const steve = demoRaw().chapters.find((entry) => entry.chapter.id === "ch-033-1").script.scenes["ch-033-1.mid"].beats;
  assert.equal(steve.filter((beat) => beat.when).length, 2);
});

test("Act II's key line hands off case by case into Act III, and never into a case still coming soon", () => {
  const PKG = demoEnv().pkg;
  const win = (saga, arcId, chapterId) => recordChapterResult(PKG, saga, { arcId, chapterId, won: true }).saga;
  const actOne = [["arc-parry", "parry-1"], ["arc-bento", "bento-1"], ["arc-006", "ch-006-1"], ["arc-033", "ch-033-1"], ["arc-005", "ch-005-1"]]
    .reduce((saga, [arcId, chapterId]) => win(saga, arcId, chapterId), emptySaga(PKG));
  const daveyFiled = win(actOne, "arc-040", "ch-040-1");
  assert.equal(arcHandoff(PKG, daveyFiled, "arc-040")?.arcId, "arc-007", "Davey's case hands off to C-07's");
  const c07Filed = win(daveyFiled, "arc-007", "ch-007-1");
  assert.equal(arcHandoff(PKG, c07Filed, "arc-007")?.arcId, "arc-036", "C-07's case hands off to the Rebooter's");
  const rebooterFiled = win(c07Filed, "arc-036", "ch-036-1");
  assert.equal(arcHandoff(PKG, rebooterFiled, "arc-036")?.arcId, "arc-026", "the Rebooter's case hands off to Clip's");
  const clipFiled = win(rebooterFiled, "arc-026", "ch-026-1");
  assert.equal(arcHandoff(PKG, clipFiled, "arc-026")?.arcId, "arc-002", "Clip's case hands off to the Baron's, Act III's first case");
  const bobbyFiled = win(clipFiled, "arc-031", "ch-031-1");
  assert.equal(arcHandoff(PKG, bobbyFiled, "arc-031")?.arcId, "arc-037", "Bobby's side case points at the next unplayed side case (RT2-6)");
  assert.deepEqual(actsOpened(PKG, rebooterFiled, clipFiled), [{ act: "III", arcs: 5, comingSoon: false }], "Clip's case closes Act II and opens Act III on the Baron's case and the live side cases");
  const baronFiled = win(clipFiled, "arc-002", "ch-002-1");
  assert.equal(arcHandoff(PKG, baronFiled, "arc-002")?.arcId, "arc-028", "the Baron's case hands off to Pete's");
  const peteFiled = win(baronFiled, "arc-028", "ch-028-1");
  assert.equal(arcHandoff(PKG, peteFiled, "arc-028")?.arcId, "arc-039", "Pete's case hands off to Val's");
  const valFiled = win(peteFiled, "arc-039", "ch-039-1");
  assert.equal(arcHandoff(PKG, valFiled, "arc-039")?.arcId, "arc-025", "Val's case hands off to Miss Direction's");
  const missDirectionFiled = win(valFiled, "arc-025", "ch-025-1");
  assert.equal(arcHandoff(PKG, missDirectionFiled, "arc-025")?.arcId, "arc-015", "Miss Direction's case closes Act III's key line and hands off to Panda's, Act IV's first case");
  assert.deepEqual(actsOpened(PKG, valFiled, missDirectionFiled), [{ act: "IV", arcs: 5, comingSoon: false }], "it opens Act IV on Panda's case and its four side cases");
  const pandaFiled = win(missDirectionFiled, "arc-015", "ch-015-1");
  assert.equal(arcHandoff(PKG, pandaFiled, "arc-015")?.arcId, "arc-034", "Panda's case hands off to the Belt Collector's");
  const collectorFiled = win(pandaFiled, "arc-034", "ch-034-1");
  assert.equal(arcHandoff(PKG, collectorFiled, "arc-034")?.arcId, "arc-021", "the Belt Collector's case closes Act IV's key line and hands off to Lin's, Act V's first case");
  assert.deepEqual(actsOpened(PKG, pandaFiled, collectorFiled).map(({ act, comingSoon }) => ({ act, comingSoon })), [{ act: "V", comingSoon: false }], "it opens Act V");
  const linFiled = win(collectorFiled, "arc-021", "ch-021-1");
  assert.equal(arcHandoff(PKG, linFiled, "arc-021")?.arcId, "arc-004", "Lin's case hands off to Boo-Fu's");
  const booFiled = win(linFiled, "arc-004", "ch-004-1");
  assert.equal(arcHandoff(PKG, booFiled, "arc-004")?.arcId, "arc-003", "Boo-Fu's case hands off to the Monk's");
  const monkFiled = win(booFiled, "arc-003", "ch-003-1");
  assert.equal(arcHandoff(PKG, monkFiled, "arc-003")?.arcId, "arc-016", "the Monk's case hands off to Ink Fist's");
  const inkFiled = win(monkFiled, "arc-016", "ch-016-1");
  assert.equal(arcHandoff(PKG, inkFiled, "arc-016")?.arcId, "arc-010", "Ink Fist's case hands off to Doodle's");
  const doodleFiled = win(inkFiled, "arc-010", "ch-010-1");
  assert.equal(arcHandoff(PKG, doodleFiled, "arc-010")?.arcId, "arc-038", "Doodle's case hands off to Tia's");
  const tiaFiled = win(doodleFiled, "arc-038", "ch-038-1");
  assert.equal(arcHandoff(PKG, tiaFiled, "arc-038")?.arcId, "arc-027", "Tia's case closes Act V's key line and points at its side cases, Paper Crane's first");
  assert.deepEqual(actsOpened(PKG, doodleFiled, tiaFiled).map(({ act, comingSoon }) => ({ act, comingSoon })), [{ act: "VI", comingSoon: true }], "it opens Act VI, coming soon");
});

test("RT2-6 / AT3-6: each side case points at the next side case of its act still unplayed, and at nothing once all are filed", () => {
  const PKG = demoEnv().pkg;
  const win = (saga, arcId) => recordChapterResult(PKG, saga, { arcId, chapterId: PKG.arcs.get(arcId).chapters[0], won: true }).saga;
  const keyLine = ["arc-parry", "arc-bento", "arc-006", "arc-033", "arc-005", "arc-040", "arc-007", "arc-036", "arc-026"].reduce(win, emptySaga(PKG));
  for (const ring of [["arc-031", "arc-037", "arc-012", "arc-019", "arc-018"], ["arc-009", "arc-041", "arc-013", "arc-024"]]) {
    for (const [at, arcId] of ring.entries()) {
      const next = ring[(at + 1) % ring.length];
      const handoff = arcHandoff(PKG, win(keyLine, arcId), arcId);
      assert.equal(handoff?.arcId, next, `${arcId} points at ${next}`);
      assert.equal(handoff.tease, PKG.arcs.get(next).tease, "the teaser is the case's own tease");
      const skipped = win(win(keyLine, next), arcId);
      assert.equal(arcHandoff(PKG, skipped, arcId)?.arcId, ring[(at + 2) % ring.length], `a filed ${next} is skipped`);
    }
    const allFiled = ring.reduce(win, keyLine);
    for (const arcId of ring) assert.equal(arcHandoff(PKG, allFiled, arcId), null, `${arcId} points at nothing once the act's side cases are all filed`);
  }
});

test("S6-6: Act V's two side cases point at each other, and at nothing once both are filed", () => {
  const PKG = demoEnv().pkg;
  const win = (saga, arcId) => recordChapterResult(PKG, saga, { arcId, chapterId: PKG.arcs.get(arcId).chapters[0], won: true }).saga;
  const actFour = ["arc-parry", "arc-bento", "arc-006", "arc-033", "arc-005", "arc-040", "arc-007", "arc-036", "arc-026", "arc-002", "arc-028", "arc-039", "arc-025", "arc-015", "arc-034"].reduce(win, emptySaga(PKG));
  assert.ok(arcLive(PKG, "arc-027") && arcLive(PKG, "arc-022"), "both are live");
  assert.equal(arcHandoff(PKG, win(actFour, "arc-027"), "arc-027")?.arcId, "arc-022", "Paper Crane's case points at Margo's");
  assert.equal(arcHandoff(PKG, win(actFour, "arc-022"), "arc-022")?.arcId, "arc-027", "Margo's case points at Paper Crane's");
  const both = win(win(actFour, "arc-027"), "arc-022");
  assert.equal(arcHandoff(PKG, both, "arc-022"), null);
  assert.equal(arcHandoff(PKG, both, "arc-027"), null);
});

test("retention: every Act I case names the next lead when it completes, and the last one opens Act II", () => {
  const PKG = demoEnv().pkg;
  const arcOf = (chapterId) => [...PKG.arcs.values()].find((arc) => arc.chapters.includes(chapterId)).id;
  const win = (saga, chapterId) => recordChapterResult(PKG, saga, { arcId: arcOf(chapterId), chapterId, won: true }).saga;
   // Karen's case hands off into Act II's first live case (Davey's), never into one still coming soon.
  const line = [["parry-1", "arc-bento"], ["bento-1", "arc-006"], ["ch-006-1", "arc-033"], ["ch-033-1", "arc-005"], ["ch-005-1", "arc-040"]];
  let saga = emptySaga(PKG);
  for (const [chapterId, nextArc] of line) {
    const before = saga;
    saga = win(saga, chapterId);
    assert.equal(arcHandoff(PKG, saga, arcOf(chapterId))?.arcId ?? null, nextArc, `${chapterId} hands off to ${nextArc}`);
    if (nextArc) assert.ok(arcHandoff(PKG, saga, arcOf(chapterId)).tease, "with a teaser (the next arc's own tease)");
    const opened = actsOpened(PKG, before, saga);
    if (chapterId === "ch-005-1") {
      assert.equal(opened.length, 1);
      assert.equal(opened[0].act, "II");
      assert.equal(opened[0].comingSoon, false, "Act II is live");
      assert.equal(opened[0].arcs, 6, "only the Act II cases that are live and open count: Davey's and the five side cases (Bobby, the squirrels, Broski, Knuckleton, Karatesaurus)");
      const unstaged = actsOpened(unstagedEnv().pkg, before, saga)[0];
      assert.ok(unstaged.arcs >= 5, "with staging off, Act II's gate opens all its arcs");
    } else assert.deepEqual(opened, [], `${chapterId} opens no new act`);
  }
  const later = unstagedEnv().pkg;
  assert.equal(arcHandoff(later, saga, "arc-005")?.arcId, "arc-040", "with staging off too, Karen hands off to Davey first");
  const carlFirst = win(win(win(emptySaga(PKG), "parry-1"), "ch-006-1"), "bento-1");
  assert.equal(arcHandoff(PKG, carlFirst, "arc-bento"), null, "Bento's hand-off to Carl is not offered once Carl's case is complete");
});
