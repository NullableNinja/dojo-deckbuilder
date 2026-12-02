import { fighterIllustrationUrl, presentationSlug, type ArtCard } from "./card-art";
import { POSES, fallbackPose, indexSpriteFiles, type PoseId } from "./fighter-pose-standard.ts";
export { POSES, poseName, poseFromFileName, poseForMoment, restingPose, type PoseId, type PoseMoment } from "./fighter-pose-standard.ts";

export type SpriteSource = "sprite" | "stand-in" | "portrait";
export type ResolvedSprite = { url: string | undefined; source: SpriteSource; pose: PoseId | null };

const spriteModules = import.meta.glob<string>("./assets/sprites/*/*.{webp,png}", { eager: true, query: "?url", import: "default" });
const filesByFighter: Record<string, [string, string][]> = {};
for (const [path, url] of Object.entries(spriteModules)) {
  const [, fighter, file] = path.match(/\/sprites\/([^/]+)\/([^/]+)$/) ?? [];
  if (fighter && file) (filesByFighter[fighter] ??= []).push([file, url]);
}
const SPRITES = new Map(Object.entries(filesByFighter).map(([fighter, files]) => [fighter, indexSpriteFiles(files, fighter)]));
const EMPTY = indexSpriteFiles([]);

export function spritesFor(card: ArtCard | null | undefined) {
  return (card && SPRITES.get(presentationSlug(card.name))) || EMPTY;
}

export function drawnPoseCount(card: ArtCard) {
  const { poses } = spritesFor(card);
  return POSES.filter(({ id }) => Boolean(poses[id])).length;
}

export function hasSprites(card: ArtCard | null | undefined) {
  return Object.keys(spritesFor(card).poses).length > 0;
}

export function resolveSprite(card: ArtCard, wanted: PoseId): ResolvedSprite {
  const { poses } = spritesFor(card);
  const pose = fallbackPose(poses, wanted);
  if (pose) return { url: poses[pose], source: pose === wanted ? "sprite" : "stand-in", pose };
  return { url: fighterIllustrationUrl(card), source: "portrait", pose: null };
}
