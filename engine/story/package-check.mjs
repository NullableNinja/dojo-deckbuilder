// The Story Package validator (framework §2.7), shared by npm run story:check, the tests and (later) the app's loader.
// Pure: it takes the raw package (engine/story/package.mjs shape) and the references to check against, and returns
// { errors, warnings } as plain sentences: the file, the path inside it, what is wrong, and a suggestion.
import { CONDITION_KEYS, unknownConditionKeys } from "./conditions.mjs";
import { CARD_DESTINATIONS, EFFECT_KINDS, FLAG_PREFIXES, IOU_DUE, MODIFIERS, NUMERIC_KINDS, TOKENS } from "./effects.mjs";
import { FIXED_KINDS, SPACE_KINDS, TOPOLOGIES, TRANSFORM_WHERE } from "./board.mjs";
import { DELIVERIES, EVENT_KINDS, RARITIES, voiceMix } from "./events.mjs";
import { PERK_RARITIES } from "./growth.mjs";
import { REWARD_KINDS } from "./saga.mjs";
import { BOUT_KINDS } from "./bouts.mjs";
import { QUIET_LANDINGS, packageEvents } from "./package.mjs";
import { splitLine } from "./lines.mjs";
import { OUTSIDE_KINDS, WORLD_EFFECT_KINDS } from "./world.mjs";
import { setProblems } from "./event-sets.mjs";

export const LIMITS = Object.freeze({ passingShare: 0.15, shortcuts: 1, topologies: 4, line: 140, arcChapters: [4, 6], boardTiles: [24, 40], chapterEvents: 12, replayOnly: 6, deliveryShare: 0.4, nonNumericShare: 0.5, gambleHp: -6, gambleReceipts: -5, junctionLook: 12, perks: 40 });
/**
 * A case (docs/story/rebuild-2026-12.md §5.2): an arc told on one hand-made board, held to the Casebook's bar. Its own
 * events carry a first run (none drawn from the act or global decks), a placed set piece, and a verdict bout never
 * easier than its fights.
 */
export const CASE_BAR = Object.freeze({ firstRun: LIMITS.chapterEvents, replayOnly: LIMITS.replayOnly });
export const DIFFICULTY_ORDER = Object.freeze(["student", "certified", "master"]);
export const BEAT_KINDS = Object.freeze(["caption", "line", "action", "choice", "cut", "illustration"]);
export const VISUAL_CUES = Object.freeze(["impact", "reveal", "quiet"]);
const BEAT_DELIVERIES = Object.freeze(["night_book", "minutes", "narrator_caption", "memo", "sticky_note", "overheard"]);

/** The closest of `options` to `word` (edit distance), for "Did you mean" suggestions. */
export function closest(word, options) {
  const distance = (a, b) => {
    const row = Array.from({ length: b.length + 1 }, (_, index) => index);
    for (let i = 1; i <= a.length; i += 1) {
      let previous = row[0];
      row[0] = i;
      for (let j = 1; j <= b.length; j += 1) { const kept = row[j]; row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1)); previous = kept; }
    }
    return row[b.length];
  };
  return [...options].map((option) => ({ option, score: distance(String(word), option) })).sort((a, b) => a.score - b.score)[0]?.option;
}

const suggest = (word, options, noun) => `"${word}" is not ${noun}. Did you mean "${closest(word, options)}"? ${noun[0].toUpperCase()}${noun.slice(1).replace(/^an? /, "")}s: ${[...options].join(", ")}.`;

/** A pose must be one the fighter sprite packs know (an error: the screen would fall back without saying so). */
function checkPose(report, file, path, pose, context) {
  const poses = context.refs.poses;
  if (pose === undefined || !poses?.size || poses.has(pose)) return;
  report.error(file, path, `"${pose}" is not a sprite pose. Did you mean "${closest(pose, poses)}"? (The poses are listed in app/mat/fighter-sprites.ts.)`);
}

/** Where each outside-Story kind's content lives, and the list on the effect that names it (framework §1.3). */
const OUTSIDE_CONTENT = { "jobBoard.add": ["jobContracts", "contracts", "content/job-board.json"], "ladder.eventAdd": ["ladderEvents", "events", "content/field-test.json"], "banter.add": ["banterLines", "lines", "content/world-banter.json"] };

/**
 * A chapter's World Changes: unique ids, `when` a win or a canon event reveal, known effect kinds, world. flags, and
 * outside content that exists and is gated (`requires.worldFlag`) on a flag this same change sets.
 */
function checkWorldChanges(report, context, file, changes) {
  for (const [index, change] of changes.entries()) {
    const at = `worldChanges[${index}]`;
    if (!change.id) report.error(file, `${at}.id`, "a World Change needs an id.");
    else if (context.worldIds.has(change.id)) report.error(file, `${at}.id`, `the World Change id "${change.id}" is used twice.`);
    else context.worldIds.add(change.id);
    const when = change.when ?? "win";
    if (when !== "win" && !(when?.revealed && context.refs.canonEvents.has(when.revealed))) report.error(file, `${at}.when`, "`when` is \"win\" or { \"revealed\": \"<canon event in docs/story/events.json>\" }.");
    if (!change.bulletin?.headline) report.error(file, `${at}.bulletin.headline`, "every World Change prints a Bulletin: give it a headline.");
    const sets = new Set((change.effects ?? []).map((effect) => effect.flag).filter(Boolean));
    for (const [step, effect] of (change.effects ?? []).entries()) {
      const path = `${at}.effects[${step}]`;
      if (!WORLD_EFFECT_KINDS.includes(effect.kind)) { report.error(file, `${path}.kind`, suggest(effect.kind, WORLD_EFFECT_KINDS, "a World Change effect")); continue; }
      if (effect.flag && !String(effect.flag).startsWith("world.")) report.error(file, `${path}.flag`, `"${effect.flag}": a World Change sets world. flags only.`);
      if (OUTSIDE_KINDS.includes(effect.kind) && effect.kind !== "home.pin" && effect.kind !== "location.variant" && !effect.flag) report.error(file, `${path}.flag`, `${effect.kind} names the world. flag its content is gated on.`);
      if (effect.kind === "location.variant" && context.refs.locations && !context.refs.locations.has(effect.location)) report.error(file, `${path}.location`, `"${effect.location}" is not a location backdrop (app/assets/locations/backdrops).`);
      const outside = OUTSIDE_CONTENT[effect.kind];
      if (!outside || !context.refs[outside[0]]) continue;
      for (const id of effect[outside[1]] ?? []) {
        const requires = context.refs[outside[0]].get(id);
        if (requires === undefined) report.error(file, `${path}.${outside[1]}`, `"${id}" is not in ${outside[2]}.`);
        else if (![].concat(requires?.worldFlag ?? []).some((flag) => sets.has(flag))) report.error(file, `${path}.${outside[1]}`, `"${id}" in ${outside[2]} must be gated on a flag this World Change sets: add "requires": { "worldFlag": "${[...sets][0] ?? "world.<name>"}" }.`);
      }
    }
  }
}

/** A problem collector: `error(file, path, message)` and `warn(...)`, each printed as one sentence. */
function collector(packageId) {
  const errors = [];
  const warnings = [];
  const line = (file, path, message) => `${packageId}/${file}${path ? ` ${path}` : ""}: ${message}`;
  return { errors, warnings, error: (file, path, message) => errors.push(line(file, path, message)), warn: (file, path, message) => warnings.push(line(file, path, message)) };
}

// ---------- Effects and conditions (the one schema each) ----------

function checkCondition(report, file, path, condition) {
  if (condition === undefined || condition === null) return;
  if (typeof condition !== "object" || Array.isArray(condition)) { report.error(file, path, "a condition must be an object, e.g. { \"flag\": \"arc.met-the-mentor\" }."); return; }
  for (const key of unknownConditionKeys(condition)) report.error(file, `${path}.${key}`, suggest(key.split(".").at(-1).replace(/\[\d+\]$/, ""), CONDITION_KEYS, "a condition"));
}

function checkEffects(report, context, file, path, effects, { allowWorld = false } = {}) {
  if (effects === undefined) return;
  if (!Array.isArray(effects)) { report.error(file, path, "effects must be a list of { kind, ... } objects."); return; }
  effects.forEach((effect, index) => {
    const at = `${path}[${index}]`;
    if (!EFFECT_KINDS.includes(effect?.kind)) { report.error(file, `${at}.kind`, suggest(effect?.kind, EFFECT_KINDS, "an effect kind")); return; }
    if (NUMERIC_KINDS.includes(effect.kind) && !(Number.isFinite(effect.amount) || (effect.kind === "hp" && effect.amount === "full"))) report.error(file, `${at}.amount`, `a ${effect.kind} effect needs a number amount (negative for a cost).`);
    if (effect.cardId && !context.refs.cards.has(effect.cardId)) report.error(file, `${at}.cardId`, `"${effect.cardId}" is not a card Story Mode deals.`);
    if (effect.pool && !context.cardPools.has(effect.pool)) report.error(file, `${at}.pool`, suggest(effect.pool, context.cardPools, "a card pool"));
    if (effect.to && effect.kind !== "move" && !CARD_DESTINATIONS.includes(effect.to)) report.error(file, `${at}.to`, suggest(effect.to, CARD_DESTINATIONS, "a card destination"));
    if (effect.kind === "token.add" && !TOKENS.includes(effect.token)) report.error(file, `${at}.token`, suggest(effect.token, TOKENS, "a token"));
    if (effect.kind === "modifier" && !MODIFIERS.includes(effect.stat)) report.error(file, `${at}.stat`, suggest(effect.stat, MODIFIERS, "a modifier"));
    if (effect.kind === "deskItem.add" && effect.id && !context.deskItems.has(effect.id)) report.error(file, `${at}.id`, `"${effect.id}" is not a Desk Item in deskItems.json.`);
    if (effect.kind === "dice.add" && effect.die !== "d6" && !context.dice.has(effect.die)) report.error(file, `${at}.die`, `"${effect.die}" is not a die in dice.json.`);
    if (effect.kind === "curse.add" && !context.curses.has(effect.curse)) report.error(file, `${at}.curse`, `"${effect.curse}" is not a curse in package.json curses.`);
    if (effect.kind === "event.next" && !context.events.has(effect.event)) report.error(file, `${at}.event`, `"${effect.event}" is not an event in this package.`);
    if (effect.kind === "bout.now" && effect.bout && !BOUT_KINDS.includes(effect.bout)) report.error(file, `${at}.bout`, suggest(effect.bout, BOUT_KINDS, "a bout kind"));
    if (effect.kind === "bout.now" && effect.bout === "boss") report.error(file, `${at}.bout`, "the boss is fought only at the boss gate; an event may start a fight, an elite or a carbon.");
    if (effect.kind === "bout.now" && effect.opponentId && !context.refs.fighters.has(effect.opponentId)) report.error(file, `${at}.opponentId`, `"${effect.opponentId}" is not a fighter's Catalog ID.`);
    if (effect.kind === "board.transform") {
      for (const key of ["from", "tileKind"]) if (!SPACE_KINDS.includes(effect[key]) || FIXED_KINDS.includes(effect[key])) report.error(file, `${at}.${key}`, `${suggest(effect[key], SPACE_KINDS.filter((kind) => !FIXED_KINDS.includes(kind)), "a space kind")} (the board's skeleton never changes).`);
      if (!TRANSFORM_WHERE.includes(effect.where ?? "any")) report.error(file, `${at}.where`, suggest(effect.where, TRANSFORM_WHERE, "where a transform applies"));
    }
    if (effect.kind === "board.plant" && !SPACE_KINDS.includes(effect.tileKind)) report.error(file, `${at}.tileKind`, suggest(effect.tileKind, SPACE_KINDS, "a space kind"));
    if (effect.kind === "move" && effect.to?.nearest && !SPACE_KINDS.includes(effect.to.nearest)) report.error(file, `${at}.to.nearest`, suggest(effect.to.nearest, SPACE_KINDS, "a space kind"));
    if (effect.kind === "iou") { if (!IOU_DUE.includes(effect.dueAt)) report.error(file, `${at}.dueAt`, suggest(effect.dueAt, IOU_DUE, "an IOU due time")); checkEffects(report, context, file, `${at}.effects`, effect.effects); }
    if (effect.kind.startsWith("flag.")) {
      if (!FLAG_PREFIXES.some((prefix) => String(effect.flag).startsWith(prefix))) report.error(file, `${at}.flag`, `"${effect.flag}" needs a prefix: ${FLAG_PREFIXES.join(", ")}.`);
      if (String(effect.flag).startsWith("world.") && !allowWorld) report.error(file, `${at}.flag`, "world. flags are set only by authored story (a scene's choice or a chapter's world changes), never by a random event.");
    }
  });
}

function checkRewards(report, file, path, rewards) {
  (rewards ?? []).forEach((reward, index) => {
    if (!REWARD_KINDS.includes(reward.kind)) report.error(file, `${path}[${index}].kind`, suggest(reward.kind, REWARD_KINDS, "a career reward kind"));
    if (reward.kind === "forgeMaterial" && (!reward.id || !(reward.amount > 0))) report.error(file, `${path}[${index}]`, "a forgeMaterial reward needs the Forge material id and a positive amount.");
  });
}

// ---------- Events ----------

function checkEvent(report, context, file, path, event) {
  if (!event.id) report.error(file, path, "an event needs an id.");
  if (event.draft) report.error(file, `${path}.draft`, "a draft event cannot ship; remove `draft: true` once it is approved.");
  if (!RARITIES.includes(event.rarity ?? "common")) report.error(file, `${path}.rarity`, suggest(event.rarity, RARITIES, "a rarity"));
  if (event.kind && !EVENT_KINDS.includes(event.kind)) report.error(file, `${path}.kind`, suggest(event.kind, EVENT_KINDS, "an event kind"));
  if (!DELIVERIES.includes(event.delivery)) report.error(file, `${path}.delivery`, suggest(event.delivery, DELIVERIES, "a delivery"));
  for (const [index, box] of (event.text ?? []).entries()) if (String(box.text).length > LIMITS.line) report.error(file, `${path}.text[${index}]`, `the text is ${String(box.text).length} characters; the limit is ${LIMITS.line}. Split it into two boxes.`);
  checkCondition(report, file, `${path}.requires`, event.requires);
  const options = event.options ?? [];
  if (!options.some((option) => option.walkAway && !(option.effects ?? []).length)) report.error(file, `${path}.options`, "every event needs a free Walk away option ({ \"label\": \"Walk away\", \"walkAway\": true }).");
  const checkOptions = (list, at) => list.forEach((option, index) => {
    const here = `${at}[${index}]`;
    if (!option.label) report.error(file, here, "an option needs a label.");
    checkCondition(report, file, `${here}.requires`, option.requires);
    checkEffects(report, context, file, `${here}.effects`, option.effects);
    for (const [outcomeIndex, outcome] of (option.gamble ?? []).entries()) {
      if (!(outcome.weight > 0)) report.error(file, `${here}.gamble[${outcomeIndex}].weight`, "a gamble outcome needs a positive weight (its odds).");
      checkEffects(report, context, file, `${here}.gamble[${outcomeIndex}].effects`, outcome.effects);
      for (const effect of outcome.effects ?? []) {
        if (effect.kind === "hp" && effect.amount < LIMITS.gambleHp) report.error(file, `${here}.gamble[${outcomeIndex}]`, `a gamble may cost at most ${-LIMITS.gambleHp} HP (§4.4).`);
        if (effect.kind === "receipts" && effect.amount < LIMITS.gambleReceipts) report.error(file, `${here}.gamble[${outcomeIndex}]`, `a gamble may cost at most ${-LIMITS.gambleReceipts} Receipts (§4.4).`);
      }
    }
    if (option.then) checkOptions(option.then.options ?? [], `${here}.then.options`);
  });
  checkOptions(options, `${path}.options`);
  for (const [index, next] of (event.next ?? []).entries()) {
    if (!context.events.has(next.event)) report.error(file, `${path}.next[${index}].event`, `"${next.event}" is not an event in this package.`);
    checkCondition(report, file, `${path}.next[${index}].if`, next.if);
  }
}

/** Event chains (`next` and `event.next` effects) must not loop back on themselves. */
function chainCycles(events) {
  const edges = new Map();
  for (const { event } of events) {
    const targets = new Set((event.next ?? []).map((next) => next.event));
    const walk = (effects) => (effects ?? []).forEach((effect) => { if (effect.kind === "event.next") targets.add(effect.event); if (effect.kind === "iou") walk(effect.effects); });
    for (const option of event.options ?? []) { walk(option.effects); walk(option.then?.options?.flatMap((entry) => entry.effects ?? [])); }
    edges.set(event.id, [...targets]);
  }
  const cycles = [];
  const state = new Map();
  const visit = (id, trail) => {
    if (state.get(id) === "done") return;
    if (state.get(id) === "open") { cycles.push([...trail.slice(trail.indexOf(id)), id]); return; }
    state.set(id, "open");
    for (const next of edges.get(id) ?? []) visit(next, [...trail, id]);
    state.set(id, "done");
  };
  for (const id of edges.keys()) visit(id, []);
  return cycles;
}

/**
 * A pool's mix: no one voice over 40% of its setups (an error in a chapter's own pool, a warning elsewhere), half its
 * events changing more than a number, and a chapter's 12 first-run events plus 6 held back for replays.
 */
function checkPool(report, file, events, { chapter = false } = {}) {
  if (!events.length) return;
  const voices = voiceMix(events);
  if (events.length >= 8 && voices.topShare > LIMITS.deliveryShare) (chapter ? report.error : report.warn)(file, "", `${Math.round(voices.topShare * 100)}% of this pool's events are delivered as ${voices.top}; no voice may be over ${LIMITS.deliveryShare * 100}% (mix memos, sticky notes, overheard lines, cast speech, receipts and Night Book entries).`);
  const rich = events.filter((event) => (event.options ?? []).some((option) => [...(option.effects ?? []), ...(option.gamble ?? []).flatMap((outcome) => outcome.effects ?? []), ...(option.then ? [{ kind: "multi" }] : [])].some((effect) => !NUMERIC_KINDS.includes(effect.kind))));
  if (rich.length / events.length < LIMITS.nonNumericShare) report.warn(file, "", `only ${rich.length} of ${events.length} events change something other than a number (board, bout, card, chain, token); aim for half.`);
  if (!chapter) return;
  const replays = events.filter((event) => event.replayOnly).length;
  const firstRun = events.filter((event) => !event.replayOnly && !event.chainOnly).length;
  if (firstRun < LIMITS.chapterEvents) report.warn(file, "", `the chapter has ${firstRun} events a first run can meet; aim for at least ${LIMITS.chapterEvents}.`);
  if (replays < LIMITS.replayOnly) report.warn(file, "", `${replays} events are marked replayOnly; aim for at least ${LIMITS.replayOnly} so a replay meets new ones.`);
}

// ---------- Perks ----------

/** Perks: known effects and rarities, unlocks that build on real perks and tags, and enough of them for variety. */
function checkPerks(report, context, perks) {
  const ids = new Set(perks.map((perk) => perk.id));
  const tags = new Set(perks.flatMap((perk) => perk.tags ?? []));
  perks.forEach((perk, index) => {
    const at = `[${index}]`;
    checkEffects(report, context, "perks.json", `${at}.effects`, perk.effects);
    if (perk.rarity === undefined) report.warn("perks.json", `${at}.rarity`, `no rarity; it is drawn as common (${PERK_RARITIES.join(", ")}).`);
    else if (!PERK_RARITIES.includes(perk.rarity)) report.error("perks.json", `${at}.rarity`, suggest(perk.rarity, PERK_RARITIES, "a perk rarity"));
    if (perk.stacks !== undefined) report.warn("perks.json", `${at}.stacks`, "`stacks` is ignored: a perk is offered once a chapter. Write a stronger version with `unlock: { perks: [\"<this id>\"] }`.");
    if (!perk.unlock) return;
    for (const [built, id] of (perk.unlock.perks ?? []).entries()) if (!ids.has(id) || id === perk.id) report.error("perks.json", `${at}.unlock.perks[${built}]`, `"${id}" is not another perk in perks.json.`);
    if (perk.unlock.tag !== undefined && (!tags.has(perk.unlock.tag) || !(perk.unlock.picks > 0))) report.error("perks.json", `${at}.unlock`, "a Mastery unlock names a tag the perks use and a positive number of picks.");
    if (!(perk.unlock.perks ?? []).length && perk.unlock.tag === undefined) report.error("perks.json", `${at}.unlock`, "an unlock needs `perks` (an upgrade or synergy) or a `tag` and `picks` (a Mastery).");
  });
  const boutPerks = perks.filter((perk) => !perk.board && !perk.unlock).length;
  if (perks.length && boutPerks < 2) report.error("perks.json", "", "a level-up offers at least two bout-relevant perks; the pool needs at least two perks without `board: true`.");
  if (perks.length && perks.length < LIMITS.perks) report.warn("perks.json", "", `${perks.length} perks; aim for at least ${LIMITS.perks} so no level-up repeats an offer.`);
}

// ---------- Boards ----------

function reachable(exits, from, blocked = null) {
  const seen = new Set([from]);
  const queue = [from];
  while (queue.length) for (const next of exits.get(queue.shift()) ?? []) if (next !== blocked && !seen.has(next)) { seen.add(next); queue.push(next); }
  return seen;
}

/** Whether every way round the board from the start back to it passes `tile` (so it can never be skipped). */
function onEveryLap(exits, start, tile) {
  const seen = new Set();
  const queue = [...(exits.get(start) ?? [])];
  while (queue.length) {
    const at = queue.shift();
    if (at === tile || seen.has(at)) continue;
    if (at === start) return false;
    seen.add(at);
    queue.push(...(exits.get(at) ?? []));
  }
  return true;
}

/** The spaces a branch walks through (first exits), up to the look-ahead limit. */
function branchWalk(exits, first) {
  const walk = [];
  for (let at = first; at && walk.length < LIMITS.junctionLook && !walk.includes(at); at = exits.get(at)?.[0]) walk.push(at);
  return walk;
}

/** What two branches hold before they meet again: each one's wings and space kinds. */
function branchContents(exits, tiles, firstA, firstB) {
  const [walkA, walkB] = [branchWalk(exits, firstA), branchWalk(exits, firstB)];
  const merge = walkA.find((id) => walkB.includes(id));
  const describe = (walk) => {
    const before = merge ? walk.slice(0, walk.indexOf(merge)) : walk;
    const wings = [...new Set(before.map((id) => tiles.get(id).wing).filter(Boolean))].sort();
    const kinds = [...new Set(before.map((id) => tiles.get(id).kind))].sort();
    return `${wings.join(",")}|${kinds.join(",")}`;
  };
  return [describe(walkA), describe(walkB)];
}

function checkBoard(report, context, file, board, chapter) {
  const tiles = new Map();
  for (const [index, tile] of (board.tiles ?? []).entries()) {
    const at = `tiles[${index}]`;
    if (tiles.has(tile.id)) report.error(file, `${at}.id`, `"${tile.id}" is used by two spaces.`);
    tiles.set(tile.id, tile);
    if (!SPACE_KINDS.includes(tile.kind)) report.error(file, `${at}.kind`, suggest(tile.kind, SPACE_KINDS, "a space kind"));
    if (!(tile.x >= 0 && tile.x <= 100 && tile.y >= 0 && tile.y <= 100)) report.error(file, at, "x and y are percentages over the board art (0-100).");
    if (tile.kind === "story" && !chapter.storyStops?.some((stop) => stop.scene === tile.scene)) report.error(file, `${at}.scene`, `"${tile.scene}" is not one of the chapter's storyStops.`);
    if (tile.kind === "shortcut" && !board.tiles.some((entry) => entry.id === tile.exit)) report.error(file, `${at}.exit`, `the tube's exit "${tile.exit}" is not a space on this board.`);
    if (tile.kind === "key" && !tile.sets) report.error(file, at, "a key space needs `sets`: the flag that opens its door.");
    if (tile.kind === "door") checkCondition(report, file, `${at}.opensWhen`, tile.opensWhen);
    for (const key of ["effects", "passing"]) checkEffects(report, context, file, `${at}.${key}`, tile[key]);
    if (tile.exact) checkEffects(report, context, file, `${at}.exact.effects`, tile.exact.effects);
  }
  const [low, high] = LIMITS.boardTiles;
  if (tiles.size < low || tiles.size > high) report.error(file, "tiles", `the board has ${tiles.size} spaces; a board has ${low} to ${high}.`);
  const exits = new Map([...tiles.keys()].map((id) => [id, []]));
  for (const [index, edge] of (board.edges ?? []).entries()) {
    const [from, to] = edge;
    if (!tiles.has(from) || !tiles.has(to)) { report.error(file, `edges[${index}]`, `the edge ${from} -> ${to} names a space that is not on the board.`); continue; }
    exits.get(from).push(to);
  }
  if (!tiles.has(board.start) || tiles.get(board.start).kind !== "start") { report.error(file, "start", "the board needs a start space of kind start."); return; }
  if (!tiles.has(board.bossGate) || tiles.get(board.bossGate).kind !== "boss-gate") { report.error(file, "bossGate", "the board needs a boss gate space of kind boss-gate."); return; }
  for (const [id, list] of exits) if (!list.length) report.error(file, `tiles.${id}`, "this space has no way out; every space needs an edge forward.");
  const fromStart = reachable(exits, board.start);
  for (const id of tiles.keys()) if (!fromStart.has(id)) report.error(file, `tiles.${id}`, "this space cannot be reached from the start.");
  for (const id of tiles.keys()) if (!reachable(exits, id).has(board.start)) report.error(file, `tiles.${id}`, "the start cannot be reached from this space, so a lap could never end.");
  for (const tile of tiles.values()) if (tile.kind === "story" || tile.kind === "boss-gate") if (!onEveryLap(exits, board.start, tile.id)) report.error(file, `tiles.${tile.id}`, `the ${tile.kind} space can be skipped by a branch; it must be on every way round the board.`);
  for (const [id, list] of exits) {
    if (list.length < 2) continue;
    const same = list.some((first, index) => list.slice(index + 1).some((other) => { const [a, b] = branchContents(exits, tiles, first, other); return a === b; }));
    if (same) report.error(file, `tiles.${id}`, "this junction's branches differ only by length or cost; give each branch a different wing theme or a different mix of spaces (§3.1).");
  }
  if (chapter.objective && objectiveSources(board) < chapter.objective.count) report.error(file, "tiles", `the objective needs ${chapter.objective.count} ways to progress; the board marks ${objectiveSources(board)} (objective spaces, or exact landings that give objective.progress).`);
  if (!TOPOLOGIES.includes(board.topology)) report.error(file, "topology", suggest(board.topology, TOPOLOGIES, "a board shape"));
  if ([...tiles.values()].filter((tile) => tile.kind === "shortcut").length < LIMITS.shortcuts) report.error(file, "tiles", "the board has no shortcut tube; every board needs at least one (a `shortcut` space with an `exit`).");
  const passing = [...tiles.values()].filter((tile) => tile.passing?.length || PASSING_KINDS.includes(tile.kind)).length;
  if (passing / tiles.size < LIMITS.passingShare) report.warn(file, "tiles", `${passing} of ${tiles.size} spaces act when the peg passes them; aim for ${LIMITS.passingShare * 100}% (noticeboards, hazards, witnesses).`);
  for (const [index, tile] of (board.tiles ?? []).entries()) if (tile.bout) checkPinnedBout(report, context, file, `tiles[${index}]`, tile, chapter);
}

/** Space kinds that act when the peg passes them (spaces.mjs PASSING, and the Front Desk's lap). */
const PASSING_KINDS = Object.freeze(["start", "hazard", "witness"]);

/** The ways a board's objective can move: objective spaces, and exact landings that give objective progress. */
const objectiveSources = (board) => (board.tiles ?? []).filter((tile) => tile.objective || (tile.exact?.effects ?? []).some((effect) => effect.kind === "objective.progress")).length;

/** A bout pinned to a space by the writer (SM2-239): a fight, against a real opponent who is not the protagonist. */
function checkPinnedBout(report, context, file, at, tile, chapter) {
  if (tile.kind !== "bout") report.error(file, `${at}.bout`, "only a fight space (kind bout) can pin a bout.");
  const opponentId = tile.bout.opponentId;
  if (!context.refs.fighters.has(opponentId)) report.error(file, `${at}.bout.opponentId`, `"${opponentId}" is not a fighter's Catalog ID.`);
  if (opponentId === context.arcOfChapter.get(chapter.id)?.protagonistId) report.error(file, `${at}.bout.opponentId`, "the protagonist cannot fight themselves; pin another opponent.");
}

// ---------- Scripts ----------

function checkScript(report, context, file, script, chapter) {
  const scenes = script?.scenes ?? {};
  const needed = new Set([...(chapter.storyStops ?? []).map((stop) => stop.scene), ...["fights", "elite", "boss"].flatMap((key) => [chapter.bouts?.[key]?.scene, chapter.bouts?.[key]?.onWin, chapter.bouts?.[key]?.onLoss]).filter(Boolean)]);
  for (const id of needed) if (!scenes[id]) report.error(file, `scenes`, `the scene "${id}" is used by the chapter but not written.`);
  const reached = new Set([...needed, ...(context.handoffScenes.get(chapter.id) ?? [])]);
  for (const [id, scene] of Object.entries(scenes)) {
    for (const variant of scene.variants ?? []) { reached.add(variant.scene); if (!scenes[variant.scene]) report.error(file, `scenes.${id}.variants`, `"${variant.scene}" is not a scene in this script.`); checkCondition(report, file, `scenes.${id}.variants.when`, variant.when); }
    checkStaging(report, context, file, `scenes.${id}`, scene);
    const cast = scene.cast ?? [];
    for (const [index, member] of cast.entries()) checkPose(report, file, `scenes.${id}.cast[${index}].pose`, member.pose, context);
    for (const [index, beat] of (scene.beats ?? []).entries()) {
      const at = `scenes.${id}.beats[${index}]`;
      checkStaging(report, context, file, at, beat);
      if (beat.onstage !== undefined) checkOnstage(report, file, `${at}.onstage`, beat.onstage, cast);
      if (!BEAT_KINDS.includes(beat.kind)) report.error(file, `${at}.kind`, suggest(beat.kind, BEAT_KINDS, "a beat kind"));
      if (beat.text && beat.text.length > LIMITS.line) report.warn(file, `${at}.text`, `the line is ${beat.text.length} characters; it plays as ${splitLine(beat.text, LIMITS.line).length} beats of at most ${LIMITS.line} (split it yourself at a sentence break to choose where).`);
      if (beat.delivery && !BEAT_DELIVERIES.includes(beat.delivery)) report.error(file, `${at}.delivery`, suggest(beat.delivery, BEAT_DELIVERIES, "a caption delivery"));
      if (beat.speaker && !context.speakerIds.has(beat.speaker)) report.error(file, `${at}.speaker`, `"${beat.speaker}" is not a fighter, a speaker in content/story/speakers.json or a package alias. Did you mean "${closest(beat.speaker, context.speakerIds)}"?`);
      checkCondition(report, file, `${at}.when`, beat.when);
      checkPose(report, file, `${at}.pose`, beat.pose, context);
      if (beat.reveals && !context.refs.canonEvents.has(beat.reveals)) report.error(file, `${at}.reveals`, `"${beat.reveals}" is not a canon event in docs/story/events.json.`);
      if (beat.kind === "choice") {
        const options = beat.options ?? [];
        if (options.length < 2 || options.length > 3) report.error(file, at, "a story choice has 2 or 3 options.");
        options.forEach((option, optionIndex) => {
          checkEffects(report, context, file, `${at}.options[${optionIndex}].effects`, option.effects, { allowWorld: true });
          if (option.goto) { reached.add(option.goto); if (!scenes[option.goto]) report.error(file, `${at}.options[${optionIndex}].goto`, `"${option.goto}" is not a scene in this script.`); }
        });
      }
    }
  }
  for (const id of Object.keys(scenes)) if (!reached.has(id)) report.error(file, `scenes.${id}`, "this scene is never played: no story stop, bout or goto leads to it.");
}

function checkStaging(report, context, file, path, stage) {
  if (stage.backdrop && !context.refs.art.has(stage.backdrop)) report.warn(file, `${path}.backdrop`, `no art for "${stage.backdrop}" yet; the paper placeholder will show (asset request).`);
  if (stage.cue?.visual !== undefined && !VISUAL_CUES.includes(stage.cue.visual)) report.error(file, `${path}.cue.visual`, suggest(stage.cue.visual, VISUAL_CUES, "a visual cue"));
}

function checkOnstage(report, file, path, ids, cast) {
  if (!Array.isArray(ids)) return report.error(file, path, "list the IDs of the scene's cast members who are physically present on this beat.");
  if (new Set(ids).size !== ids.length) report.error(file, path, "list each onstage cast member once.");
  for (const id of ids) if (!cast.some((member) => member.id === id)) report.error(file, path, `"${id}" is not in the scene's cast.`);
}

// ---------- Chapters, arcs, the package ----------

function checkChapter(report, context, entry) {
  const { chapter } = entry;
  const dir = `chapters/${chapter.id}`;
  const file = `${dir}/chapter.json`;
  if (chapter.draft) report.error(file, "draft", "a draft chapter cannot ship.");
  if (chapter.status === "planned") { report.warn(file, "", "planned: listed on the arc, not playable until its board and script arrive."); return; }
  const fighter = (id, path) => { if (!context.refs.fighters.has(id)) report.error(file, path, `"${id}" is not a fighter's Catalog ID.`); };
  if (!chapter.bouts?.boss?.opponentId) report.error(file, "bouts.boss", "every chapter needs a boss with an opponentId.");
  for (const [index, id] of (chapter.bouts?.fights?.opponents ?? []).entries()) fighter(id, `bouts.fights.opponents[${index}]`);
  // A Boss fight (`bossProfileId`) faces that Boss profile: its opponentId is the profile, which the screens name and show.
  const opponent = (bout, path) => {
    if (!bout.bossProfileId) { fighter(bout.opponentId, `${path}.opponentId`); return; }
    if (bout.opponentId !== bout.bossProfileId) report.error(file, `${path}.opponentId`, "a Boss fight's opponentId is its bossProfileId.");
    if (!context.refs.bossProfiles?.has(bout.bossProfileId)) report.error(file, `${path}.bossProfileId`, `"${bout.bossProfileId}" is not a Boss profile the Second Printing deals.`);
  };
  if (chapter.bouts?.elite) opponent(chapter.bouts.elite, "bouts.elite");
  if (chapter.bouts?.boss?.opponentId) opponent(chapter.bouts.boss, "bouts.boss");
  const arc = context.arcOfChapter.get(chapter.id);
  if (arc && [chapter.bouts?.boss?.opponentId, chapter.bouts?.elite?.opponentId, ...(chapter.bouts?.fights?.opponents ?? [])].includes(arc.protagonistId)) report.error(file, "bouts", "the protagonist cannot fight themselves; pick another opponent.");
  checkCondition(report, file, "laps.gateOpens", chapter.laps?.gateOpens);
  for (const [index, mutation] of (chapter.laps?.mutations ?? []).entries()) checkEffects(report, context, file, `laps.mutations[${index}].effects`, mutation.effects);
  if (chapter.objective) checkEffects(report, context, file, "objective.reward", chapter.objective.reward);
  checkRewards(report, file, "rewards.firstClear", chapter.rewards?.firstClear);
  const page = chapter.consolation?.tornPage;
  if (page && (!page.id || !page.text)) report.error(file, "consolation.tornPage", "a Torn Page needs an id and its text.");
  if (page?.text && page.text.length > LIMITS.line) report.error(file, "consolation.tornPage.text", `the page is ${page.text.length} characters; the limit is ${LIMITS.line}.`);
  checkWorldChanges(report, context, file, chapter.worldChanges ?? []);
  for (const [index, id] of (chapter.retells ?? []).entries()) {
    const knownBy = context.refs.canonEvents.get(id);
    if (!knownBy) report.error(file, `retells[${index}]`, `"${id}" is not a canon event in docs/story/events.json.`);
    else if (arc && !knownBy.has(arc.protagonistId)) report.error(file, `retells[${index}]`, `the Bible does not list the protagonist ${arc.protagonistId} among ${id}'s participants or knownBy.`);
  }
  if (!entry.board) report.error(`${dir}/board.json`, "", "the chapter has no board; add board.json.");
  else checkBoard(report, context, `${dir}/board.json`, entry.board, chapter);
  if (!entry.script) report.error(`${dir}/script.json`, "", "the chapter has no script; add script.json.");
  else checkScript(report, context, `${dir}/script.json`, entry.script, chapter);
  checkPool(report, `${dir}/events.json`, entry.events ?? [], { chapter: true });
  if (arc?.format === "case") checkCase(report, file, chapter, entry.events ?? []);
}

/** The rank of a bout's difficulty (student, certified, master), or -1 when it names none. */
const difficultyRank = (bout) => DIFFICULTY_ORDER.indexOf(bout?.difficulty);

/**
 * A case's bar (rebuild doc §5.2): its own first-run and replay events, no shared decks on a run, a set piece that is
 * one of its placed story stops, and a verdict bout never easier than the fights.
 */
function checkCase(report, file, chapter, events) {
  const firstRun = events.filter((event) => !event.replayOnly && !event.chainOnly).length;
  const replays = events.filter((event) => event.replayOnly).length;
  if (firstRun < CASE_BAR.firstRun) report.error(file, "events", `a case needs at least ${CASE_BAR.firstRun} events of its own a first run can meet; it has ${firstRun}.`);
  if (replays < CASE_BAR.replayOnly) report.error(file, "events", `a case needs at least ${CASE_BAR.replayOnly} replay-only events of its own; it has ${replays}.`);
  const mix = chapter.events?.mix ?? {};
  if ((mix.act ?? 0) > 0 || (mix.global ?? 0) > 0 || !(mix.chapter > 0)) report.error(file, "events.mix", "a case draws only its own events: { \"chapter\": 1, \"act\": 0, \"global\": 0 }.");
  const stops = new Set((chapter.storyStops ?? []).map((stop) => stop.scene));
  if (!chapter.setPiece?.scene) report.error(file, "setPiece", "a case names its set piece: { \"scene\": \"<one of its story stops>\", \"label\": \"...\" }.");
  else if (!stops.has(chapter.setPiece.scene)) report.error(file, "setPiece.scene", `"${chapter.setPiece.scene}" is not one of this case's story stops (${[...stops].join(", ")}).`);
  const bouts = chapter.bouts ?? {};
  const boss = difficultyRank(bouts.boss);
  if (boss < 0) report.error(file, "bouts.boss.difficulty", `a case sets its verdict bout's difficulty: one of ${DIFFICULTY_ORDER.join(", ")}.`);
  const fights = difficultyRank(bouts.fights);
  if (bouts.fights && fights < 0) report.error(file, "bouts.fights.difficulty", `a case sets its fights' difficulty: one of ${DIFFICULTY_ORDER.join(", ")}.`);
  else if (boss >= 0 && fights > boss) report.error(file, "bouts.boss.difficulty", `the verdict bout (${bouts.boss.difficulty}) is easier than the fights (${bouts.fights.difficulty}); the verdict is never the easiest bout.`);
  // The elite is an optional detour (often a Boss Blitz boss on its own terms), so it may be the hardest bout of the case.
  if (bouts.elite && difficultyRank(bouts.elite) < 0 && !Number.isInteger(bouts.elite.difficultySteps)) report.error(file, "bouts.elite", "a case sets its elite's difficulty or difficultySteps.");
}

/**
 * A hand-off to the next lead (SM2-097, SM2-218): a real arc, its condition, and the chapter it starts on (one of that
 * arc's) with the perspective switch scene written in that chapter's script.
 */
function checkHandoff(report, context, file, path, next) {
  const to = context.arcs.get(next.arcId);
  if (!to) { report.error(file, `${path}.arcId`, `"${next.arcId}" is not an arc in this package.`); return; }
  checkCondition(report, file, `${path}.when`, next.when);
  if (next.chapterId && !(to.chapters ?? []).includes(next.chapterId)) report.error(file, `${path}.chapterId`, `"${next.chapterId}" is not a chapter of ${next.arcId}.`);
  const chapterId = next.chapterId ?? to.chapters?.[0];
  if (next.scene && !context.chapters.get(chapterId)?.script?.scenes?.[next.scene]) report.error(file, `${path}.scene`, `the hand-off scene "${next.scene}" is not written in chapters/${chapterId}/script.json.`);
  if (next.tease && next.tease.length > LIMITS.line) report.error(file, `${path}.tease`, `the tease is ${next.tease.length} characters; the limit is ${LIMITS.line}.`);
}

function checkArc(report, context, arc) {
  const file = `arcs/${arc.id}.json`;
  if (!context.refs.fighters.has(arc.protagonistId)) report.error(file, "protagonistId", `"${arc.protagonistId}" is not a fighter's Catalog ID.`);
  const [low, high] = arc.format === "case" ? [1, 1] : LIMITS.arcChapters;
  if (arc.format !== undefined && arc.format !== "case") report.error(file, "format", `"${arc.format}" is not an arc format; the one format is "case" (one hand-made board).`);
  if ((arc.chapters ?? []).length < low || arc.chapters.length > high) report.error(file, "chapters", arc.format === "case" ? `a case is one chapter; this one lists ${(arc.chapters ?? []).length}.` : `an arc has ${low} to ${high} chapters; this one lists ${(arc.chapters ?? []).length}.`);
  for (const [index, id] of (arc.chapters ?? []).entries()) if (!context.chapters.has(id)) report.error(file, `chapters[${index}]`, `"${id}" has no chapters/${id}/chapter.json.`);
  for (const [index, next] of (arc.next ?? []).entries()) checkHandoff(report, context, file, `next[${index}]`, next);
  checkCondition(report, file, "opensAfter", arc.opensAfter);
  checkRewards(report, file, "rewards.onComplete", arc.rewards?.onComplete);
}

/** The hand-off scenes each chapter plays first when an arc hands over to it ({ chapterId: [sceneId] }). */
function handoffScenes(arcs) {
  const scenes = new Map();
  for (const arc of arcs.values()) for (const next of arc.next ?? []) {
    const chapterId = next.chapterId ?? arcs.get(next.arcId)?.chapters?.[0];
    if (next.scene && chapterId) scenes.set(chapterId, [...(scenes.get(chapterId) ?? []), next.scene]);
  }
  return scenes;
}

/** The board shapes a package's playable chapters use, for the topology report (§3.1: at least four in a demo). */
export function topologyReport(raw) {
  const shapes = {};
  for (const entry of raw.chapters ?? []) if (entry.board) shapes[entry.board.topology] = [...(shapes[entry.board.topology] ?? []), entry.chapter.id];
  return shapes;
}

/**
 * Checks a raw Story Package against `refs` ({ fighters, speakers, cards, canonEvents: Map(id -> Set of fighters),
 * art, cardPools }). Returns { errors, warnings }.
 */
export function checkPackage(raw, refs) {
  const meta = raw.package ?? {};
  const report = collector(meta.id ?? "(package)");
  for (const key of ["id", "title", "version", "schemaVersion"]) if (meta[key] === undefined) report.error("package.json", key, `the package needs a ${key}.`);
  const arcs = new Map((raw.arcs ?? []).map((arc) => [arc.id, arc]));
  const chapters = new Map((raw.chapters ?? []).map((entry) => [entry.chapter.id, entry]));
  const events = packageEvents(raw);
  const eventIds = new Map();
  for (const { pool, event } of events) { if (eventIds.has(event.id)) report.error("events", event.id, `the event id is used twice (${eventIds.get(event.id)} and ${pool}).`); eventIds.set(event.id, pool); }
  const arcOfChapter = new Map();
  for (const arc of arcs.values()) for (const id of arc.chapters ?? []) arcOfChapter.set(id, arc);
  const context = {
    refs, arcs, chapters, arcOfChapter, events: eventIds, cardPools: new Set([...refs.cardPools, ...Object.keys(meta.cardPools ?? {})]),
    deskItems: new Set((raw.deskItems ?? []).map((item) => item.id)), dice: new Set((raw.dice ?? []).map((die) => die.id)), curses: new Set(Object.keys(meta.curses ?? {})),
    // A script may name a speaker by Catalog ID, by speakers.json id, or by one of the package's aliases (e.g. "LEAD").
    speakerIds: new Set([...refs.fighters, ...refs.speakers, ...Object.keys(meta.aliases ?? {})]),
    handoffScenes: handoffScenes(arcs), worldIds: new Set(),
  };
  for (const id of meta.saga?.arcs ?? []) if (!arcs.has(id)) report.error("package.json", "saga.arcs", `"${id}" has no arcs/${id}.json.`);
  for (const [alias, id] of Object.entries(meta.aliases ?? {})) if (!refs.fighters.has(id) && !refs.speakers.has(id)) report.error("package.json", `aliases.${alias}`, `"${id}" is not a fighter or a speaker.`);
  for (const arc of arcs.values()) checkArc(report, context, arc);
  for (const entry of chapters.values()) { checkChapter(report, context, entry); if (!arcOfChapter.has(entry.chapter.id)) report.warn(`chapters/${entry.chapter.id}/chapter.json`, "", "no arc lists this chapter."); }
  const fileOf = (pool) => (pool.startsWith("chapter:") ? `chapters/${pool.slice(8)}/events.json` : pool === "global" ? "events/global.json" : pool.startsWith("set:") ? `events/sets/${pool.slice(4)}.json` : `events/act-${pool.slice(4)}.json`);
  // Event sets (seasonal or switched in data): their own fields, their perks, and each set's mix of voices.
  for (const [file, set] of Object.entries(raw.events?.sets ?? {})) {
    const where = `events/sets/${file}.json`;
    for (const [path, message] of setProblems(set)) report.error(where, path, message);
    if (set.id && set.id !== file) report.error(where, "id", `the set's id "${set.id}" must match its file name "${file}".`);
    for (const [index, perk] of (set.perks ?? []).entries()) { if (!perk.id || !perk.name) report.error(where, `perks[${index}]`, "a perk needs an id and a name."); checkEffects(report, context, where, `perks[${index}].effects`, perk.effects); }
    checkPool(report, where, set.events ?? []);
  }
  for (const { pool, event } of events) checkEvent(report, context, fileOf(pool), event.id, event);
  for (const cycle of chainCycles(events)) report.error("events", cycle[0], `the event chain loops: ${cycle.join(" -> ")}.`);
  for (const [pool, list] of Object.entries({ global: raw.events?.global ?? [], ...Object.fromEntries(Object.entries(raw.events?.acts ?? {}).map(([act, entries]) => [`act:${act}`, entries])) })) checkPool(report, fileOf(pool), list);
  checkPerks(report, context, raw.perks ?? []);
  const shapes = Object.keys(topologyReport(raw));
  const playable = (raw.chapters ?? []).filter((entry) => entry.board).length;
  if (playable >= LIMITS.topologies && shapes.length < LIMITS.topologies) report.warn("chapters", "board.topology", `the playable chapters use ${shapes.length} board shape(s) (${shapes.join(", ")}); use at least ${LIMITS.topologies} so boards feel different (§3.1).`);
  for (const [index, outcome] of (meta.rules?.eventLandings ?? []).entries()) if (!QUIET_LANDINGS.includes(outcome)) report.error("package.json", `rules.eventLandings[${index}]`, suggest(outcome, QUIET_LANDINGS, "a quiet landing"));
  for (const [index, mutation] of (meta.rules?.lapMutations ?? []).entries()) checkEffects(report, context, "package.json", `rules.lapMutations[${index}].effects`, mutation.effects);
  for (const [index, item] of (raw.deskItems ?? []).entries()) checkEffects(report, context, "deskItems.json", `[${index}].effects`, item.effects);
  for (const [index, die] of (raw.dice ?? []).entries()) {
    if (die.type === "wheel") { if (!(die.segments ?? []).length) report.error("dice.json", `[${index}].segments`, "a wheel needs segments."); }
    else if (!(die.faces ?? []).length || die.faces.some((face) => !Number.isInteger(face) || face < 1)) report.error("dice.json", `[${index}].faces`, "a die's faces are whole numbers of 1 or more.");
    if (die.choose && !(Array.isArray(die.choose) && die.choose.length === 2 && die.choose.every((face) => Number.isInteger(face) && face >= 1) && die.choose[0] <= die.choose[1])) report.error("dice.json", `[${index}].choose`, "choose is [lowest, highest] face the player may pick, e.g. [1, 6].");
    if (die.becomes && die.becomes !== "d6" && !(raw.dice ?? []).some((other) => other.id === die.becomes)) report.error("dice.json", `[${index}].becomes`, `"${die.becomes}" is not a die in dice.json (or d6).`);
    if (die.companion && die.becomes) report.error("dice.json", `[${index}]`, "a companion die is thrown every turn, so it cannot be spent (`becomes`).");
  }
  return { errors: report.errors, warnings: report.warnings };
}
