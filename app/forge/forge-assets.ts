// The Card Forge's pictures, found from files so new sprites need no code.
// - Actors (the cast in poses): app/assets/forge/actors-runtime/<actor>/<pose>.webp, web copies of the delivered actor
//   packs made by scripts/build-forge-props.py, with manifest.json beside them: each actor's display name (the game's
//   own: "Formless", "The Dummy") and each pose's name, family and search words, all data. Small thumbnails for the
//   pose sheet are in app/assets/forge/actors-thumbs/<actor>/<pose>.webp. "ready" is the default pose. An actor
//   without a pack falls back to its standing image in app/assets/editions/cast/<cast>.webp.
// - Props: app/assets/forge/props-runtime/<prop>.webp (same script).
// Every actor pose and prop shares one 1536 x 1152 (4:3) canvas with the subject standing on its bottom edge, the same
// shape as the card's art box, so layers line up by their bottom centre.
import actorManifest from "../assets/forge/actors-runtime/manifest.json";
import { DEFAULT_POSE, type SceneLayer } from "./forge-scene";
import type { PoseEntry, PoseFamily } from "./forge-pose-search";

export { DEFAULT_POSE };

const actorFiles = import.meta.glob<string>("../assets/forge/actors-runtime/*/*.webp", { eager: true, query: "?url", import: "default" });
// Never inlined (most are under the 4 KB inline limit): files the browser caches, fetched only when the sheet needs them.
const thumbFiles = import.meta.glob<string>("../assets/forge/actors-thumbs/*/*.webp", { eager: true, query: "?url&no-inline", import: "default" });
const standing = import.meta.glob<string>("../assets/editions/cast/*.webp", { eager: true, query: "?url", import: "default" });
const props = import.meta.glob<string>("../assets/forge/props-runtime/*.webp", { eager: true, query: "?url", import: "default" });
const fileName = (path: string) => path.split("/").at(-1)!.replace(/\.webp$/, "");
const folderName = (path: string) => path.split("/").at(-2)!;

type ManifestPose = { id: string; name: string; family?: string; words?: string[] };
type ActorManifest = { families: PoseFamily[]; actors: Record<string, { name: string; poses: ManifestPose[] }> };
const MANIFEST = actorManifest as ActorManifest;
const NAMES = MANIFEST.actors;
/** The pose sheet's filter chips, in the manifest's order. */
export const POSE_FAMILIES: PoseFamily[] = MANIFEST.families ?? [];

export type CastPose = PoseEntry & { url: string; thumb: string };
export type CastMember = { id: string; name: string; url: string; poses: CastPose[] };
const fileIn = (files: Record<string, string>, actor: string, pose: string) => Object.entries(files).find(([path]) => folderName(path) === actor && fileName(path) === pose)?.[1];
/** Each cast member, with its poses (the actor pack's, in the manifest's order, the ready stance first) and its default picture. */
export const CAST_MEMBERS: CastMember[] = [...new Set([...Object.keys(actorFiles).map(folderName), ...Object.keys(standing).map(fileName)])].map((id) => {
  const listed = NAMES[id]?.poses ?? [];
  const poses: CastPose[] = Object.entries(actorFiles).filter(([path]) => folderName(path) === id).map(([path, url]) => {
    const pose = fileName(path);
    const entry = listed.find((candidate) => candidate.id === pose);
    return { id: pose, name: entry?.name ?? titleCase(pose), family: entry?.family ?? "", words: entry?.words ?? [], url, thumb: fileIn(thumbFiles, id, pose) ?? url };
  });
  const order = listed.map((pose) => pose.id);
  poses.sort((a, b) => (a.id === DEFAULT_POSE ? -1 : b.id === DEFAULT_POSE ? 1 : order.indexOf(a.id) - order.indexOf(b.id)));
  const ready = poses.find((pose) => pose.id === DEFAULT_POSE) ?? poses[0];
  const legacy = Object.entries(standing).find(([path]) => fileName(path) === id)?.[1];
  return { id, name: NAMES[id]?.name ?? titleCase(id), url: ready?.url ?? legacy ?? "", poses };
}).filter((member) => member.url).sort((a, b) => a.name.localeCompare(b.name));
export const PROPS = Object.entries(props).map(([path, url]) => ({ id: fileName(path), name: titleCase(fileName(path)), url })).sort((a, b) => a.name.localeCompare(b.name));

function titleCase(slug: string) {
  return slug.replace(/^\d+[-_ ]*/, "").replace(/[-_]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}
/** A pose's display name ("High punch"); the default pose when none is chosen. */
export function poseLabel(pose: string | null, memberId?: string) {
  const id = pose ?? DEFAULT_POSE;
  const member = memberId ? CAST_MEMBERS.find((entry) => entry.id === memberId) : null;
  return member?.poses.find((entry) => entry.id === id)?.name ?? (pose ? titleCase(pose) : "Ready stance");
}

/**
 * Whether a layer names a pose its cast member no longer has (an older design or share code): the card then shows
 * the member's ready stance, and the layer list says "pose retired" so the player knows why.
 */
export function poseRetired(layer: SceneLayer): boolean {
  if (layer.kind !== "cast" || !layer.pose) return false;
  const member = CAST_MEMBERS.find((entry) => entry.id === layer.id);
  return Boolean(member) && !member!.poses.some((pose) => pose.id === layer.pose);
}

/** The image for a layer, or undefined when its file is not here (an older share code, a removed sprite). */
export function layerUrl(layer: SceneLayer): string | undefined {
  if (layer.kind === "prop") return PROPS.find((prop) => prop.id === layer.id)?.url;
  const member = CAST_MEMBERS.find((entry) => entry.id === layer.id);
  return (layer.pose && member?.poses.find((pose) => pose.id === layer.pose)?.url) || member?.url;
}
