// Story Mode v2 after M2a (framework §11, M2b and M3): what is left of the M2a ledger rows, phone polish and the
// connected Saga. Each block names the ledger rows it checks.
import test from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import assert from "node:assert/strict";
import { demoEnv, demoRaw, CLASSIC } from "../helpers/story-fixtures.mjs";
import { checkPackage } from "../../engine/story/package-check.mjs";
import { indexPackage, livingDojoNodesOf } from "../../engine/story/package.mjs";
import { LINE_LIMIT, withContinuations } from "../../engine/story/lines.mjs";
import { carryFor, emptySaga, recordChapterResult } from "../../engine/story/saga.mjs";
import { storyStopWaiting } from "../../engine/story/board.mjs";
import { loadRefs } from "../../scripts/lib/story-package-fs.mjs";
import { createChapterRun, describe, step, winPreview } from "../../engine/story/chapter-run.mjs";
import { runDeck } from "../../engine/story/run-state.mjs";
import { spaceInfo } from "../../engine/story/spaces.mjs";
import { bandFailures, simulateMany } from "../../engine/story/sim.mjs";
import { SPACE_KINDS } from "../../engine/story/board.mjs";
import { fileChapterWin } from "../../app/story/story-store.ts";
import { reelBeats } from "../../app/mat/bout-reel.ts";
import { deckRows, namedPrizes, spaceRows, starterDeckOf } from "../../app/story/story-view.ts";

const ENV = demoEnv();
const names = { fighter: (id) => `fighter:${id}`, card: (id) => `card:${id}` };
const playableChapters = () => [...ENV.pkg.chapters.values()].filter((chapter) => chapter.board);
const runOf = (chapter, seed = 7) => {
  const arc = [...ENV.pkg.arcs.values()].find((entry) => entry.chapters.includes(chapter.id));
  return createChapterRun(ENV, { arcId: arc.id, chapterId: chapter.id, seed });
};

// SM2-046, SM2-124: every space opens the same info sheet, with what it does on landing.
test("every space on every demo board has an info sheet that says what landing there does", () => {
  const seen = new Set();
  for (const chapter of playableChapters()) {
    // The first event space as a lap leaves it, a Carbon challenge (no board draws one; a lap mutation makes them).
    const plain = runOf(chapter);
    const event = [...chapter.board.tiles.values()].find((tile) => tile.kind === "event");
    const state = { ...plain, tiles: { [event.id]: { kind: "carbon", changedOnLap: 1 } } };
    for (const space of describe(ENV, state).spaces) {
      const info = spaceInfo(ENV, state, space.id);
      assert.equal(info.kind, space.kind);
      const rows = spaceRows(info, names);
      const land = rows.find((row) => row.heading === "Land here");
      assert.ok(land && land.lines.length > 0 && land.lines.every((line) => line.length > 0), `${chapter.id}/${space.id} (${space.kind}) has no landing line`);
      assert.ok(rows.some((row) => row.heading === "So far"));
      seen.add(space.kind);
    }
  }
  for (const kind of SPACE_KINDS) assert.ok(seen.has(kind), `no demo board shows a ${kind} space`);
});

test("reading a space's info never changes the run", () => {
  for (const chapter of playableChapters()) {
    const state = runOf(chapter, 11);
    const before = JSON.stringify(state);
    for (const space of describe(ENV, state).spaces) spaceInfo(ENV, state, space.id);
    assert.equal(JSON.stringify(state), before);
  }
});

test("a space's sheet names passing effects, exact landings and the goal from the board's data", () => {
  let passing = 0, exact = 0, goal = 0, pinned = 0;
  for (const chapter of playableChapters()) {
    const state = runOf(chapter);
    for (const tile of chapter.board.tiles.values()) {
      const rows = spaceRows(spaceInfo(ENV, state, tile.id), names);
      const headings = rows.map((row) => row.heading);
      if ((tile.passing ?? []).length || ["hazard", "witness"].includes(tile.kind)) { passing += 1; assert.ok(headings.includes("Pass by"), `${tile.id} passing`); }
      if (tile.exact) { exact += 1; assert.ok(headings.includes("Exact landing"), `${tile.id} exact`); }
      if (tile.objective) { goal += 1; assert.ok(headings.includes("Goal"), `${tile.id} goal`); }
      if (tile.kind === "bout" && tile.bout?.opponentId) { pinned += 1; assert.match(rows[0].lines.join(" "), new RegExp(`fighter:${tile.bout.opponentId}`)); }
    }
  }
  assert.ok(passing > 0 && exact > 0 && goal > 0 && pinned > 0, `passing ${passing}, exact ${exact}, goal ${goal}, pinned ${pinned}`);
});

// SM2-127, SM2-165: the bout card names what a win pays and lists both decks.
const withBout = (state, boutKind) => ({ ...structuredClone(state), queue: [{ kind: "bout", boutKind, tile: null, attempt: 0, opponentId: "DDB-CHR-CORE-006" }, ...state.queue] });

test("the bout card names an elite's prize exactly as a win deals it", () => {
  for (const seed of [3, 5, 9, 21]) {
    const state = withBout(runOf(ENV.pkg.chapters.get("parry-1"), seed), "elite");
    const named = winPreview(ENV, state);
    const after = step(ENV, state, { type: "boutResult", won: true, hpAfter: state.hp, how: "hand" }).state;
    const reward = after.queue.find((pending) => pending.source === "eliteReward");
    assert.deepEqual(named.deskItems, reward.options.filter((option) => option.deskItem).map((option) => option.deskItem));
    assert.deepEqual(named.perks, reward.options.filter((option) => option.perk).map((option) => option.perk));
    assert.equal(named.deskItems.length, 2);
    assert.match(namedPrizes(ENV, named, names), / or .*\(rare perk\)$/);
  }
  const fight = withBout(runOf(ENV.pkg.chapters.get("parry-1")), "fight");
  assert.equal(namedPrizes(ENV, winPreview(ENV, fight), names), null, "a routine fight names no pick");
});

test("a bout's setup lists both decks: the run's deck and the opponent's starter deck", () => {
  const start = runOf(ENV.pkg.chapters.get("parry-1"));
  const state = withBout({ ...start, deck: { added: ["DDB-ATK-CORE-001"], removed: [start.deck.removed[0] ?? "DDB-STA-CORE-001"] } }, "fight");
  const bout = describe(ENV, state).bout;
  assert.deepEqual(bout.decks[0], runDeck(ENV, state));
  assert.deepEqual(bout.decks[1], starterDeckOf(ENV));
  assert.equal(bout.decks[0].length, starterDeckOf(ENV).length, "one added, one removed");
  const rows = deckRows(bout.decks[0], ["DDB-ATK-CORE-001"]);
  assert.equal(rows[0].cardId, "DDB-ATK-CORE-001", "an added card leads");
  assert.ok(rows[0].added);
  const theirs = deckRows(bout.decks[1]);
  assert.ok(theirs.every((row, at) => at === 0 || theirs[at - 1].copies <= row.copies), "the rarest cards first");
  assert.equal(theirs.reduce((sum, row) => sum + row.copies, 0), bout.decks[1].length);
});

// SM2-113: art references are checked: a pose the sprite packs do not have is an error, missing art a warning.
test("a scene's pose must be one the sprite packs know", () => {
  const refs = loadRefs(".");
  assert.ok(refs.poses.has("ready-stance") && refs.poses.has("taunt"), "both pose lists are read");
  const raw = demoRaw();
  assert.deepEqual(checkPackage(raw, refs).errors, []);
  const chapter = Object.values(raw.chapters)[0];
  const [sceneId, scene] = Object.entries(chapter.script.scenes)[0];
  scene.beats[0].pose = "strike-hihg";
  scene.cast[0].pose = "victory";
  scene.cast[1].pose = "dancing";
  const errors = checkPackage(raw, refs).errors.filter((line) => /sprite pose/.test(line));
  assert.equal(errors.length, 2, errors.join("\n"));
  assert.ok(errors.some((line) => line.includes(`scenes.${sceneId}.beats[0].pose`) && line.includes('"strike-high"')));
  assert.ok(errors.some((line) => line.includes("cast[1].pose")));
});

// SM2-070: four rarity tiers, and no lap without something uncommon or better (or a chain's payoff).
test("every lap of every demo chapter deals something uncommon or better", () => {
  for (const chapter of playableChapters()) {
    const arc = [...ENV.pkg.arcs.values()].find((entry) => entry.chapters.includes(chapter.id));
    const summary = simulateMany(ENV, { arcId: arc.id, chapterId: chapter.id }, 60);
    assert.equal(summary.plainLaps, 0, `${chapter.id}: ${summary.plainLaps} of ${summary.lapsPlayed} laps`);
    assert.deepEqual(bandFailures(summary).filter((line) => /uncommon/.test(line)), []);
  }
});

// SM2-155: a lost chapter keeps the story you saw: the retry's story stops already seen do not halt the peg again.
test("a retry after a loss does not re-lock the story stops already seen, unless the stop asks a choice", () => {
  const chapter = ENV.pkg.chapters.get(CLASSIC.chapters[1]);
  const stops = chapter.storyStops.map((stop) => stop.scene);
  const seen = stops.slice(0, 2);
  let saga = emptySaga(ENV.pkg);
  saga = recordChapterResult(ENV.pkg, saga, { arcId: CLASSIC.arcId, chapterId: CLASSIC.chapters[1], won: false, consolation: { run: "t1", xp: 3, spareUniforms: 1 }, carry: { scenes: seen } }).saga;
  const carry = carryFor(ENV.pkg, saga, CLASSIC.arcId, [], CLASSIC.chapters[1]);
  const asks = (scene) => (chapter.script.scenes[scene]?.beats ?? []).some((beat) => beat.kind === "choice");
  assert.deepEqual(carry.seenScenes ?? [], seen.filter((scene) => !asks(scene)));
  assert.ok(carry.seenScenes?.length, "at least one seen stop is kept");
  const retry = createChapterRun(ENV, { arcId: CLASSIC.arcId, chapterId: CLASSIC.chapters[1], seed: 4, carry });
  const tiles = [...chapter.board.tiles.values()].filter((tile) => tile.kind === "story" && tile.scene);
  for (const tile of tiles) {
    const kept = (carry.seenScenes ?? []).includes(tile.scene);
    const opens = (chapter.storyStops.find((stop) => stop.scene === tile.scene)?.opensOnLap ?? 1) <= 1;
    if (kept) assert.equal(storyStopWaiting(ENV, retry, tile.id), false, `${tile.scene} was seen`);
    else if (opens) assert.equal(storyStopWaiting(ENV, retry, tile.id), true, `${tile.scene} was not seen`);
  }
  const fresh = carryFor(ENV.pkg, emptySaga(ENV.pkg), CLASSIC.arcId, [], CLASSIC.chapters[1]);
  assert.equal(fresh.seenScenes, undefined, "a first try keeps nothing");
});

// SM2-243: speech lines fit a 360 px phone: an over-long line plays as continuation beats.
test("an over-long speech line plays as continuation beats that keep its speaker and voice", () => {
  const long = "First, the ladle. Then the second ladle, which nobody ordered. Then a third ladle, because the form had a box for it and the box was empty. Steve signed for all three.";
  const beats = withContinuations([{ id: "b1", kind: "line", speaker: "PARRY", pose: "thinking", text: long }, { id: "b2", kind: "choice", prompt: "x".repeat(200), options: [] }]);
  const pieces = beats.filter((beat) => beat.kind === "line");
  assert.ok(pieces.length >= 2);
  assert.ok(pieces.every((beat) => beat.text.length <= LINE_LIMIT && beat.speaker === "PARRY" && beat.pose === "thinking"));
  assert.equal(pieces.map((beat) => beat.text).join(" "), long);
  assert.deepEqual(pieces.map((beat) => beat.id), ["b1", ...pieces.slice(1).map((_, index) => `b1~${index + 2}`)]);
  assert.ok(pieces.slice(1).every((beat) => beat.continues));
  assert.equal(beats.at(-1).kind, "choice", "a choice is never split");
  const raw = demoRaw();
  const chapter = Object.values(raw.chapters)[0];
  const [sceneId, scene] = Object.entries(chapter.script.scenes)[0];
  scene.beats[0] = { ...scene.beats[0], text: long };
  const pkg = indexPackage(raw);
  const played = pkg.chapters.get(chapter.chapter.id).script.scenes[sceneId].beats;
  assert.ok(played.every((beat) => !beat.text || beat.text.length <= LINE_LIMIT), "the loader splits it");
  assert.deepEqual(checkPackage(raw, loadRefs(".")).errors, [], "a long line is a warning, not an error");
});

// SM2-146: a watched or quick-filed boss counts as won: the Living Dojo chapter and the first-completion foil file once.
test("winning an arc's chapters files the Living Dojo campaign and pays the lead's foil once, however each was won", () => {
  const arc = ENV.pkg.arcs.get("arc-parry");
  const filed = new Map();
  const foils = new Set();
  const nodesOf = () => arc.chapters.flatMap((id) => livingDojoNodesOf(ENV.pkg.chapters.get(id)));
  const done = (id) => (filed.get(id)?.size ?? 0) >= nodesOf().length;
  // The campaign filing as app/career/campaign-rewards.ts does it: the chapter, then the foil on the first completion.
  const deps = (id, node) => {
    const wasDone = done(id);
    filed.set(id, new Set([...(filed.get(id) ?? []), node]));
    const first = !wasDone && done(id);
    return { foil: first && (foils.has(id) ? false : (foils.add(id), true)) };
  };
  const results = arc.chapters.map((chapterId) => fileChapterWin(ENV, { arcId: arc.id, chapterId }, deps));
  const withNode = arc.chapters.filter((id) => livingDojoNodesOf(ENV.pkg.chapters.get(id)).length);
  assert.ok(withNode.length > 0);
  assert.equal(results.filter(Boolean).length, 1, "one foil for the campaign's first completion");
  assert.equal(results[arc.chapters.indexOf(withNode.at(-1))], arc.protagonistId);
  assert.equal(fileChapterWin(ENV, { arcId: arc.id, chapterId: withNode.at(-1) }, deps), null, "a replayed win pays no second foil");
  assert.equal(foils.size, 1);
});

// SM2-132: a watched bout's reel carries the status strip's facts on every beat; reels without them are unchanged.
test("a watched bout's reel carries the bout's status on each beat", () => {
  const status = (n) => ({ belts: ["White", "Gold"], stripes: [n, 0], momentum: null, momentumCap: null, location: "Break room", hands: [5, 5 - n] });
  const events = [{ type: "attack", round: 1, attacker: 0, damage: 3, card: "x" }, { type: "attack", round: 2, attacker: 1, damage: 2, card: "y" }];
  const beats = reelBeats({ events, snapshots: [{ events: 1, hp: [25, 15], status: status(1) }, { events: 2, hp: [23, 15], status: status(2) }], start: [25, 18], winner: 0, reason: "knockout" });
  assert.deepEqual(beats.map((beat) => beat.status?.hands[1]), [4, 3, 3]);
  const plain = reelBeats({ events, snapshots: [{ events: 2, hp: [23, 15] }], start: [25, 18], winner: 0, reason: "knockout" });
  assert.ok(plain.every((beat) => !("status" in beat)), "a reel without status is as before");
});

// SM2-038: Story Mode's HP bars are ink, ember when low; green stays the guard colour.
test("no Story Mode v2 style borrows the guard or health green", () => {
  const files = readdirSync("app/story").filter((name) => /^story-.*\.css$|^story\.css$/.test(name));
  assert.ok(files.length > 0);
  for (const name of files) assert.doesNotMatch(readFileSync(`app/story/${name}`, "utf8"), /--pf-health-high|--pf-guard|--green|#(?:2e7d32|3a7d44|4caf50)\b/i, name);
});

// Cut-over: Story Mode v2 deals the Second Printing. Its catalog (starter deck, Market, Equipment) is read by data rule
// from the Second Printing game data its bouts are played with, so every card a run can deal is a Second Printing card.
test("Story Mode v2 deals the Second Printing: its catalog and its bout table", async () => {
  const { loadGameData } = await import("../../engine/rules-loader.mjs");
  const { createSecondPrintingData } = await import("../../engine/game.mjs");
  const { storyCatalog } = await import("../../engine/story/catalog.mjs");
  const { loadCatalog, loadSecondPrintingData } = await import("../../scripts/lib/story-package-fs.mjs");
  const { editionFor } = await import("../../app/play/edition-policy.ts");
  const { editionOf, withEdition } = await import("../../app/play/editions.ts");
  const pack = JSON.parse(readFileSync("content/editions/second-printing/runtime.json", "utf8"));
  const statuses = JSON.parse(readFileSync("content/editions/second-printing/statuses.json", "utf8"));
  // The data the browser builds (EngineSession.secondPrintingData over the same JSON): the Node twin builds the same catalog.
  const data = createSecondPrintingData(await loadGameData(), { cards: pack.cards, programs: pack.programs, statuses, learnedCombos: pack.learnedCombos });
  const catalog = loadCatalog(".");
  assert.deepEqual(catalog, storyCatalog(data), "scripts/lib/story-package-fs.mjs loadCatalog is app/story/story-package.ts sagaCatalog's twin");
  assert.equal(loadSecondPrintingData(".").edition, "second-printing");
  // Every card the catalog can deal is a Second Printing card: the rewritten starters, the Market's, its Equipment.
  for (const id of [...catalog.starterDeck, ...catalog.pools.market, ...catalog.pools.equipment]) assert.equal(data.byId.get(id)?.edition, "second-printing", `${id} is dealt from the Second Printing`);
  assert.ok(catalog.pools.market.every((id) => ["Technique Deck", "Item Deck"].includes(data.byId.get(id).deck) && !catalog.starterDeck.includes(id)), "the Market's decks, never a starter");
  assert.ok(catalog.pools.equipment.length && catalog.pools.equipment.every((id) => ["Weapon", "Gear", "Defense Equipment"].includes(data.byId.get(id).subtype)));
  // The app reads that data and that table; no saga screen reads the First Printing catalog.
  // The board reads both from the build-time index (vite.config.ts virtual:saga-cards), built from that same game data.
  assert.match(readFileSync("app/story/story-package.ts", "utf8"), /sagaCatalog = \(\)[^\n]*sagaCardIndex\.catalog/);
  assert.match(readFileSync("app/story/story-assets.ts", "utf8"), /sagaCardIndex\.cards/);
  assert.match(readFileSync("vite.config.ts", "utf8"), /storyCardIndex\(loadSecondPrintingData\(root\)\)/);
  for (const file of readdirSync("app/story").filter((name) => name.startsWith("story-"))) {
    const source = readFileSync(`app/story/${file}`, "utf8");
    assert.doesNotMatch(source, /from "\.\/data\/cards\.json"/, `${file} never reads the First Printing catalog`);
    assert.doesNotMatch(source.replace(/^\s*(\/\/|\*|\/\*\*).*$/gm, ""), /[">][^"<]*\b(First|Second) Printing\b/, `${file} shows no printing words`);
  }
  assert.equal(editionFor("saga"), "second-printing");
  assert.match(readFileSync("app/story/story-table.ts", "utf8"), /withEdition\(\{[^}]*\}, editionFor\(SAGA_EVENT\)\)/);
  assert.equal(editionOf({ mode: "quick-duel", table: withEdition({ tempo: true, locations: true, balancedMarket: true, houseRules: [] }, editionFor("saga")) }), "second-printing", "the mat, Watch, Quick-file and the odds play that table");
});

test("a Story run saved before the move replays on the Second Printing catalog, and a kept card it no longer deals is dropped", async () => {
  const { loadPackage, loadSecondPrintingData } = await import("../../scripts/lib/story-package-fs.mjs");
  const { simulateChapter } = await import("../../engine/story/sim.mjs");
  const { runState } = await import("../../app/story/story-store.ts");
  const data = loadSecondPrintingData(".");
  const env = { pkg: indexPackage(loadPackage("act-one-invoices", ".")), catalog: ENV.catalog };
  // The First Printing catalog a run was dealt from before (the old loader), by the same data rule.
  const firstCards = JSON.parse(readFileSync("app/data/cards.json", "utf8")).cards;
  const firstMarket = firstCards.filter((card) => card.deck === "Technique Deck" || card.deck === "Item Deck");
  const older = { pkg: env.pkg, catalog: { starterDeck: env.catalog.starterDeck, pools: { market: firstMarket.map((card) => card.catalogId), equipment: firstMarket.filter((card) => ["Weapon", "Gear", "Defense Equipment"].includes(card.subtype)).map((card) => card.catalogId) } } };
  let replayed = 0;
  for (const arc of env.pkg.arcs.values()) for (const chapterId of arc.chapters.filter((id) => env.pkg.chapters.get(id)?.board)) {
    for (const seed of [3, 11]) {
      const { actions } = simulateChapter(older, { arcId: arc.id, chapterId, seed });
      const half = actions.slice(0, Math.floor(actions.length / 2));
      const state = runState(env, { arcId: arc.id, chapterId, seed, actions: half, carry: {}, snapshot: null, bout: null });
      if (!state) continue; // closes as "Case reassigned" (app/story/story-store.ts reconcileSaga), never a crash
      replayed += 1;
      const dealt = [...runDeck(env, state), ...Object.values(state.boutNext.you).flat(), ...state.queue.flatMap((pending) => (pending.options ?? []).map((option) => option.card).filter(Boolean))];
      for (const id of dealt.filter((entry) => typeof entry === "string")) assert.ok(data.byId.has(id), `${id} is in the Second Printing data`);
    }
  }
  assert.ok(replayed > 0);
  const [arc] = env.pkg.arcs.values();
  const chapterId = arc.chapters.find((id) => env.pkg.chapters.get(id)?.board);
  assert.deepEqual(createChapterRun(env, { arcId: arc.id, chapterId, seed: 1, carry: { card: "DDB-TEC-GONE-999" } }).deck.added, [], "a kept card the catalog no longer deals is dropped");
  const kept = env.catalog.pools.market[0];
  assert.deepEqual(createChapterRun(env, { arcId: arc.id, chapterId, seed: 1, carry: { card: kept } }).deck.added, [kept], "a kept card it deals stays (by its catalog ID: the Second Printing card)");
});
