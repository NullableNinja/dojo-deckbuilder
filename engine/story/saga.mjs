// The Saga save, shape v2 (framework §8.3), its carry-over from the v1 Story Mode save, and chapter results: first
// clear grants keyed by canon (so replays, reloads, renames and a package that replaces the demo never pay twice).
// A lost chapter files its consolation (consolation.mjs): the next try's head start, a shard toward the protagonist's
// next unit of the Forge's material, and its Torn Page. Pure and framework-free: the app reads and writes localStorage
// around these functions.
import { actIsLive, arcLive, comingSoonPending, nextComingSoonAct } from "./availability.mjs";
import { retryFrom } from "./consolation.mjs";
import { betterReceipt } from "./types.mjs";
import { nightsOf } from "./night-shift.mjs";
import { conditionMet } from "./conditions.mjs";
import { emptyWorld, fireWorldChanges, revealedBy, worldOf } from "./world.mjs";
import { livingDojoNodesOf } from "./package.mjs";

export const SAGA_KEY = "paper-fu:paper-fu-story-saga-v1";
export const ARCHIVE_KEY = "paper-fu:paper-fu-story-archive-v1";
export const V1_KEY = "paper-fu:paper-fu-story-mode-v1";
/** A copy of the v1 record, taken once before it is first carried in (the record itself is kept, and still read). */
export const V1_BACKUP_KEY = "paper-fu:paper-fu-story-mode-v1-backup";
export const SAGA_VERSION = 2;
/** Career reward kinds a chapter or arc may grant, through the career reward pipeline (app/career/career.ts Reward). */
export const REWARD_KINDS = /* @__PURE__ */ Object.freeze(["forgeMaterial", "booster-ticket", "unlock-character", "unlock-boss", "unlock-edition"]);
const RECEIPTS_KEPT = 20;

export const emptyArchive = () => ({
  corkboard: [], recordAdded: [], rulingsFiled: [], witnessesHelped: [], gratitude: [], pagesFiled: [], actsFiled: [],
  nightBook: { flags: [], seenScenes: [], outtakes: [], tally: {} }, finale: { presented: {}, bossWon: false, codaSeen: false },
});

export const emptySaga = (pkg = null) => ({
  version: SAGA_VERSION, revision: 0, packageId: pkg?.id ?? null, packageVersion: pkg?.version ?? null,
  arcs: {}, world: emptyWorld(), run: null, arcRun: {}, grants: {}, seen: { events: {}, scenes: [], replayScenes: [] },
  receipts: [], archiveShelf: [], keepsakeOffer: [], migratedFromV1: false, shards: {}, tornPages: [], credits: [], stamps: [], lastComplete: null,
  // Finished nights, the run parked beside the board, and further unfinished shifts keyed by date.
  nights: { worked: 0, archive: [] }, parkedRun: null, parkedNights: {},
});

const list = (value) => (Array.isArray(value) ? value.filter((entry) => typeof entry === "string" || typeof entry === "number") : []);
const union = (a, b) => [...new Set([...list(a), ...list(b)])];
const record = (value) => (value && typeof value === "object" && !Array.isArray(value) ? value : {});

/** A grant the Saga has made: its canon key and its career rewards (credited here until the career pipeline takes them). */
const isCredit = (entry) => Boolean(entry) && typeof entry.key === "string" && Array.isArray(entry.rewards);

/** A hand-off stamp the Saga has filed (`Crossed Paths`): the stamp's words and the arc and chapter it opened. */
/** A filed hand-off; `stamp` is null for a hand-off the package gave no stamp (it is still taken once). */
const isStamp = (entry) => Boolean(entry) && (entry.stamp === null || typeof entry.stamp === "string") && typeof entry.arcId === "string" && typeof entry.chapterId === "string";

/** Reads a Saga save, field by field; anything unreadable becomes empty. A different version gives an empty save. */
export function parseSaga(raw) {
  let parsed;
  try { parsed = typeof raw === "string" ? JSON.parse(raw) : raw; } catch { return emptySaga(); }
  if (!parsed || typeof parsed !== "object" || parsed.version !== SAGA_VERSION) return emptySaga();
  const blank = emptySaga();
  return {
    ...blank, revision: Number.isInteger(parsed.revision) ? parsed.revision : 0, packageId: parsed.packageId ?? null, packageVersion: parsed.packageVersion ?? null,
    arcs: record(parsed.arcs), world: worldOf(parsed), run: parsed.run ?? null,
    arcRun: record(parsed.arcRun), grants: record(parsed.grants), seen: { events: record(parsed.seen?.events), scenes: list(parsed.seen?.scenes), replayScenes: list(parsed.seen?.replayScenes) },
    receipts: Array.isArray(parsed.receipts) ? parsed.receipts.slice(-RECEIPTS_KEPT) : [], archiveShelf: Array.isArray(parsed.archiveShelf) ? parsed.archiveShelf : [],
    keepsakeOffer: list(parsed.keepsakeOffer), migratedFromV1: Boolean(parsed.migratedFromV1),
    shards: record(parsed.shards), tornPages: list(parsed.tornPages), credits: Array.isArray(parsed.credits) ? parsed.credits.filter(isCredit) : [],
    stamps: Array.isArray(parsed.stamps) ? parsed.stamps.filter(isStamp) : [], lastComplete: typeof parsed.lastComplete === "string" ? parsed.lastComplete : null,
    nights: nightsOf(parsed), parkedRun: parsed.parkedRun && typeof parsed.parkedRun === "object" ? parsed.parkedRun : null,
    parkedNights: record(parsed.parkedNights),
  };
}

/** Whether a write may replace the stored save: a write based on an older revision is refused (two tabs). */
export const canWrite = (stored, next) => !stored || next.revision === stored.revision + 1;

/** Union-merges the permanent collections from the v1 save into the archive (run on every load; never loses a find). */
export function mergeArchive(archive, v1) {
  const story = record(v1?.story);
  const base = { ...emptyArchive(), ...record(archive) };
  const nightBook = record(story.nightBook);
  const finale = record(story.finale);
  const tally = { ...record(base.nightBook?.tally) };
  for (const [flag, count] of Object.entries(record(nightBook.tally))) tally[flag] = Math.max(tally[flag] ?? 0, Number(count) || 0);
  const presented = { ...record(base.finale?.presented) };
  for (const [claim, exhibit] of Object.entries(record(finale.presented))) presented[claim] = Math.max(presented[claim] ?? 0, Number(exhibit) || 0);
  return {
    corkboard: union(base.corkboard, story.corkboard), recordAdded: union(base.recordAdded, story.recordAdded), rulingsFiled: union(base.rulingsFiled, story.rulingsFiled),
    witnessesHelped: union(base.witnessesHelped, story.witnessesHelped), gratitude: union(base.gratitude, story.gratitude),
    pagesFiled: union(base.pagesFiled, story.pagesFiled), actsFiled: union(base.actsFiled, story.actsFiled),
    nightBook: { flags: union(base.nightBook?.flags, nightBook.flags), seenScenes: union(base.nightBook?.seenScenes, nightBook.seenScenes), outtakes: union(base.nightBook?.outtakes, nightBook.outtakes), tally },
    finale: { presented, bossWon: Boolean(base.finale?.bossWon || finale.bossWon), codaSeen: Boolean(base.finale?.codaSeen || finale.codaSeen), ...(base.finale?.kit ?? finale.kit ? { kit: base.finale?.kit ?? finale.kit } : {}) },
  };
}

/** The canon grant key of a chapter: its Living Dojo node, or the protagonist and the chapter's canon id. */
export function chapterGrantKey(pkg, chapterId) {
  const chapter = pkg.chapters.get(chapterId);
  const arc = pkg.arcs.get(pkg.arcOfChapter.get(chapterId));
  return chapter.livingDojoNode ? `saga:chapter:${chapter.livingDojoNode}` : `saga:chapter:${arc.protagonistId}:${chapter.canonId ?? chapter.id}`;
}

export const arcGrantKey = (pkg, arcId) => `saga:arc:${pkg.arcs.get(arcId).protagonistId}:${pkg.arcs.get(arcId).canonId ?? arcId}`;

/** Scene ids whose `legacyIds` list a v1 Night Book scene key that was read. */
function scenesFromLegacy(pkg, seenLegacy) {
  const seen = new Set(seenLegacy);
  const scenes = [];
  for (const chapter of pkg.chapters.values()) for (const [id, scene] of Object.entries(chapter.script?.scenes ?? {})) if ((scene.legacyIds ?? []).some((legacy) => seen.has(legacy))) scenes.push(id);
  return scenes;
}

/**
 * Marks won every chapter whose Living Dojo nodes are all in `wonNodes` (a chapter won on the retired Classic boards, or in
 * the Campaigns before them), keeping everything else the chapter holds. Idempotent: run on every load, it returns the
 * same save when there is nothing new. No Gold Stars retroactively (owner question Q3).
 */
export function carryChapterWins(pkg, saga, wonNodes) {
  const won = new Set(wonNodes);
  let arcs = saga.arcs;
  for (const arc of pkg.arcs.values()) {
    const fresh = arc.chapters.filter((chapterId) => {
      const nodes = livingDojoNodesOf(pkg.chapters.get(chapterId));
      return nodes.length && nodes.every((node) => won.has(node)) && !arcs[arc.id]?.chapters?.[chapterId]?.won;
    });
    if (!fresh.length) continue;
    const before = arcs[arc.id] ?? { chapters: {}, complete: false, keepsake: null, card: null, flags: [] };
    const chapters = { ...before.chapters };
    for (const chapterId of fresh) chapters[chapterId] = { bestReceipt: null, ...chapters[chapterId], won: true, fromV1: true };
    arcs = { ...arcs, [arc.id]: { ...before, chapters, complete: before.complete || arc.chapters.every((id) => chapters[id]?.won) } };
  }
  return arcs === saga.arcs ? saga : withCarriedArcsBooked(pkg, { ...saga, arcs }, saga);
}

/**
 * Reads every saved arc against the package's current chapter list (on load): entries for chapters the arc no longer
 * holds are dropped and `complete` is worked out again, so a package that retells an arc in fewer chapters (Act I's
 * cases) never leaves a half-finished arc locking what comes after it. Returns the same save when nothing changes.
 */
export function alignArcs(pkg, saga) {
  let arcs = saga.arcs;
  for (const [arcId, arcSave] of Object.entries(saga.arcs)) {
    const arc = pkg.arcs.get(arcId);
    if (!arc) continue;
    const chapters = Object.fromEntries(Object.entries(arcSave.chapters ?? {}).filter(([id]) => arc.chapters.includes(id)));
    const complete = arc.chapters.every((id) => chapters[id]?.won);
    if (Object.keys(chapters).length === Object.keys(arcSave.chapters ?? {}).length && complete === Boolean(arcSave.complete)) continue;
    arcs = { ...arcs, [arcId]: { ...arcSave, chapters, complete } };
  }
  return arcs === saga.arcs ? saga : withCarriedArcsBooked(pkg, { ...saga, arcs }, saga);
}

/**
 * An arc completed by carrying wins over (v1, the Living Dojo, an older save read against fewer chapters) pays nothing
 * (owner question Q3): its grant key is booked, so a later replay never pays the arc's bundle either.
 */
function withCarriedArcsBooked(pkg, next, before) {
  const fresh = Object.entries(next.arcs).filter(([id, arcSave]) => arcSave.complete && !before.arcs?.[id]?.complete && pkg.arcs.has(id)).map(([id]) => arcGrantKey(pkg, id));
  return fresh.length ? { ...next, grants: { ...next.grants, ...Object.fromEntries(fresh.map((key) => [key, true])) } } : next;
}

/**
 * Carries a v1 save into the Saga (run once, on the first v2 load). `wonNodes` are the Living Dojo nodes won (v1's
 * chapter record); `campaigns` lists v1's campaigns as data ({ id, act, nodes }, from story-mode.json). Chapters won with the
 * same Living Dojo node are marked won (no Gold Stars retroactively: owner question Q3); acts and pages beyond the package
 * go on the Archive shelf; a run in progress is closed with a "Case closed early" receipt and its Desk Items become the
 * next chapter's Keepsake offer.
 */
export function migrateV1(pkg, v1, { wonNodes = [], campaigns = [] } = {}) {
  const actOfCampaign = new Map(campaigns.map((entry) => [entry.id, entry.act]));
  const actOfNode = new Map(campaigns.flatMap((entry) => (entry.nodes ?? []).map((node) => [node, entry.act])));
  const saga = emptySaga(pkg);
  const archive = mergeArchive(emptyArchive(), v1);
  const won = new Set(wonNodes);
  const covered = new Set();
  for (const arc of pkg.arcs.values()) {
    const chapters = {};
    for (const chapterId of arc.chapters) {
      const nodes = livingDojoNodesOf(pkg.chapters.get(chapterId));
      for (const node of nodes) covered.add(node);
      if (nodes.length && nodes.every((node) => won.has(node))) chapters[chapterId] = { won: true, fromV1: true, bestReceipt: null };
    }
    if (Object.keys(chapters).length) saga.arcs[arc.id] = { chapters, complete: arc.chapters.every((id) => chapters[id]?.won), keepsake: null, card: null, flags: [] };
  }
  saga.grants = withCarriedArcsBooked(pkg, saga, emptySaga(pkg)).grants;
  const shelf = new Map();
  const shelve = (act) => { if (!shelf.has(act)) shelf.set(act, { act, filed: false, pagesFiled: [], chaptersWon: [] }); return shelf.get(act); };
  for (const act of archive.actsFiled) shelve(act).filed = true;
  for (const page of archive.pagesFiled) if (actOfCampaign.has(page)) shelve(actOfCampaign.get(page)).pagesFiled.push(page);
  for (const node of won) if (!covered.has(node) && actOfNode.has(node)) shelve(actOfNode.get(node)).chaptersWon.push(node);
  saga.archiveShelf = [...shelf.values()].sort((a, b) => String(a.act).localeCompare(String(b.act)));
  saga.seen.scenes = scenesFromLegacy(pkg, archive.nightBook.seenScenes);
  const run = v1?.run;
  if (run && typeof run === "object" && run.status === "active") {
    saga.receipts.push({ kind: "case-closed-early", page: run.page ?? null, act: run.act ?? null, seed: run.seed ?? null, deskItems: list(run.deskItems) });
    saga.keepsakeOffer = list(run.deskItems);
  }
  saga.migratedFromV1 = true;
  return { saga, archive };
}

/** Whether this lost run (its `run` identity, consolation.mjs) already paid its shard: a reload filing it again. */
const alreadyPaid = (chapterSave, consolation) => Boolean(consolation.run) && (chapterSave.shardRuns ?? []).includes(consolation.run);

/**
 * Files a lost run's consolation: the next try's head start (kept on the chapter until it is won), a shard toward the
 * protagonist's next Forge material (one per lost run, at most `shardsPerChapter` from one chapter or a star's worth from
 * a case, and none once it is cleared; every `shardsPerStar` shards pay one, once, through the grants ledger) and the
 * chapter's Torn Page.
 */
function fileConsolation(pkg, saga, arc, chapterSave, consolation, grant) {
  const rules = pkg.rules.consolation;
  chapterSave.retry = retryFrom(consolation);
  if (consolation.tornPage && !saga.tornPages.includes(consolation.tornPage.id)) saga.tornPages.push(consolation.tornPage.id);
  const shard = consolation.shard;
  // A case is a fighter's whole testimony on one board, so its cap is one Gold Star's worth: its losses can still pay one.
  const cap = arc.format === "case" ? rules.shardsPerStar : rules.shardsPerChapter;
  if (!shard || chapterSave.won || (chapterSave.shards ?? 0) >= cap || alreadyPaid(chapterSave, consolation)) return;
  chapterSave.shards = (chapterSave.shards ?? 0) + shard.amount;
  if (consolation.run) chapterSave.shardRuns = [...(chapterSave.shardRuns ?? []), consolation.run];
  const key = `${arc.protagonistId}:${shard.material}`;
  const pot = { pieces: 0, paid: 0, ...saga.shards[key] };
  pot.pieces += shard.amount;
  while (pot.pieces >= rules.shardsPerStar) {
    pot.pieces -= rules.shardsPerStar;
    pot.paid += 1;
    grant(`saga:shards:${key}:${pot.paid}`, [{ kind: "forgeMaterial", id: shard.material, amount: 1, for: "protagonist" }]);
  }
  saga.shards[key] = pot;
}

/**
 * Files a finished chapter run into the Saga. Returns the new save and the grants to hand to the career pipeline: the
 * chapter's first-clear rewards and, when the arc is now complete, the arc's; on a loss, a full set of shards. Each
 * grant key pays once, ever. `consolation` is the lost run's (state.consolation or the receipt's).
 */
export function recordChapterResult(pkg, saga, { arcId, chapterId, won, receipt = null, carry = {}, consolation = receipt?.consolation ?? null }) {
  const next = structuredClone(saga);
  next.shards ??= {};
  next.tornPages ??= [];
  const arc = pkg.arcs.get(arcId);
  const chapter = pkg.chapters.get(chapterId);
  const arcSave = next.arcs[arcId] ?? { chapters: {}, complete: false, keepsake: null, card: null, flags: [] };
  const previous = arcSave.chapters[chapterId] ?? { won: false, bestReceipt: null };
  // The Ledger keeps the best win, not the latest (ledger.mjs betterReceipt: fewer rolls, then a higher level, ...).
  arcSave.chapters[chapterId] = { ...previous, won: previous.won || Boolean(won), bestReceipt: won && receipt ? betterReceipt(previous.bestReceipt, receipt) : previous.bestReceipt };
  if (won) arcSave.chapters[chapterId].retry = null;
  arcSave.flags = union(arcSave.flags, (carry.flags ?? []).filter((flag) => flag.startsWith("arc.")));
  if (won && carry.keepsake !== undefined) arcSave.keepsake = carry.keepsake;
  if (won && carry.card !== undefined) arcSave.card = carry.card;
  if (won) arcSave.offer = keepsakeOffer(arc, carry);
  for (const id of carry.eventsDrawn ?? []) next.seen.events[id] = (next.seen.events[id] ?? 0) + 1;
  next.arcRun[arcId] = { drawn: union(next.arcRun[arcId]?.drawn, carry.arcDrawn) };
  next.seen.scenes = union(next.seen.scenes, carry.scenes);
  const grants = [];
  const grant = (key, rewards) => { if (next.grants[key] || !rewards?.length) return; next.grants[key] = true; grants.push({ key, rewards: rewards.map((reward) => ({ ...reward, for: reward.for === "protagonist" ? arc.protagonistId : reward.for })) }); };
  // A chapter won on the Classic boards already had its first finish there (decision 301): winning it here is a replay,
  // which pays no first-clear Gold Stars.
  if (won && !previous.fromV1) grant(chapterGrantKey(pkg, chapterId), chapter.rewards?.firstClear);
  else if (consolation) fileConsolation(pkg, next, arc, arcSave.chapters[chapterId], consolation, grant);
  const playable = arc.chapters.filter((id) => pkg.chapters.get(id)?.status !== "planned");
  const wasComplete = arcSave.complete;
  arcSave.complete = arc.chapters.length === playable.length && arc.chapters.every((id) => arcSave.chapters[id]?.won);
  if (arcSave.complete && !wasComplete) arcSave.retired = arcSave.keepsake ?? null;
  if (arcSave.complete) grant(arcGrantKey(pkg, arcId), arc.rewards?.onComplete);
  next.arcs[arcId] = arcSave;
  // The arc a won run just completed: what's next leads from its hand-off (nextOnDocket), as its arc complete screen does.
  if (won && arcSave.complete) next.lastComplete = arcId;
  if (receipt) next.receipts = [...next.receipts, receipt].slice(-RECEIPTS_KEPT);
  // World Changes (framework §1.3): a first win, or a canon event a beat of this run revealed, fires them once.
  const world = fireWorldChanges(pkg, next, { chapterId, won, revealed: revealedBy(pkg, chapterId, carry.scenes ?? []) });
  next.world = world.saga.world;
  // A world. flag set during the run can only come from authored story (a scene's choice: package-check refuses one on
  // a random event). The first clear keeps it, so a later chapter can call back to the choice (rebuild doc §5.2); a
  // replay adds none, so a different answer on a replay never leaves two contradictory callbacks.
  if (won && !previous.won) next.world = { ...next.world, flags: union(next.world.flags, (carry.flags ?? []).filter((flag) => flag.startsWith("world."))) };
  for (const reward of world.rewards) grant(reward.key, reward.rewards);
  next.credits = [...(next.credits ?? []), ...grants];
  next.run = null;
  next.revision += 1;
  return { saga: next, grants, worldChanges: world.fired };
}

/**
 * What a chapter run brings in from the Saga: arc flags, the arc's drawn events, the Keepsake and kept card, wins, and
 * (given the chapter) what a lost try of it left for this one.
 */
export function carryFor(pkg, saga, arcId, worldFlags = worldOf(saga).flags, chapterId = null) {
  const arcSave = saga.arcs[arcId];
  const retry = (chapterId && arcSave?.chapters[chapterId]?.retry) || null;
  // A retry after a loss keeps the story already seen (SM2-155): its story stops do not halt the peg again. A stop whose
  // scene asks a choice plays again, so whatever its choice sets is set on this try too.
  const chapter = pkg.chapters.get(chapterId);
  const asks = (scene) => (chapter?.script?.scenes?.[scene]?.beats ?? []).some((beat) => beat.kind === "choice");
  const stops = new Set((chapter?.storyStops ?? []).map((stop) => stop.scene).filter((scene) => !asks(scene)));
  const seenStops = retry ? (saga.seen?.scenes ?? []).filter((scene) => stops.has(scene)) : [];
  return {
    retry,
    ...(seenStops.length ? { seenScenes: seenStops } : {}),
    arcFlags: arcSave?.flags ?? [], arcDrawn: saga.arcRun[arcId]?.drawn ?? [], keepsake: arcSave?.keepsake ?? null, card: arcSave?.card ?? null,
    worldFlags, chaptersWon: Object.entries(saga.arcs).flatMap(([, entry]) => Object.entries(entry.chapters).filter(([, chapter]) => chapter.won).map(([id]) => id)),
    arcsComplete: Object.entries(saga.arcs).filter(([, entry]) => entry.complete).map(([id]) => id),
  };
}

/**
 * The Forge's material the Saga has credited, per fighter and material id ({ [fighterId]: { [material]: amount } }):
 * every forgeMaterial reward of every grant made. The Forge reads it; Story Mode never spends it (framework §6.1).
 */
export function forgeMaterialTotals(saga) {
  const totals = {};
  for (const credit of saga.credits ?? []) {
    for (const reward of credit.rewards) {
      if (reward.kind !== "forgeMaterial" || !reward.for || !reward.id) continue;
      totals[reward.for] ??= {};
      totals[reward.for][reward.id] = (totals[reward.for][reward.id] ?? 0) + (Number(reward.amount) || 0);
    }
  }
  return totals;
}

// ---------- The spine, the hand-off and the Keepsake (framework S1, S2, S14; SM2-096, SM2-097, SM2-154) ----------

/** The facts a Saga-level condition reads (an arc's `opensAfter`, a hand-off's `when`): chapters won and arcs complete. */
function sagaFacts(saga, worldFlags = worldOf(saga).flags) {
  const arcs = Object.entries(saga.arcs ?? {});
  return {
    flags: new Set(arcs.flatMap(([, entry]) => entry.flags ?? [])), worldFlags: new Set(worldFlags), protagonistTags: new Set(),
    arcsComplete: new Set(arcs.filter(([, entry]) => entry.complete).map(([id]) => id)),
    chaptersWon: new Set(arcs.flatMap(([, entry]) => Object.entries(entry.chapters ?? {}).filter(([, chapter]) => chapter.won).map(([id]) => id))),
    lapsDone: 0, storyStopsSeen: 0, storyStopsTotal: 0, level: 0, hp: 0, maxHp: 0, receipts: 0, objectiveDone: false,
  };
}

/**
 * The Saga's arcs in order, as the spine and the arc screen show them: whether each is open (live, and its `opensAfter`
 * holds or it was started), coming soon (not live: availability.mjs), complete, and its chapters: won, playable (written,
 * with a board) and open (playable, and the chapter before it won). `staged: false` reads the gates alone, as if
 * every arc were live (what a completion would open once later acts ship).
 */
export function sagaSpine(pkg, saga, { staged = true } = {}) {
  const facts = sagaFacts(saga);
  return (pkg.meta.saga?.arcs ?? [...pkg.arcs.keys()]).map((id) => pkg.arcs.get(id)).filter(Boolean).map((arc) => {
    const arcSave = saga.arcs[arc.id];
    const continuing = (saga.run?.arcId === arc.id && !saga.run.night) || saga.parkedRun?.arcId === arc.id;
    const started = continuing || arcSave?.complete || Object.keys(arcSave?.chapters ?? {}).length > 0;
    const comingSoon = staged && !arcLive(pkg, arc.id);
    const open = !comingSoon && (started || conditionMet(arc.opensAfter, facts));
    let previousWon = true;
    const chapters = arc.chapters.map((id) => {
      const won = Boolean(arcSave?.chapters?.[id]?.won);
      const playable = Boolean(pkg.chapters.get(id)?.playable);
      const entry = { id, won, playable, open: open && playable && (won || previousWon) };
      previousWon = won;
      return entry;
    });
    return { id: arc.id, open, comingSoon, complete: Boolean(arcSave?.complete), won: chapters.filter((chapter) => chapter.won).length, chapters };
  });
}

/**
 * The acts a Saga change opened: an act with no open arc before and some after, with how many of its arcs the player
 * can play now (the arc complete screen's "Act II is open"). Which acts opened is read from the spine's gates alone, so
 * an act still coming soon is reached too (`comingSoon`: the screen says so instead of sending the player in); the count
 * applies the coming-soon gate, so an act shipping case by case never promises arcs that are not live yet.
 */
export function actsOpened(pkg, before, after) {
  const actOf = (arc) => pkg.arcs.get(arc.id)?.act;
  const ungated = { staged: false };
  const openBefore = new Set(sagaSpine(pkg, before, ungated).filter((arc) => arc.open).map(actOf));
  const opened = new Map();
  for (const arc of sagaSpine(pkg, after, ungated)) {
    if (!arc.open || !actOf(arc) || openBefore.has(actOf(arc))) continue;
    opened.set(actOf(arc), (opened.get(actOf(arc)) ?? 0) + (arcLive(pkg, arc.id) ? 1 : 0));
  }
  return [...opened].map(([act, arcs]) => ({ act, arcs, comingSoon: !actIsLive(pkg.meta.saga, act) }));
}

/**
 * Where a complete arc hands the player next: the first `next` entry whose `when` holds and whose arc is open and not
 * yet complete (a next lead is never a case already filed), with the
 * chapter it starts on (the entry's `chapterId`, or the arc's first playable chapter), the tease, and the perspective
 * switch (`scene`, played before that chapter's first roll, and the `stamp` it is filed under). Null when none is open.
 */
export function arcHandoff(pkg, saga, arcId) {
  const facts = sagaFacts(saga);
  for (const next of pkg.arcs.get(arcId)?.next ?? []) {
    const to = pkg.arcs.get(next.arcId);
    if (!to || !arcLive(pkg, to.id) || facts.arcsComplete.has(to.id) || !conditionMet(next.when, facts) || !conditionMet(to.opensAfter, facts)) continue;
    const chapterId = next.chapterId ?? to.chapters.find((id) => pkg.chapters.get(id)?.playable);
    if (!chapterId) continue;
    return { arcId: to.id, chapterId, protagonistId: to.protagonistId, title: to.title, tease: next.tease ?? to.tease ?? null, scene: next.scene ?? null, stamp: next.stamp ?? null };
  }
  return null;
}

/** Whether a hand-off has been taken: its entry (with its stamp, or null when it has none) is filed on the Saga. */
const handoffFiled = (saga, handoff) => (saga.stamps ?? []).some((entry) => entry.chapterId === handoff.chapterId && entry.stamp === handoff.stamp);

/**
 * Takes the hand-off a complete arc offers (S14, SM2-097, SM2-218): files it once on the Saga (with its stamp, if any) and returns the run
 * to start (the next lead's arc and chapter) with the perspective-switch scene as the run's intro. Null when the arc
 * hands off to nothing yet.
 */
export function takeHandoff(pkg, saga, arcId) {
  const handoff = arcHandoff(pkg, saga, arcId);
  if (!handoff) return null;
  const stamps = handoffFiled(saga, handoff) ? saga.stamps ?? [] : [...(saga.stamps ?? []), { stamp: handoff.stamp, arcId: handoff.arcId, chapterId: handoff.chapterId, from: arcId }];
  return { saga: { ...saga, stamps }, handoff, introScene: handoff.scene };
}

/**
 * The complete arc whose hand-off leads to this chapter and has not been taken yet (not filed), or null.
 * Starting the chapter any other way (the Saga spine after leaving or reloading the arc complete screen) still takes
 * the hand-off, so the perspective switch plays once and the stamp is filed whichever door the player used.
 */
export function pendingHandoff(pkg, saga, arcId, chapterId) {
  for (const [fromArcId, arcSave] of Object.entries(saga.arcs ?? {})) {
    if (!arcSave?.complete) continue;
    const handoff = arcHandoff(pkg, saga, fromArcId);
    if (handoff && handoff.arcId === arcId && handoff.chapterId === chapterId && !handoffFiled(saga, handoff)) return fromArcId;
  }
  return null;
}

/** The stamp a chapter was opened with by a hand-off (`Crossed Paths`), or null. */
export const chapterStamp = (saga, chapterId) => (saga.stamps ?? []).find((entry) => entry.chapterId === chapterId && entry.stamp)?.stamp ?? null;

/**
 * What a won chapter offers to carry into the arc's next chapter (§6.3): up to the arc's `keepsake.offer` of the run's
 * Desk Items, one of which becomes the Keepsake, and as many of the cards the run added, one of which is kept.
 */
export function keepsakeOffer(arc, { deskItems = [], cardsAdded = [] } = {}) {
  const count = arc.keepsake?.offer ?? 0;
  const latest = (list) => (count ? [...new Set(list)].slice(-count) : []);
  return { deskItems: latest(deskItems), cards: latest(cardsAdded) };
}

/** The player's pick from the last won chapter's offer: the Keepsake and the card the arc's next chapter starts with. */
export function chooseKeepsake(saga, arcId, { keepsake = null, card = null }) {
  const arcSave = saga.arcs[arcId];
  const offer = arcSave?.offer;
  if (!offer) return saga;
  const next = structuredClone(saga);
  next.arcs[arcId].keepsake = offer.deskItems.includes(keepsake) ? keepsake : null;
  next.arcs[arcId].card = offer.cards.includes(card) ? card : null;
  return next;
}

/**
 * A package that replaced or renamed chapters (§2.9, SM2-244): the Saga's arc and chapter keys, its run and the arc run
 * parked behind a Night Shift are moved to the new ids in the package's `renamed` map ({ oldId: newId }). Grants are
 * keyed by canon, so nothing pays twice.
 */
export function applyRenames(pkg, saga) {
  const renamed = pkg.meta.renamed ?? {};
  if (!Object.keys(renamed).length) return saga;
  const to = (id) => renamed[id] ?? id;
  const next = structuredClone(saga);
  next.arcs = Object.fromEntries(Object.entries(next.arcs).map(([arcId, entry]) => [to(arcId), { ...entry, chapters: Object.fromEntries(Object.entries(entry.chapters ?? {}).map(([id, chapter]) => [to(id), chapter])) }]));
  const moved = (run) => run && { ...run, arcId: to(run.arcId), chapterId: to(run.chapterId) };
  next.run = moved(next.run);
  next.parkedRun = moved(next.parkedRun);
  next.parkedNights = Object.fromEntries(Object.entries(next.parkedNights ?? {}).map(([day, run]) => [day, moved(run)]));
  next.arcRun = Object.fromEntries(Object.entries(next.arcRun ?? {}).map(([arcId, entry]) => [to(arcId), entry]));
  return next;
}

/**
 * A run the package no longer fits (its chapter is gone, or its action log no longer replays after a package change,
 * SM2-252) is closed with a "Case reassigned" receipt. Grants already made are kept; the chapter can be started again.
 */
export function reassignRun(saga) {
  if (!saga.run) return saga;
  const { arcId, chapterId, seed } = saga.run;
  return { ...saga, run: null, receipts: [...saga.receipts, { kind: "case-reassigned", arcId, chapterId, seed }].slice(-RECEIPTS_KEPT) };
}

/**
 * "Next on the docket" (framework §6.5, SM2-160): what the Saga would have the player do next, the same line wherever it
 * is shown (Home, the receipt). The run in progress (with its snapshot, so nothing is replayed); else the first open
 * chapter not yet won, in the Saga's order; else, with every live chapter won, `caught-up`, with the first act still
 * coming soon (`comingSoon`, or null) and what is still being written (`pending`, availability.mjs comingSoonPending),
 * so the line can say what is next without pointing into it.
 */
export function nextOnDocket(pkg, saga) {
  const run = saga?.run;
  if (run?.arcId && run?.chapterId && pkg.chapters.has(run.chapterId) && arcLive(pkg, run.arcId)) return { kind: run.night ? "night" : "run", arcId: run.arcId, chapterId: run.chapterId, snapshot: run.snapshot ?? null };
  // One answer to "what's next" on every end screen (the receipt, the arc complete screen's Next lead, the map): the
  // hand-off of the arc completed last, when it has one open; otherwise the first open chapter in the Saga's order.
  const lead = saga?.lastComplete ? arcHandoff(pkg, saga, saga.lastComplete) : null;
  if (lead) return { kind: "chapter", arcId: lead.arcId, chapterId: lead.chapterId, snapshot: null };
  for (const arc of sagaSpine(pkg, saga)) {
    if (!arc.open || arc.complete) continue;
    const next = arc.chapters.find((chapter) => chapter.open && !chapter.won);
    if (next) return { kind: "chapter", arcId: arc.id, chapterId: next.id, snapshot: null };
  }
  return { kind: "caught-up", arcId: null, chapterId: null, snapshot: null, comingSoon: nextComingSoonAct(pkg), pending: comingSoonPending(pkg) };
}
