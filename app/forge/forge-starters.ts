// The art desk's one-tap starting points: the stage presets (compositions of the cast and props) and the backdrops
// behind the art. Both are menu data (content/card-forge.json), cleaned through the same rules as any scene. Whole cards
// to start from are the recipes (app/forge/forge-flow.ts).
import { FORGE_MENU } from "./card-forge.ts";
import { cleanScene, type Scene } from "./forge-scene.ts";

export const STAGE_PRESETS = FORGE_MENU.stagePresets.map((preset) => ({ id: preset.id, label: preset.label, scene: cleanScene(preset.scene) }));
export const BACKDROPS = FORGE_MENU.backdrops;
/** The backdrop that means "none": the card's own paper. */
export const PLAIN_BACKDROP = BACKDROPS[0].id;

/** A preset composition placed on the current backdrop. */
export const withPreset = (scene: Scene, preset: Scene): Scene => ({ ...preset, ...(scene.backdrop ? { backdrop: scene.backdrop } : {}) });
/** The scene with another backdrop; the plain one is stored as no backdrop at all. */
export const withBackdrop = (scene: Scene, backdrop: string): Scene => {
  const { backdrop: _old, ...rest } = scene;
  return backdrop === PLAIN_BACKDROP ? rest : { ...rest, backdrop };
};
