// Which size of a fighter sprite this screen needs. Every sprite ships at its full canvas (1147x1372) and as a
// half-size twin (574x686, made by the art intake into sprites/half/). The build serves the twin next to the full file
// as "<file>.half.webp" (the fighter-sprite-sizes plugin in vite.config.ts), so the choice costs no extra URL list.
// Pure, so it is tested in Node. Measurements behind the numbers: docs/art/sprite-audit-2026-12.md.

/** The half-size twin's height in pixels. */
export const HALF_SPRITE_HEIGHT = 686;
/** How far a twin may be scaled up before it looks soft: 15% is not visible on a paper cut-out. */
const UPSCALE_TOLERANCE = 1.15;
/**
 * The tallest a sprite is drawn, as a share of the viewport: the Story stage's actor (46% of the height, or 48% of the
 * width at the sprite's 1147:1372 shape, so 0.58 of the width), which is larger than the mat's standee and the bout
 * reel's at every size measured.
 */
const HEIGHT_SHARE = 0.46;
const WIDTH_SHARE = 0.58;

export type SpriteScale = "half" | "full";
type Viewport = { width: number; height: number; dpr: number };

/** "half" when the twin covers the largest sprite this viewport draws, in device pixels; else "full". */
export function spriteScaleFor({ width, height, dpr }: Viewport): SpriteScale {
  const tallest = Math.min(height * HEIGHT_SHARE, width * WIDTH_SHARE) * Math.max(1, dpr);
  return tallest <= HALF_SPRITE_HEIGHT * UPSCALE_TOLERANCE ? "half" : "full";
}

/** The scale for this browser window, read once: a sprite set does not change size mid-bout. Full outside a browser. */
export function currentSpriteScale(): SpriteScale {
  if (typeof window === "undefined" || !window.innerWidth) return "full";
  return spriteScaleFor({ width: window.innerWidth, height: window.innerHeight, dpr: window.devicePixelRatio || 1 });
}

/** The URL of a sprite's half-size twin: the same file name with ".half.webp" (the build and dev server both serve it). */
export const halfSpriteUrl = (url: string) => url.replace(/\.(webp|png)(\?.*)?$/i, ".half.webp$2");
