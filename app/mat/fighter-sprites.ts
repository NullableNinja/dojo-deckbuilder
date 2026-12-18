// Fighter sprites: named poses let a fighter on the mat change with the fight (Paper-Fu
// standee style) instead of always showing one image. Presentation only.
//
// Files live in app/assets/fighters/<fighter-slug>/sprites/, beside the fighter's portrait; the folder is the card name's
// slug (presentationSlug), with no aliases (see app/assets/fighters/README.md). File names are matched loosely:
// "ready-stance.webp", "01 Ready Stance.png" and "sensei-ducktape_strike-high.png" all work, and a bare number
// ("07.png") is read as the pose's place in the list below.
//
// Missing poses never break anything: a pose falls back to the closest pose the fighter has, then to any sprite
// the fighter has, then to the fighter's current portrait. A fighter with no sprites looks exactly as before.
// How poses are used is data in content/fighter-poses/: fallbacks.json (app/mat/pose-fallbacks.ts) and acting.json
// (moment frames, idle poses, the bout reel: app/mat/pose-map.ts).
// Phones load each sprite's half-size twin (app/mat/sprite-size.ts). Audit: docs/art/sprite-audit-2026-12.md.
import { fighterIllustrationUrl, presentationSlug, type ArtCard } from "../cards/card-art";
import { poseFromFileName, type PoseId } from "./pose-ids.ts";
import { ACTOR_POSES, EXAMINER_ACTORS } from "./examiner-actors";
import { POSE_FALLBACKS } from "./pose-fallbacks.ts";
import { currentSpriteScale, halfSpriteUrl, twinFormat } from "./sprite-size.ts";

export { POSES, type PoseId } from "./pose-ids.ts";
type SpriteSource = "sprite" | "stand-in" | "portrait";
export type ResolvedSprite = { url: string | undefined; source: SpriteSource; pose: PoseId | null };

const FALLBACK = POSE_FALLBACKS;

// The roster's sprite packs, and those of fighters dropped in content/additions/fighters/<slug>/sprites/.
const spriteModules = import.meta.glob<string>(["../assets/fighters/*/sprites/*.{webp,png}", "../../content/additions/fighters/*/sprites/*.{webp,png}"], { eager: true, query: "?url", import: "default" });

type FighterSprites = { poses: Partial<Record<PoseId, string>>; unmatched: string[] };
const SPRITES: Record<string, FighterSprites> = {};
// Phones get the half-size twin of every pack sprite (the build serves it beside the full file), as AVIF where the
// browser decodes it. The twin is chosen when a pose is resolved, so the AVIF check has run by then.
const twinned = new Set<string>();
const halfSize = currentSpriteScale() === "half";
const sized = (url: string) => (halfSize && twinned.has(url) ? halfSpriteUrl(url, twinFormat()) : url);
for (const [path, url] of Object.entries(spriteModules)) {
  const [, fighter, file] = path.match(/\/fighters\/([^/]+)\/sprites\/([^/]+)$/) ?? [];
  if (!fighter || !file) continue;
  const entry = SPRITES[fighter] ??= { poses: {}, unmatched: [] };
  const pose = poseFromFileName(file, fighter);
  // One file per pose; a WebP wins over a PNG master the art intake has not converted yet.
  if (pose && (!entry.poses[pose] || file.endsWith(".webp"))) { entry.poses[pose] = url; twinned.add(url); }
  else if (!pose) entry.unmatched.push(file);
}
// The Fundamentals' examiners use the Forge actor packs as their sprites (app/mat/examiner-actors.ts).
const actorModules = import.meta.glob<string>("../assets/forge/actors-runtime/*/*.webp", { eager: true, query: "?url", import: "default" });
for (const [examinerSlug, actor] of EXAMINER_ACTORS) {
  const entry = SPRITES[examinerSlug] ??= { poses: {}, unmatched: [] };
  for (const [path, url] of Object.entries(actorModules)) {
    const [, folder, file] = path.match(/actors-runtime\/([^/]+)\/([^/]+)\.webp$/) ?? [];
    if (folder === actor && ACTOR_POSES[file]) entry.poses[ACTOR_POSES[file] as PoseId] = url;
  }
}

const slugOf = (card: ArtCard) => presentationSlug(card.name);

/** The drawn poses for a fighter (empty when none). */
function spritesFor(card: ArtCard | null | undefined): FighterSprites {
  return (card && SPRITES[slugOf(card)]) || { poses: {}, unmatched: [] };
}


/** The image for a fighter in a pose: the drawn pose, else its closest drawn substitute, else the portrait. */
export function resolveSprite(card: ArtCard, pose: PoseId): ResolvedSprite {
  const { poses } = spritesFor(card);
  if (poses[pose]) return { url: sized(poses[pose]), source: "sprite", pose };
  const seen = new Set<PoseId>([pose]);
  const queue = [...(FALLBACK[pose] ?? [])];
  while (queue.length) {
    const next = queue.shift()!;
    if (seen.has(next)) continue;
    seen.add(next);
    if (poses[next]) return { url: sized(poses[next]), source: "stand-in", pose: next };
    queue.push(...(FALLBACK[next] ?? []));
  }
  const ready = poses["ready-stance"] ?? Object.values(poses)[0];
  if (ready) return { url: sized(ready), source: "stand-in", pose: poses["ready-stance"] ? "ready-stance" : (Object.keys(poses)[0] as PoseId) };
  return { url: fighterIllustrationUrl(card), source: "portrait", pose: null };
}


/** Whether a fighter's own sheet has this pose drawn (not a stand-in or the portrait). */
export const hasPoseDrawn = (card: ArtCard | null | undefined, pose: PoseId) => Boolean(card) && resolveSprite(card as ArtCard, pose).source === "sprite";
