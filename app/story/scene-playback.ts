import type { stageScene } from "./story-view.ts";

export type ScenePick = { scene: string; beat: string; option: number };
export type SceneCheckpoint = { root: string; scene: string; beat: string; picks: ScenePick[] };

/** Restore an in-scene position from stable beat IDs, including choices already made in this scene. */
export function scenePosition(script: ReturnType<typeof stageScene>, sceneId: string, saved?: SceneCheckpoint) {
  const first = { scene: script.first ?? sceneId, index: 0, picks: [] as ScenePick[] };
  if (!saved || saved.root !== sceneId || !Array.isArray(saved.picks)) return first;
  const index = script.beatsOf(saved.scene).findIndex(({ beat }) => beat.id === saved.beat);
  if (index < 0) return first;
  for (const pick of saved.picks) {
    if (!pick || !Number.isInteger(pick.option)) return first;
    const choice = script.beatsOf(pick.scene).find(({ beat }) => beat.id === pick.beat)?.choice;
    if (!choice?.options[pick.option]) return first;
  }
  return { scene: saved.scene, index, picks: saved.picks };
}

/** Roughly 225 words per minute, with time to orient on short text and stage directions. */
export function readTime(text: string) {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1800, Math.round(700 + 267 * words));
}
