// World Changes (framework §1.3): the story changes the game. A World Change is data on a chapter: it fires once, when
// the chapter is first won (`when: "win"`, the default) or when a beat that reveals a canon event is shown
// (`when: { revealed: "<canon event id>" }`), and is written to the Saga's `world` record. Every effect sets world state through
// this module; every consumer, inside or outside Story Mode, reads it through engine/world-flags.mjs. The engine knows
// effect kinds, never a World Change, event or flag by name. Pure: the Saga passed in is never changed.

/** The effect kinds a World Change may carry (framework §1.3). The outside-Story kinds name content gated on a flag. */
export const WORLD_EFFECT_KINDS = /* @__PURE__ */ Object.freeze([
  "flag.set", "location.variant", "eventPool.add", "jobBoard.add", "ladder.eventAdd", "banter.add", "home.pin", "bulletin.post", "careerReward",
]);
/** Kinds whose content lives in another mode's data, gated there by `requires: { worldFlag }`. */
export const OUTSIDE_KINDS = /* @__PURE__ */ Object.freeze(["location.variant", "jobBoard.add", "ladder.eventAdd", "banter.add", "home.pin"]);

export const emptyWorld = () => ({ revealed: [], applied: [], flags: [], variants: {}, bulletins: [], pinned: [] });

/** The Saga's world record in its current shape (older saves held only `revealed` and `applied`). */
export function worldOf(saga) {
  const world = saga?.world ?? {};
  const list = (value) => (Array.isArray(value) ? value.filter((entry) => typeof entry === "string") : []);
  return {
    revealed: list(world.revealed), applied: list(world.applied), flags: list(world.flags),
    variants: world.variants && typeof world.variants === "object" ? { ...world.variants } : {},
    bulletins: Array.isArray(world.bulletins) ? world.bulletins.filter((entry) => entry && typeof entry.id === "string") : [],
    pinned: list(world.pinned),
  };
}

/** Every World Change in a package, with the chapter it belongs to. */
export function packageWorldChanges(pkg) {
  return [...pkg.chapters.values()].flatMap((chapter) => (chapter.worldChanges ?? []).map((change) => ({ ...change, chapterId: chapter.id })));
}

/** Whether a World Change is due: its chapter was won now, or a canon event it waits for has been revealed. */
function due(change, { chapterId, won, revealed }) {
  const when = change.when ?? "win";
  if (when === "win") return Boolean(won) && change.chapterId === chapterId;
  if (when?.revealed) return revealed.has(when.revealed);
  return false;
}

/**
 * Fires the World Changes now due, each once ever (keyed by id): a chapter's first win, or a canon event revealed by a
 * beat the player saw (shown or skipped). Returns the next Saga and the World Changes fired, each with its Bulletin
 * and the effects it applied, for the receipt to list.
 */
export function fireWorldChanges(pkg, saga, { chapterId = null, won = false, revealed = [] } = {}) {
  const world = worldOf(saga);
  const seen = new Set([...world.revealed, ...revealed]);
  const applied = new Set(world.applied);
  const fired = [];
  const rewards = [];
  for (const change of packageWorldChanges(pkg)) {
    if (applied.has(change.id) || !due(change, { chapterId, won, revealed: seen })) continue;
    applied.add(change.id);
    for (const effect of change.effects ?? []) applyWorldEffect(world, effect, change, rewards);
    const bulletin = { id: change.id, chapterId: change.chapterId, headline: change.bulletin?.headline ?? change.id, body: change.bulletin?.body ?? "", effects: change.effects ?? [] };
    world.bulletins.push(bulletin);
    fired.push(bulletin);
  }
  if (!fired.length && seen.size === world.revealed.length) return { saga, fired, rewards };
  return { saga: { ...saga, world: { ...world, revealed: [...seen], applied: [...applied] } }, fired, rewards };
}

function applyWorldEffect(world, effect, change, rewards) {
  if (effect.flag && String(effect.flag).startsWith("world.") && !world.flags.includes(effect.flag)) world.flags.push(effect.flag);
  if (effect.kind === "location.variant" && effect.location && effect.variant) world.variants[effect.location] = effect.variant;
  if (effect.kind === "home.pin" && !world.pinned.includes(change.id)) world.pinned.push(change.id);
  if (effect.kind === "careerReward" && effect.reward) rewards.push({ key: `world:${change.id}`, rewards: [effect.reward] });
}

/** The canon events a run's scenes revealed: every beat with `reveals` in the scenes it saw. */
export function revealedBy(pkg, chapterId, scenes = []) {
  const chapter = pkg.chapters.get(chapterId);
  return scenes.flatMap((id) => (chapter?.script?.scenes?.[id]?.beats ?? []).map((beat) => beat.reveals).filter(Boolean));
}
