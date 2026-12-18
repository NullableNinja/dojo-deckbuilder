// Story stops on the board (framework §2.4 and §3.4): a scene resolves through its `variants`, plays its beats, and
// any `choice` beat applies the chosen option's effects (and may `goto` another scene). The app plays the beats; the
// engine only checks the picks it is sent and applies their effects, so a story choice is replayed exactly.
import { conditionMet } from "./conditions.mjs";
import { applyEffects } from "./effects.mjs";
import { resolveScene } from "./package.mjs";
import { runFacts } from "./run-state.mjs";

const chapterOf = (env, state) => env.pkg.chapters.get(state.chapterId);

/** The scenes a stop can play: the resolved scene and every scene its choices `goto`, in order, each once. */
export function sceneTree(env, state, sceneId) {
  const chapter = chapterOf(env, state);
  const met = (condition) => conditionMet(condition, runFacts(env, state));
  const seen = new Set();
  const tree = [];
  const visit = (id) => {
    const resolved = resolveScene(chapter, id, met);
    // A `goto` may lead back to an earlier scene (§2.4 allows a cycle with a choice in it), so each plays once.
    if (!resolved || seen.has(resolved.id)) return;
    seen.add(resolved.id);
    tree.push(resolved);
    for (const beat of resolved.scene.beats ?? []) for (const option of beat.options ?? []) if (option.goto) visit(option.goto);
  };
  visit(sceneId);
  return tree;
}

/** The choice beats a stop's scenes hold (what the player may be asked), with where each lives. */
export function sceneChoices(env, state, sceneId) {
  return sceneTree(env, state, sceneId).flatMap(({ id, scene }) => (scene.beats ?? [])
    .filter((beat) => beat.kind === "choice").map((beat) => ({ scene: id, beat: beat.id, prompt: beat.prompt, when: beat.when ?? null, options: beat.options.map((option) => option.label) })));
}

/** Plays a stop's scene for the run: checks and applies the picks, and marks every scene played as seen. */
export function finishScene(env, state, sceneId, picks, log) {
  const tree = sceneTree(env, state, sceneId);
  const byId = new Map(tree.map((entry) => [entry.id, entry.scene]));
  // Story stops are counted by the stop's own scene id (board.mjs, run-state.mjs), not the variant that played,
  // so both ids are marked seen.
  const played = new Set([sceneId, tree[0]?.id].filter(Boolean));
  for (const pick of picks ?? []) {
    const beat = byId.get(pick.scene)?.beats?.find((entry) => entry.id === pick.beat && entry.kind === "choice");
    const option = beat?.options?.[pick.option];
    if (!option) throw new Error(`No choice ${pick.scene}/${pick.beat}#${pick.option} in this scene`);
    // The engine, not the app, decides what was shown: a pick of a choice its `when` hides now is refused, so a replay
    // cannot apply effects the player was never offered.
    if (!conditionMet(beat.when, runFacts(env, state))) throw new Error(`Choice ${pick.scene}/${pick.beat} is not shown now`);
    log.push({ kind: "storyChoice", scene: pick.scene, beat: pick.beat, option: pick.option });
    applyEffects(env, state, option.effects ?? [], log);
    if (option.goto) played.add(option.goto);
    played.add(pick.scene);
  }
  for (const id of played) if (!state.seenScenes.includes(id)) state.seenScenes.push(id);
  for (const { id } of tree) if (played.has(id) && !state.seenScenes.includes(id)) state.seenScenes.push(id);
  log.push({ kind: "sceneSeen", scene: sceneId });
}
