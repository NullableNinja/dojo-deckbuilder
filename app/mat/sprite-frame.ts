// Where a fighter actually stands inside their sprite canvas. Sprite sheets are drawn on large transparent canvases
// with different margins from fighter to fighter, so two fighters in the same box can look different sizes and
// heights. Measuring the visible (non-transparent) bounds of a fighter's Ready Stance once lets a mat scale and
// anchor every pose of that fighter the same way: both fighters stand equally tall, feet on the same line, while
// each pose keeps its own shape relative to the stance. Presentation only; measured once per image and cached.
import { useEffect, useState } from "react";

/** The visible figure inside the canvas, as fractions of its width and height, plus the canvas aspect (w / h). */
type SpriteBounds = { top: number; bottom: number; left: number; right: number; aspect: number };

const SAMPLE_WIDTH = 120;
const ALPHA_FLOOR = 24;
const cache = new Map<string, Promise<SpriteBounds | null>>();

function measure(url: string): Promise<SpriteBounds | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => {
      try {
        const height = Math.max(1, Math.round(SAMPLE_WIDTH * image.naturalHeight / image.naturalWidth));
        const canvas = document.createElement("canvas");
        canvas.width = SAMPLE_WIDTH; canvas.height = height;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) { resolve(null); return; }
        context.drawImage(image, 0, 0, SAMPLE_WIDTH, height);
        const { data } = context.getImageData(0, 0, SAMPLE_WIDTH, height);
        let top = height, bottom = -1, left = SAMPLE_WIDTH, right = -1;
        for (let y = 0; y < height; y += 1) for (let x = 0; x < SAMPLE_WIDTH; x += 1) {
          if (data[(y * SAMPLE_WIDTH + x) * 4 + 3] < ALPHA_FLOOR) continue;
          if (y < top) top = y; if (y > bottom) bottom = y; if (x < left) left = x; if (x > right) right = x;
        }
        // A fully opaque or empty picture has no figure to frame: leave it as drawn.
        const opaque = top === 0 && left === 0 && bottom === height - 1 && right === SAMPLE_WIDTH - 1;
        resolve(bottom < 0 || opaque ? null : { top: top / height, bottom: (bottom + 1) / height, left: left / SAMPLE_WIDTH, right: (right + 1) / SAMPLE_WIDTH, aspect: image.naturalWidth / image.naturalHeight });
      } catch { resolve(null); }
    };
    image.onerror = () => resolve(null);
    image.src = url;
  });
}

function spriteBounds(url: string) {
  let known = cache.get(url);
  if (!known) { known = measure(url); cache.set(url, known); }
  return known;
}

/** The measured bounds of `url` (null until measured, or when the picture has no transparent margin to trim). */
export function useSpriteBounds(url: string | undefined) {
  const [bounds, setBounds] = useState<SpriteBounds | null>(null);
  useEffect(() => {
    setBounds(null);
    if (!url || typeof document === "undefined") return;
    let live = true;
    spriteBounds(url).then((next) => { if (live) setBounds(next); });
    return () => { live = false; };
  }, [url]);
  return bounds;
}
