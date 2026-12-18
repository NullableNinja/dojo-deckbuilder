// The Card Forge's postcard: a forged card drawn on a canvas as a PNG to post or send. The scene's layers are drawn with
// the card preview's own geometry (app/forge/forge-layer-geometry.ts), then the text, once the page's fonts are ready. Every
// colour is read from the Paper-Fu tokens on the page, so the postcard follows the theme it was made in.
import { faceOf, type ForgeDesign } from "./card-forge";
import { layerUrl } from "./forge-assets";
import { layerSize } from "./forge-layer-geometry";

const WIDTH = 1080, HEIGHT = 1350;
const CARD = { x: 70, y: 70, width: 940, height: 1170, cut: 44 };
const ART = { x: 110, y: 230, width: 860, height: 645 };
const NAME_WIDTH = 720;
const TOKENS = ["--pf-canvas", "--pf-surface", "--pf-surface-dim", "--pf-ink", "--pf-ink-soft", "--pf-muted", "--pf-brass", "--pf-brass-text", "--pf-brass-soft", "--pf-action", "--pf-action-text", "--pf-line-strong", "--pf-shadow-ink-color", "--pf-blue", "--pf-display", "--pf-sans", "--pf-mono"] as const;
type Palette = Record<(typeof TOKENS)[number], string>;

function palette(): Palette {
  const style = getComputedStyle(document.documentElement);
  return Object.fromEntries(TOKENS.map((token) => [token, style.getPropertyValue(token).trim()])) as Palette;
}

/** An image, or null when it will not load: a missing layer is left out rather than costing the whole postcard. */
function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = url;
  });
}

/** Lines of `text` that fit `width` in the context's current font. */
function wrapLines(measure: (text: string) => number, text: string, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (measure(next) <= width || !line) line = next;
    else { lines.push(line); line = word; }
  }
  return line ? [...lines, line] : lines;
}

/** The card's outline: a paper sheet with one clipped corner, as Paper-Fu panels are cut. */
function cardPath(context: CanvasRenderingContext2D, dx = 0, dy = 0) {
  const { x, y, width, height, cut } = CARD;
  context.beginPath();
  context.moveTo(x + dx, y + dy);
  context.lineTo(x + width - cut + dx, y + dy);
  context.lineTo(x + width + dx, y + cut + dy);
  context.lineTo(x + width + dx, y + height + dy);
  context.lineTo(x + dx, y + height + dy);
  context.closePath();
}

async function drawArt(context: CanvasRenderingContext2D, design: ForgeDesign, colors: Palette, pictureUrl: string | null) {
  context.save();
  context.beginPath();
  context.rect(ART.x, ART.y, ART.width, ART.height);
  context.clip();
  context.fillStyle = design.scene.backdrop && design.scene.backdrop !== "plain" ? colors["--pf-surface-dim"] : colors["--pf-surface"];
  context.fillRect(ART.x, ART.y, ART.width, ART.height);
  const picture = pictureUrl ? await loadImage(pictureUrl) : null;
  if (picture) {
    const scale = Math.max(ART.width / picture.width, ART.height / picture.height);
    context.drawImage(picture, ART.x + (ART.width - picture.width * scale) / 2, ART.y + (ART.height - picture.height * scale) / 2, picture.width * scale, picture.height * scale);
  } else {
    // The art box is the 4:3 stage itself, so a layer's shares of the stage are shares of the box.
    for (const layer of design.scene.layers) {
      const url = layerUrl(layer);
      const image = url ? await loadImage(url) : null;
      if (!image) continue;
      const size = layerSize(layer);
      const width = size.width * ART.width, height = size.height * ART.height;
      const left = ART.x + layer.x * ART.width - width / 2, top = ART.y + layer.y * ART.height - height;
      context.save();
      if (layer.flip) { context.translate(left + width / 2, 0); context.scale(-1, 1); context.translate(-(left + width / 2), 0); }
      context.drawImage(image, left, top, width, height);
      context.restore();
    }
  }
  context.restore();
  context.strokeStyle = colors["--pf-line-strong"];
  context.lineWidth = 4;
  context.strokeRect(ART.x, ART.y, ART.width, ART.height);
}

function drawText(context: CanvasRenderingContext2D, design: ForgeDesign, colors: Palette, serial: string | null, site: string) {
  const face = faceOf(design);
  const fonts = { display: colors["--pf-display"] || "serif", sans: colors["--pf-sans"] || "sans-serif", mono: colors["--pf-mono"] || "monospace" };
  // Name and cost.
  context.fillStyle = colors["--pf-ink"];
  context.textBaseline = "alphabetic";
  // The name shrinks to fit beside the cost (a 40-character name at 40 px still fits).
  let size = 64;
  do { context.font = `${size}px ${fonts.display}`; size -= 4; } while (size >= 36 && context.measureText(design.name).width > NAME_WIDTH);
  context.fillText(design.name, ART.x, 190, NAME_WIDTH);
  context.beginPath();
  context.arc(ART.x + ART.width - 52, 150, 52, 0, Math.PI * 2);
  context.fillStyle = colors["--pf-brass-soft"];
  context.fill();
  context.lineWidth = 5;
  context.strokeStyle = colors["--pf-brass"];
  context.stroke();
  context.fillStyle = colors["--pf-ink"];
  context.font = `800 54px ${fonts.mono}`;
  context.textAlign = "center";
  context.fillText(String(face.fpCost), ART.x + ART.width - 52, 170);
  context.textAlign = "left";
  // The rail, the rules and the flavor.
  context.fillStyle = colors["--pf-brass-text"];
  context.font = `800 30px ${fonts.mono}`;
  context.fillText([design.kind, ...face.rail.map((entry) => `${entry.label} ${entry.value}`)].join(" · ").toUpperCase(), ART.x, ART.y + ART.height + 56);
  context.fillStyle = colors["--pf-ink"];
  context.font = `600 36px ${fonts.sans}`;
  let y = ART.y + ART.height + 110;
  for (const line of wrapLines((text) => context.measureText(text).width, face.rulesText || "No effect.", ART.width).slice(0, 4)) { context.fillText(line, ART.x, y); y += 46; }
  if (design.flavor) {
    context.fillStyle = colors["--pf-ink-soft"];
    context.font = `italic 30px ${fonts.sans}`;
    y += 8;
    for (const line of wrapLines((text) => context.measureText(text).width, design.flavor, ART.width).slice(0, 3)) { context.fillText(line, ART.x, y); y += 40; }
  }
  // The stamps: unofficial, and the binder serial when it has one.
  context.save();
  context.translate(ART.x, CARD.y + CARD.height - 70);
  context.rotate(-0.04);
  context.strokeStyle = colors["--pf-action"];
  context.fillStyle = colors["--pf-action-text"];
  context.lineWidth = 4;
  context.font = `800 28px ${fonts.mono}`;
  const unofficial = "FORGED · UNOFFICIAL";
  const stampWidth = context.measureText(unofficial).width + 28;
  context.strokeRect(0, -36, stampWidth, 50);
  context.fillText(unofficial, 14, 0);
  if (serial) {
    context.strokeStyle = colors["--pf-brass"];
    context.fillStyle = colors["--pf-brass-text"];
    context.strokeRect(stampWidth + 24, -36, context.measureText(serial).width + 28, 50);
    context.fillText(serial, stampWidth + 38, 0);
  }
  context.restore();
  // The footer, under the card.
  context.fillStyle = colors["--pf-ink-soft"];
  context.font = `600 26px ${fonts.sans}`;
  context.fillText(`Made in the Dojo Deckbuilder Card Forge · ${site}`, CARD.x, HEIGHT - 34, CARD.width);
}

/**
 * The postcard as a PNG blob. `pictureUrl`: the design's own uploaded picture, loaded; `serial`: its binder stamp
 * ("No. 0007"), or null; `link`: where it is shared; its site is printed small under the card.
 */
export async function drawPostcard(design: ForgeDesign, { pictureUrl = null, serial = null, link }: { pictureUrl?: string | null; serial?: string | null; link: string }): Promise<Blob> {
  const canvas = Object.assign(document.createElement("canvas"), { width: WIDTH, height: HEIGHT });
  const context = canvas.getContext("2d");
  if (!context) throw new Error("no canvas");
  const colors = palette();
  context.fillStyle = colors["--pf-canvas"];
  context.fillRect(0, 0, WIDTH, HEIGHT);
  // The offset paper shadow, then the sheet.
  context.fillStyle = colors["--pf-shadow-ink-color"];
  cardPath(context, 14, 16);
  context.fill();
  context.fillStyle = colors["--pf-surface"];
  cardPath(context);
  context.fill();
  context.strokeStyle = colors["--pf-line-strong"];
  context.lineWidth = 3;
  context.stroke();
  await drawArt(context, design, colors, pictureUrl);
  // Canvas text does not wait for web fonts: drawn before they load, it falls back to a system face.
  await document.fonts.ready;
  drawText(context, design, colors, serial, link.split("#")[0].replace(/^https?:\/\//, "").replace(/\/$/, ""));
  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("no image")), "image/png"));
}
