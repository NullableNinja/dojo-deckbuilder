// The K.O. poster as one shareable picture (1080 × 1350, 4:5): drawn on a canvas from the same PosterModel the poster on
// screen prints (app/replay/ko-poster-model.ts), in the theme the player is looking at. Real art only: the Location backdrop
// and the fighters' own sprites, each given the paper cut-out edge. Presentation only; nothing here reads the engine.
import type { PosterModel } from "./ko-poster-model.ts";

const POSTER_SIZE = { width: 1080, height: 1350 } as const;
type Sprite = { url: string; mirror: boolean; folded: boolean } | null;
type PosterArt = { backdrop: string | null; winner: Sprite; loser: Sprite };

/** The poster's colours, read from the live tokens so the picture matches the theme on screen. */
type Palette = Record<"paper" | "surface" | "dim" | "ink" | "inkSoft" | "muted" | "panel" | "onPanel" | "ember" | "emberDeep" | "emberText" | "brass" | "brassSoft" | "brassText" | "floorTop" | "floorBottom" | "you" | "them", string>;
const TOKENS: Record<keyof Palette, string> = {
  paper: "--pf-surface-raised", surface: "--pf-surface", dim: "--pf-surface-dim", ink: "--pf-ink", inkSoft: "--pf-ink-soft", muted: "--pf-muted",
  panel: "--pf-ink-panel", onPanel: "--pf-brass-on-ink", ember: "--pf-action", emberDeep: "--pf-action-deep", emberText: "--pf-action-text",
  brass: "--pf-brass", brassSoft: "--pf-brass-soft", brassText: "--pf-brass-text", floorTop: "--pf-floor-top", floorBottom: "--pf-floor-bottom",
  you: "--pf-chart-you", them: "--pf-chart-them",
};

/** Resolves each token to an rgb() colour through a probe element (tokens may be color-mix() expressions). */
function palette(from: Element): Palette {
  const probe = document.createElement("span");
  from.appendChild(probe);
  const out = {} as Palette;
  for (const [key, token] of Object.entries(TOKENS) as [keyof Palette, string][]) {
    probe.style.color = `var(${token})`;
    out[key] = getComputedStyle(probe).color;
  }
  probe.remove();
  return out;
}

const DISPLAY = '"Lilita One", "Arial Rounded MT Bold", sans-serif';
const IMPACT = '"Dela Gothic One", "Lilita One", Impact, sans-serif';
const LABEL = '"Barlow Condensed", "Arial Narrow", sans-serif';
const SANS = '"Segoe UI", system-ui, sans-serif';

/** An image, or null when it will not load: the poster is drawn without it (no backdrop: a plain floor). */
function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = url;
  });
}

/** Lines of `text` that fit `width`, at most `max` (the last one ends in an ellipsis if cut). */
export function wrapLines(measure: (text: string) => number, text: string, width: number, max: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (measure(next) <= width || !line) line = next;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  if (lines.length <= max) return lines;
  const kept = lines.slice(0, max);
  let last = kept[max - 1];
  while (last.length > 1 && measure(`${last}…`) > width) last = last.slice(0, -1).trimEnd();
  kept[max - 1] = `${last}…`;
  return kept;
}

/**
 * The largest size from `size` down to `min` (by 2 px) at which `text` fits `width` in at most `max` lines. Text is
 * never cut: at `min` it takes the lines it needs (mobile audit mat-16: no "…" on the K.O. poster).
 */
export function fitText(measureAt: (px: number) => (text: string) => number, text: string, width: number, max: number, size: number, min: number): { size: number; lines: string[] } {
  for (let px = size; px >= min; px -= 2) {
    const lines = wrapLines(measureAt(px), text, width, Number.MAX_SAFE_INTEGER);
    if (lines.length <= max) return { size: px, lines };
  }
  return { size: min, lines: wrapLines(measureAt(min), text, width, Number.MAX_SAFE_INTEGER) };
}

function cover(ctx: CanvasRenderingContext2D, image: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight);
  const sw = w / scale, sh = h / scale;
  ctx.drawImage(image, (image.naturalWidth - sw) / 2, (image.naturalHeight - sh) / 2, sw, sh, x, y, w, h);
}

/**
 * A sprite with the paper cut-out edge (paper, then a thin ink line), bottom-centred in its box. `folded`: a fighter with
 * no drawn fall lies flat like a knocked-over standee instead of being spun on its side (app/replay/ko-poster.tsx).
 */
function cutout(ctx: CanvasRenderingContext2D, image: HTMLImageElement, box: { x: number; y: number; w: number; h: number }, mirror: boolean, colours: { paper: string; ink: string }, folded = false) {
  const scale = Math.min(box.w / image.naturalWidth, box.h / image.naturalHeight);
  const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
  const tint = (colour: string) => {
    const layer = document.createElement("canvas");
    layer.width = Math.ceil(w); layer.height = Math.ceil(h);
    const lctx = layer.getContext("2d")!;
    lctx.drawImage(image, 0, 0, w, h);
    lctx.globalCompositeOperation = "source-in";
    lctx.fillStyle = colour;
    lctx.fillRect(0, 0, w, h);
    return layer;
  };
  ctx.save();
  ctx.translate(box.x + box.w / 2, box.y + box.h);
  if (folded) { ctx.scale(1, 0.32); ctx.globalAlpha = 0.9; }
  if (mirror) ctx.scale(-1, 1);
  // Canvas cannot stroke the outline of an image's shape, so the edge is the tinted silhouette stamped in a ring.
  const ink = tint(colours.ink), paper = tint(colours.paper);
  for (let angle = 0; angle < 360; angle += 30) {
    const dx = Math.cos((angle * Math.PI) / 180), dy = Math.sin((angle * Math.PI) / 180);
    ctx.drawImage(ink, -w / 2 + dx * 9, -h + dy * 9);
  }
  for (let angle = 0; angle < 360; angle += 30) {
    const dx = Math.cos((angle * Math.PI) / 180), dy = Math.sin((angle * Math.PI) / 180);
    ctx.drawImage(paper, -w / 2 + dx * 7, -h + dy * 7);
  }
  ctx.drawImage(image, -w / 2, -h, w, h);
  ctx.restore();
}

function clipped(ctx: CanvasRenderingContext2D, w: number, h: number, corner: number) {
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(w - corner, 0); ctx.lineTo(w, corner); ctx.lineTo(w, h); ctx.lineTo(corner, h); ctx.lineTo(0, h - corner); ctx.closePath();
}

/**
 * Draws the poster and returns it as a PNG. `themed` is any element inside the themed page (for the tokens). The
 * poster's fonts are loaded first: canvas text does not wait for web fonts and would fall back to a system face.
 */
export async function renderPosterPng(model: PosterModel, art: PosterArt, themed: Element): Promise<Blob | null> {
  const { width: W, height: H } = POSTER_SIZE;
  const c = palette(themed);
  await Promise.all([`64px ${DISPLAY}`, `40px ${IMPACT}`, `700 30px ${LABEL}`].map((font) => document.fonts?.load(font).catch(() => null)));
  const [backdrop, winner, loser] = await Promise.all([
    art.backdrop ? loadImage(art.backdrop) : null, art.winner ? loadImage(art.winner.url) : null, art.loser ? loadImage(art.loser.url) : null,
  ]);
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const left = model.winnerSide === "left";
  const measure = (font: string) => (text: string) => { ctx.font = font; return ctx.measureText(text).width; };

  // Paper, clipped corners, ink edge.
  ctx.fillStyle = c.paper;
  clipped(ctx, W, H, 44); ctx.fill();
  ctx.save(); clipped(ctx, W, H, 44); ctx.clip();

  // Band.
  const bandH = 84;
  ctx.fillStyle = c.panel; ctx.fillRect(0, 0, W, bandH);
  ctx.fillStyle = c.onPanel; ctx.font = `700 30px ${LABEL}`; ctx.textBaseline = "middle";
  const band = [model.band.mode, model.band.round].map((text) => text.toUpperCase());
  ctx.textAlign = "left"; ctx.fillText(band[0], 36, bandH / 2);
  ctx.textAlign = "right"; ctx.fillText(band[1], W - 64, bandH / 2);
  const place = fitText((px) => measure(`700 ${px}px ${LABEL}`), model.band.place.toUpperCase(), 480, 1, 30, 20);
  ctx.textAlign = "center"; ctx.font = `700 ${place.size}px ${LABEL}`;
  place.lines.forEach((line, index) => ctx.fillText(line, W / 2, bandH / 2 + (index - (place.lines.length - 1) / 2) * (place.size + 2)));

  // Stage.
  const stage = { x: 0, y: bandH, w: W, h: 600 };
  ctx.save();
  ctx.beginPath(); ctx.rect(stage.x, stage.y, stage.w, stage.h); ctx.clip();
  if (backdrop) {
    cover(ctx, backdrop, stage.x, stage.y, stage.w, stage.h);
  } else {
    ctx.fillStyle = c.dim; ctx.fillRect(stage.x, stage.y, stage.w, stage.h * 0.64);
    const floor = ctx.createLinearGradient(0, stage.y + stage.h * 0.64, 0, stage.y + stage.h);
    floor.addColorStop(0, c.floorTop); floor.addColorStop(1, c.floorBottom);
    ctx.fillStyle = floor; ctx.fillRect(stage.x, stage.y + stage.h * 0.64, stage.w, stage.h * 0.36);
  }
  // The burst: ember rays behind the winner.
  const hx = left ? W * 0.32 : W * 0.68, hy = stage.y + stage.h * 0.46;
  ctx.save(); ctx.globalAlpha = 0.5; ctx.fillStyle = c.ember;
  for (let ray = 0; ray < 24; ray += 1) {
    const a = (ray / 24) * Math.PI * 2, b = a + Math.PI / 36;
    ctx.beginPath(); ctx.moveTo(hx + Math.cos(a) * 110, hy + Math.sin(a) * 110);
    ctx.lineTo(hx + Math.cos(a) * 760, hy + Math.sin(a) * 760); ctx.lineTo(hx + Math.cos(b) * 760, hy + Math.sin(b) * 760);
    ctx.lineTo(hx + Math.cos(b) * 110, hy + Math.sin(b) * 110); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  const ink = { paper: c.paper, ink: c.ink };
  if (loser && art.loser) cutout(ctx, loser, { x: left ? W * 0.57 : W * 0.03, y: stage.y + stage.h * 0.46, w: W * 0.4, h: stage.h * 0.52 }, art.loser.mirror, ink, art.loser.folded);
  if (winner && art.winner) cutout(ctx, winner, { x: left ? W * 0.03 : W * 0.41, y: stage.y + stage.h * 0.05, w: W * 0.56, h: stage.h * 0.93 }, art.winner.mirror, ink);
  ctx.restore();
  ctx.fillStyle = c.ink; ctx.fillRect(0, stage.y + stage.h - 5, W, 5);

  // The finishing move on tape.
  if (model.move) {
    const plateW = 430, px = left ? W - plateW - 40 : 40, py = stage.y + 36;
    const name = fitText((px) => measure(`${px}px ${DISPLAY}`), model.move.name, plateW - 150, 2, 48, 34);
    const nameLines = name.lines;
    const step = name.size + 2;
    const plateH = 70 + nameLines.length * step;
    ctx.save(); ctx.translate(px + plateW / 2, py + plateH / 2); ctx.rotate((left ? 2 : -2) * Math.PI / 180); ctx.translate(-plateW / 2, -plateH / 2);
    ctx.fillStyle = c.ink; ctx.fillRect(8, 8, plateW, plateH);
    ctx.fillStyle = c.paper; ctx.fillRect(0, 0, plateW, plateH);
    ctx.strokeStyle = c.ink; ctx.lineWidth = 4; ctx.strokeRect(0, 0, plateW, plateH);
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    ctx.fillStyle = c.muted; ctx.font = `700 24px ${LABEL}`; ctx.fillText("FINISHED WITH", 22, 40);
    ctx.fillStyle = c.ink; ctx.font = `${name.size}px ${DISPLAY}`;
    nameLines.forEach((line, index) => ctx.fillText(line, 22, 44 + step + index * step));
    ctx.fillStyle = c.emberText; ctx.font = `64px ${IMPACT}`; ctx.textAlign = "right";
    ctx.fillText(`−${model.move.damage}`, plateW - 20, plateH - 26);
    ctx.restore();
  }

  // Final HP, both sides, with their numbers.
  let y = stage.y + stage.h;
  const hpH = 92;
  ctx.fillStyle = c.surface; ctx.fillRect(0, y, W, hpH);
  model.hp.forEach((side, seat) => {
    const x0 = seat === 0 ? 36 : W / 2 + 18, w = W / 2 - 54;
    ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
    ctx.fillStyle = c.ink; ctx.font = `700 30px ${LABEL}`;
    ctx.fillText(`${side.name.toUpperCase()}${side.you ? " · YOU" : ""}`, x0, y + 38);
    ctx.textAlign = "right"; ctx.font = `34px ${DISPLAY}`;
    ctx.fillText(`${side.hp}/${side.maxHp} HP`, x0 + w, y + 40);
    ctx.fillStyle = c.dim; ctx.fillRect(x0, y + 54, w, 18);
    ctx.fillStyle = seat === 0 ? c.you : c.them; ctx.fillRect(x0, y + 54, w * (side.hp / Math.max(1, side.maxHp)), 18);
    ctx.strokeStyle = c.ink; ctx.lineWidth = 3; ctx.strokeRect(x0, y + 54, w, 18);
  });
  y += hpH;
  ctx.fillStyle = c.ink; ctx.fillRect(0, y, W, 3);

  // Verdict, headline, deck, the winner's line.
  y += 38;
  ctx.textAlign = "left"; ctx.font = `700 28px ${LABEL}`;
  const verdict = model.verdict.text.toUpperCase();
  const vw = ctx.measureText(verdict).width + 28;
  ctx.fillStyle = model.verdict.won ? c.brassSoft : c.paper; ctx.fillRect(40, y, vw, 44);
  ctx.strokeStyle = model.verdict.won ? c.brassText : c.ink; ctx.lineWidth = 3; ctx.strokeRect(40, y, vw, 44);
  ctx.fillStyle = model.verdict.won ? c.ink : c.ink; ctx.fillText(verdict, 54, y + 33);
  y += 62;
  // Headline, deck and the winner's line share the room above the stat boxes: everything shrinks together until it
  // fits, and the line is left out only if it still does not. Nothing is cut with "…".
  const statsY = H - 72 - 150;
  const quoteText = model.quote ? `“${model.quote.text}” — ${model.quote.by}` : null;
  const layout = (scale: number, withQuote: boolean) => {
    const headline = fitText((px) => measure(`${px}px ${DISPLAY}`), model.headline, W - 80, 2, Math.round(70 * scale), Math.round(52 * scale));
    const deck = fitText((px) => measure(`500 ${px}px ${SANS}`), model.deck, W - 80, 2, Math.round(30 * scale), Math.round(24 * scale));
    const quote = withQuote && quoteText ? fitText((px) => measure(`${px}px ${DISPLAY}`), quoteText, W - 110, 2, Math.round(36 * scale), Math.round(28 * scale)) : null;
    const height = headline.lines.length * (headline.size - 2) + 16 + deck.lines.length * (deck.size + 10) + 8 + (quote ? quote.lines.length * (quote.size + 6) + 12 : 0);
    return { headline, deck, quote, height };
  };
  const room = statsY - 14 - y;
  let copy = layout(1, true);
  for (const scale of [0.95, 0.9, 0.85, 0.8, 0.75]) if (copy.height > room) copy = layout(scale, true);
  if (copy.height > room) copy = layout(1, false);
  for (const scale of [0.9, 0.8, 0.75]) if (copy.height > room) copy = layout(scale, false);
  ctx.fillStyle = c.ink; ctx.font = `${copy.headline.size}px ${DISPLAY}`;
  copy.headline.lines.forEach((line) => { y += copy.headline.size - 2; ctx.fillText(line, 40, y); });
  y += 16;
  ctx.fillStyle = c.inkSoft; ctx.font = `500 ${copy.deck.size}px ${SANS}`;
  copy.deck.lines.forEach((line) => { y += copy.deck.size + 10; ctx.fillText(line, 40, y - 8); });
  y += 8;
  if (copy.quote) {
    const top = y;
    ctx.fillStyle = c.ink; ctx.font = `${copy.quote.size}px ${DISPLAY}`;
    copy.quote.lines.forEach((line) => { y += copy.quote!.size + 6; ctx.fillText(line, 66, y); });
    ctx.fillStyle = c.ember; ctx.fillRect(40, top + 8, 8, y - top);
  }

  // Three stat callouts, then the footer.
  const gap = 18, sw = (W - 80 - gap * 2) / 3;
  model.stats.forEach((stat, index) => {
    const x = 40 + index * (sw + gap);
    ctx.fillStyle = c.surface; ctx.fillRect(x, statsY, sw, 150);
    ctx.fillStyle = c.brass; ctx.fillRect(x, statsY, sw, 10);
    ctx.strokeStyle = c.ink; ctx.lineWidth = 3; ctx.strokeRect(x, statsY, sw, 150);
    ctx.textAlign = "left";
    ctx.fillStyle = c.muted; ctx.font = `700 24px ${LABEL}`; ctx.fillText(stat.word.toUpperCase(), x + 16, statsY + 44);
    ctx.fillStyle = c.ink; ctx.font = `52px ${DISPLAY}`; ctx.fillText(stat.big, x + 16, statsY + 96);
    const note = fitText((px) => measure(`600 ${px}px ${SANS}`), stat.note, sw - 32, 1, 22, 16);
    ctx.fillStyle = c.inkSoft; ctx.font = `600 ${note.size}px ${SANS}`;
    // One line sits at the foot of the box; two start a little higher, under the big number.
    note.lines.forEach((line, row) => ctx.fillText(line, x + 16, statsY + (note.lines.length > 1 ? 120 : 130) + row * (note.size + 3)));
  });
  ctx.strokeStyle = c.muted; ctx.setLineDash([12, 8]); ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, H - 60); ctx.lineTo(W, H - 60); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = c.muted; ctx.font = `700 24px ${LABEL}`; ctx.textBaseline = "middle";
  ctx.textAlign = "left"; ctx.fillText(model.footer[0].toUpperCase(), 40, H - 30);
  ctx.textAlign = "right"; ctx.fillText(model.footer[1].toUpperCase(), W - 70, H - 30);
  ctx.restore();
  ctx.strokeStyle = c.ink; ctx.lineWidth = 8; clipped(ctx, W, H, 44); ctx.stroke();

  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), "image/png"));
}
