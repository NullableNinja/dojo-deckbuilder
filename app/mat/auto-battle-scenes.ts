// The backdrop art behind an auto-battle reel, chosen from the bout's seed.
const SCENES = [
  "brass-bell-calibration-bay",
  "noodle-license-night-market",
  "rooftop-wind-form-range",
  "ferret-inspection-tunnel",
  "fold-certification-greenhouse",
  "municipal-gong-impound",
  "awning-safety-test-deck",
  "rubber-stamp-foundry",
  "paper-crane-landing-pad",
  "hearing-room-b",
  "black-belt-dye-works",
  "ballot-box-sparring-hall",
] as const;

const SCENE_IMAGES = import.meta.glob<string>("../assets/auto-battle-scenes/*.webp", {
  eager: true, query: "?url&no-inline", import: "default",
});

/** One backdrop for the entire bout, chosen from its saved seed so taking over or reloading cannot change it. */
export function autoBattleScene(seed: number | undefined) {
  if (seed === undefined || !Number.isSafeInteger(seed)) return null;
  const index = ((seed % SCENES.length) + SCENES.length) % SCENES.length;
  const id = SCENES[index];
  const url = SCENE_IMAGES[`../assets/auto-battle-scenes/${id}.webp`];
  return url ? { id, url } : null;
}
