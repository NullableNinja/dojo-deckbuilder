// The Card Forge's art: a scene of layers on the card's 4:3 art box. Each layer is a cast member (Alice, Bob, Formless,
// the dummy) in a pose, or an office prop; each has a position, a size and a facing, and the layer order sets what is
// in front. Plain data, kept in the design and its share code; rendered by app/forge/forge-scene-view.tsx.
//
// Pure data and rules here; the cast poses and props found from files live in app/forge/forge-assets.ts.

export type SceneLayer = {
  kind: "cast" | "prop";
  /** A cast file name ("alice") or a prop slug ("coffee-mug"). */
  id: string;
  /** A pose of the cast member (a file in its folder), or null for its standing pose. */
  pose: string | null;
  /** Where the layer's bottom centre sits, as a share of the art box (0..1). */
  x: number; y: number;
  /** Size against the layer's natural size on the card (1 = natural). */
  scale: number;
  /** Mirrored left to right. */
  flip: boolean;
};
/** The layers, front last, and the paper behind them (a backdrop id from the Forge menu; none is plain). */
export type Scene = { layers: SceneLayer[]; backdrop?: string };

export const MAX_LAYERS = 6;
/** The pose a cast member stands in when none is chosen (a file name in its actor pack). */
export const DEFAULT_POSE = "ready";
export const SCALE_RANGE = { min: 0.3, max: 2.5 };
/** A layer's height at scale 1, as a share of the art box height. */
export const NATURAL_HEIGHT: Record<SceneLayer["kind"], number> = { cast: 0.95, prop: 0.45 };

const clamp = (value: unknown, min: number, max: number, fallback: number) => { const number = Number(value); return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback; };
const SLUG = /^[a-z0-9][a-z0-9_-]{0,47}$/;
const round = (value: number) => Math.round(value * 1000) / 1000;

/** A scene within bounds, whatever it came from; layers whose files are missing are kept (they may arrive later). */
export function cleanScene(raw: unknown): Scene {
  const layers = Array.isArray((raw as Scene | null)?.layers) ? (raw as Scene).layers : [];
  const backdrop = String((raw as Scene | null)?.backdrop ?? "");
  return {
    ...(SLUG.test(backdrop) ? { backdrop } : {}),
    layers: layers.slice(0, MAX_LAYERS).filter((layer) => layer && (layer.kind === "cast" || layer.kind === "prop") && SLUG.test(String(layer.id))).map((layer) => ({
      kind: layer.kind, id: String(layer.id),
      pose: layer.kind === "cast" && typeof layer.pose === "string" && SLUG.test(layer.pose) ? layer.pose : null,
      x: round(clamp(layer.x, 0, 1, 0.5)), y: round(clamp(layer.y, 0, 1, 1)),
      scale: round(clamp(layer.scale, SCALE_RANGE.min, SCALE_RANGE.max, 1)),
      flip: Boolean(layer.flip),
    })),
  };
}

const CAST_FILE: Record<string, string> = { "ILL-ALICE": "alice", "ILL-BOB": "bob", "ILL-DUMMY": "dummy", "ILL-FORM": "form" };
/** A scene from the old cast picks (up to two cast ids): side by side, the second one facing the first. */
export function sceneFromCast(castIds: string[]): Scene {
  const ids = castIds.filter((id) => typeof id === "string").map((id) => CAST_FILE[id] ?? id).filter((id) => SLUG.test(id)).slice(0, 2);
  return { layers: ids.map((id, index) => ({ kind: "cast", id, pose: null, x: ids.length === 1 ? 0.5 : index === 0 ? 0.3 : 0.7, y: 1, scale: 1, flip: index === 1 })) };
}

/** A new layer, dropped in the middle (props a little higher, as if held). */
export const newLayer = (kind: SceneLayer["kind"], id: string): SceneLayer => ({ kind, id, pose: null, x: 0.5, y: kind === "prop" ? 0.78 : 1, scale: 1, flip: false });
