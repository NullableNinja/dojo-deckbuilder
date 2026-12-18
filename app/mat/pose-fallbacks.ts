// The closest substitutes for a pose a fighter has not drawn, best first (then Ready Stance, then the portrait), from
// content/fighter-poses/fallbacks.json. Its own small module because every page that shows a sprite needs it (the
// Story board among them), while the acting rules (app/mat/pose-map.ts) are only for the mat and the bout reel.
import data from "../../content/fighter-poses/fallbacks.json" with { type: "json" };
import type { PoseId } from "./pose-ids.ts";

export const POSE_FALLBACKS = data.fallbacks as Partial<Record<PoseId, PoseId[]>>;
