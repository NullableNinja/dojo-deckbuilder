// Which size of a fighter sprite this screen needs. Every sprite ships at its full canvas (1147x1372) and as a
// half-size twin (574x686, made by the art intake into sprites/half/). The build serves the twin next to the full file
// as "<file>.half.webp" (the fighter-sprite-sizes plugin in vite.config.ts), so the choice costs no extra URL list.
// Each twin also ships as AVIF (about 40% smaller, within 40.5 dB of the WebP twin; scripts/build/art-derived.mjs),
// served as "<file>.half.avif"; a browser that decodes AVIF gets that one. Pure but for the one-off AVIF check, so it is
// tested in Node. Measurements behind the numbers: docs/art/sprite-audit-2026-12.md, docs/perf/mat-images-2026-12.md.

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

export type TwinFormat = "webp" | "avif";

/** The URL of a sprite's half-size twin: the same file name with ".half.webp" or ".half.avif" (the build and dev server serve both). */
export const halfSpriteUrl = (url: string, format: TwinFormat = "webp") => url.replace(/\.(webp|png)(\?.*)?$/i, `.half.${format}$2`);

// Whether this browser decodes AVIF: a one-pixel AVIF, tried once as soon as this module loads (well before a mat or
// a Story board asks for a sprite). Unknown counts as no.
const ONE_PIXEL_AVIF = "data:image/avif;base64,AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAADrbWV0YQAAAAAAAAAhaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAAAAAAAOcGl0bQAAAAAAAQAAAB5pbG9jAAAAAEQAAAEAAQAAAAEAAAETAAAAKAAAAChpaW5mAAAAAAABAAAAGmluZmUCAAAAAAEAAGF2MDFDb2xvcgAAAABqaXBycAAAAEtpcGNvAAAAFGlzcGUAAAAAAAAAAQAAAAEAAAAQcGl4aQAAAAADCAgIAAAADGF2MUOBAAwAAAAAE2NvbHJuY2x4AAEADQAGgAAAABdpcG1hAAAAAAAAAAEAAQQBAoMEAAAAMG1kYXQSAAoIGAAGiAhoNCAyGhlHh4Yhh5555oAAAJBAyRxhSytNj1FFTqSg";
let avifDecodes: boolean | null = null;
if (typeof Image !== "undefined") {
  const probe = new Image();
  probe.onload = () => { avifDecodes = probe.naturalWidth === 1; };
  probe.onerror = () => { avifDecodes = false; };
  probe.src = ONE_PIXEL_AVIF;
}
let chosenFormat: TwinFormat | null = null;

/** The twin format for this session, fixed at its first use, so a pose is never fetched in both formats. */
export function twinFormat(): TwinFormat {
  chosenFormat ??= avifDecodes ? "avif" : "webp";
  return chosenFormat;
}
