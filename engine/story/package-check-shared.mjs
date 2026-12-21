// The shared pieces of the Story Package validator (engine/story/package-check.mjs): its limits and vocabularies, the
// "did you mean" suggestion, the report collector, and the checks every file kind uses (poses, world changes, effects,
// conditions and rewards). Pure: plain data in, sentences into the report, no game state.
import { CONDITION_KEYS, unknownConditionKeys } from "./conditions.mjs";
import { CARD_DESTINATIONS, EFFECT_KINDS, FLAG_PREFIXES, IOU_DUE, MODIFIERS, NUMERIC_KINDS, TOKENS } from "./effects.mjs";
import { FIXED_KINDS, SPACE_KINDS, TRANSFORM_WHERE } from "./board.mjs";
import { REWARD_KINDS } from "./saga.mjs";
import { BOUT_KINDS } from "./bouts.mjs";
import { OUTSIDE_KINDS, WORLD_EFFECT_KINDS } from "./world.mjs";

export const LIMITS = /* @__PURE__ */ Object.freeze({ passingShare: 0.15, shortcuts: 1, topologies: 4, line: 140, arcChapters: [4, 6], boardTiles: [24, 40], chapterEvents: 12, replayOnly: 6, deliveryShare: 0.4, nonNumericShare: 0.5, gambleHp: -6, gambleReceipts: -5, junctionLook: 12, perks: 40 });
export const BEAT_KINDS = /* @__PURE__ */ Object.freeze(["caption", "line", "action", "choice", "cut", "illustration"]);
export const VISUAL_CUES = /* @__PURE__ */ Object.freeze(["impact", "reveal", "quiet"]);
export const BEAT_DELIVERIES = /* @__PURE__ */ Object.freeze(["night_book", "minutes", "narrator_caption", "memo", "sticky_note", "overheard"]);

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

export const suggest = (word, options, noun) => `"${word}" is not ${noun}. Did you mean "${closest(word, options)}"? ${noun[0].toUpperCase()}${noun.slice(1).replace(/^an? /, "")}s: ${[...options].join(", ")}.`;

/** A pose must be one the fighter sprite packs know (an error: the screen would fall back without saying so). */
export function checkPose(report, file, path, pose, context) {
  const poses = context.refs.poses;
  if (pose === undefined || !poses?.size || poses.has(pose)) return;
  report.error(file, path, `"${pose}" is not a sprite pose. Did you mean "${closest(pose, poses)}"? (The poses are listed in app/mat/pose-ids.ts.)`);
}

/** Where each outside-Story kind's content lives, and the list on the effect that names it (framework §1.3). */
const OUTSIDE_CONTENT = { "jobBoard.add": ["jobContracts", "contracts", "content/job-board.json"], "ladder.eventAdd": ["ladderEvents", "events", "content/field-test.json"], "banter.add": ["banterLines", "lines", "content/world-banter.json"] };

/**
 * A chapter's World Changes: unique ids, `when` a win or a canon event reveal, known effect kinds, world. flags, and
 * outside content that exists and is gated (`requires.worldFlag`) on a flag this same change sets.
 */
export function checkWorldChanges(report, context, file, changes) {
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
export function collector(packageId) {
  const errors = [];
  const warnings = [];
  const line = (file, path, message) => `${packageId}/${file}${path ? ` ${path}` : ""}: ${message}`;
  return { errors, warnings, error: (file, path, message) => errors.push(line(file, path, message)), warn: (file, path, message) => warnings.push(line(file, path, message)) };
}

// ---------- Effects and conditions (the one schema each) ----------

export function checkCondition(report, file, path, condition) {
  if (condition === undefined || condition === null) return;
  if (typeof condition !== "object" || Array.isArray(condition)) { report.error(file, path, "a condition must be an object, e.g. { \"flag\": \"arc.met-the-mentor\" }."); return; }
  for (const key of unknownConditionKeys(condition)) report.error(file, `${path}.${key}`, suggest(key.split(".").at(-1).replace(/\[\d+\]$/, ""), CONDITION_KEYS, "a condition"));
}

export function checkEffects(report, context, file, path, effects, { allowWorld = false } = {}) {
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

export function checkRewards(report, file, path, rewards) {
  (rewards ?? []).forEach((reward, index) => {
    if (!REWARD_KINDS.includes(reward.kind)) report.error(file, `${path}[${index}].kind`, suggest(reward.kind, REWARD_KINDS, "a career reward kind"));
    if (reward.kind === "forgeMaterial" && (!reward.id || !(reward.amount > 0))) report.error(file, `${path}[${index}]`, "a forgeMaterial reward needs the Forge material id and a positive amount.");
  });
}
