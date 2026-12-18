// The Card Forge's short share link, `#forge/c/<code>`: a design packed into bytes, then base64url. Format 2:
//
//   byte 0   format (2; format 1 is the same without the printing byte)
//   printing written as 1 (Second Printing). Codes from cut-over M7 on recorded the printing a design was forged for;
//            every design is a Second Printing card now, so it is read past and its value ignored
//   byte 1   kind (2 bits) · zone (3 bits) · foil · has flavor · has backdrop
//   byte 2   power (3 bits) · effect count (2 bits) · layer count (3 bits)
//   effects  word (the effect id) + amount, each
//   name     text
//   backdrop word, when there is one
//   layers   flags (prop · flipped · has pose) + word (cast or prop) + pose word + 4 bytes of x, y (10 bits each, in
//            thousandths) and scale (12 bits, thousandths above the smallest), each
//   flavor   text, when it is sent
//
// A word is a number: its place + 1 in the frozen dictionary (content/forge-code-words.json, append only), or 0 and the
// word spelled out. Text is a length and UTF-8. Numbers are varints. A typical card is about 70 characters of code;
// when the flavor would take the link past its budget it is left out (and the player told), and the full link from
// app/forge/card-forge.ts still carries everything. Old full links (f1., f2.) still open: decodeShared reads both.
import wordsJson from "../../content/forge-code-words.json" with { type: "json" };
import { cleanDesign, decodeDesign, type ForgeDesign, type ForgeKind } from "./card-forge.ts";
import type { SceneLayer } from "./forge-scene.ts";
import { softFailure } from "../platform/soft-failure.ts";

const FORMAT = 2;
/** Format 1 codes (before M7) carry no printing byte. */
const FORMAT_WITHOUT_PRINTING = 1;
/** The printing byte a format-2 code carries: 1, the Second Printing (0, the retired First Printing, still reads). */
const SECOND_PRINTING_BYTE = 1;
const PRINTING_BYTES = 2;
/** The route prefix of a short code (`#forge/c/<code>`). */
export const SHORT_PREFIX = "c/";
/** A short link stays under this many characters, the whole URL included. */
export const LINK_BUDGET = 200;
const DICTIONARY = wordsJson as unknown as { kinds: ForgeKind[]; zones: string[]; words: string[] };
const WORD_INDEX = new Map(DICTIONARY.words.map((word, index) => [word, index + 1]));
const SCALE_FLOOR = 0.3;

// ---------- Bytes ----------

class Writer {
  private bytes: number[] = [];
  byte(value: number) { this.bytes.push(value & 0xff); }
  varint(value: number) {
    let rest = Math.max(0, Math.floor(value));
    while (rest >= 0x80) { this.byte((rest & 0x7f) | 0x80); rest = Math.floor(rest / 0x80); }
    this.byte(rest);
  }
  text(value: string) { const encoded = new TextEncoder().encode(value); this.varint(encoded.length); for (const byte of encoded) this.byte(byte); }
  word(value: string) { const index = WORD_INDEX.get(value); if (index) this.varint(index); else { this.varint(0); this.text(value); } }
  done() { return Uint8Array.from(this.bytes); }
}

class Reader {
  private at = 0;
  private readonly bytes: Uint8Array;
  constructor(bytes: Uint8Array) { this.bytes = bytes; }
  byte() { if (this.at >= this.bytes.length) throw new Error("short code ended early"); return this.bytes[this.at++]; }
  varint() { let value = 0, scale = 1, byte; do { byte = this.byte(); value += (byte & 0x7f) * scale; scale *= 0x80; } while (byte & 0x80); return value; }
  text() { const length = this.varint(); const start = this.at; this.at += length; if (this.at > this.bytes.length) throw new Error("short code ended early"); return new TextDecoder().decode(this.bytes.subarray(start, this.at)); }
  word() { const index = this.varint(); return index ? DICTIONARY.words[index - 1] ?? "" : this.text(); }
}

const toBase64Url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromBase64Url = (code: string) => Uint8Array.from(atob(code.replace(/-/g, "+").replace(/_/g, "/")), (char) => char.charCodeAt(0));

// ---------- Packing a design ----------

function writeLayer(out: Writer, layer: SceneLayer) {
  out.byte((layer.kind === "prop" ? 1 : 0) | (layer.flip ? 2 : 0) | (layer.pose ? 4 : 0));
  out.word(layer.id);
  if (layer.pose) out.word(layer.pose);
  const x = Math.round(layer.x * 1000), y = Math.round(layer.y * 1000), scale = Math.round((layer.scale - SCALE_FLOOR) * 1000);
  // 10 + 10 + 12 bits, high bits first.
  const packed = x * 2 ** 22 + y * 2 ** 12 + scale;
  for (let shift = 24; shift >= 0; shift -= 8) out.byte(Math.floor(packed / 2 ** shift));
}

function readLayer(input: Reader): SceneLayer {
  const flags = input.byte();
  const id = input.word();
  const pose = flags & 4 ? input.word() : null;
  let packed = 0;
  for (let index = 0; index < 4; index += 1) packed = packed * 256 + input.byte();
  const scale = packed % 2 ** 12, y = Math.floor(packed / 2 ** 12) % 2 ** 10, x = Math.floor(packed / 2 ** 22);
  return { kind: flags & 1 ? "prop" : "cast", id, pose, x: x / 1000, y: y / 1000, scale: SCALE_FLOOR + scale / 1000, flip: Boolean(flags & 2) };
}

/** The design as format-2 bytes, with or without its flavor. */
function packDesign(raw: ForgeDesign, withFlavor: boolean): Uint8Array {
  const design = cleanDesign(raw);
  const flavor = withFlavor && design.flavor ? design.flavor : "";
  const backdrop = design.scene.backdrop ?? "";
  const out = new Writer();
  out.byte(FORMAT);
  out.byte(SECOND_PRINTING_BYTE);
  out.byte((DICTIONARY.kinds.indexOf(design.kind) << 6) | (Math.max(0, DICTIONARY.zones.indexOf(design.zone)) << 3) | (design.foil ? 4 : 0) | (flavor ? 2 : 0) | (backdrop ? 1 : 0));
  out.byte((design.power << 5) | (design.effects.length << 3) | design.scene.layers.length);
  for (const effect of design.effects) { out.word(effect.id); out.byte(effect.amount); }
  out.text(design.name);
  if (backdrop) out.word(backdrop);
  for (const layer of design.scene.layers) writeLayer(out, layer);
  if (flavor) out.text(flavor);
  return out.done();
}

/** A design from format-2 (or format-1) bytes; null when they are not one. Either opens as a Second Printing card. */
function unpackDesign(bytes: Uint8Array): ForgeDesign | null {
  try {
    const input = new Reader(bytes);
    const format = input.byte();
    if (format !== FORMAT && format !== FORMAT_WITHOUT_PRINTING) return null;
    // Every design is a Second Printing card: the printing byte is read past, and only an unknown value refused.
    if (format === FORMAT && input.byte() >= PRINTING_BYTES) return null;
    const head = input.byte(), counts = input.byte();
    const effects = Array.from({ length: (counts >> 3) & 3 }, () => ({ id: input.word(), amount: input.byte() }));
    const name = input.text();
    const backdrop = head & 1 ? input.word() : undefined;
    const layers = Array.from({ length: counts & 7 }, () => readLayer(input));
    const flavor = head & 2 ? input.text() : "";
    return cleanDesign({
      name, kind: DICTIONARY.kinds[head >> 6], zone: DICTIONARY.zones[(head >> 3) & 7], power: counts >> 5, effects, flavor,
      scene: { layers, ...(backdrop ? { backdrop } : {}) }, foil: Boolean(head & 4), picture: null,
    });
  } catch (error) { softFailure("forge: unpack design", error); return null; }
}

// ---------- Links ----------

type ShortCode = { code: string; flavorDropped: boolean };

/**
 * The short code for a design (`c/<base64url>`) whose link, `prefix` + code, stays under the budget: with its flavor
 * when that fits, else without it (`flavorDropped`). Null when even that is too long (a very long name in a wide
 * script, say); the full link then carries the card.
 */
export function shortCode(design: ForgeDesign, prefix: string): ShortCode | null {
  const fits = (code: string) => prefix.length + code.length < LINK_BUDGET;
  const full = SHORT_PREFIX + toBase64Url(packDesign(design, true));
  if (fits(full)) return { code: full, flavorDropped: false };
  const plain = SHORT_PREFIX + toBase64Url(packDesign(design, false));
  return fits(plain) ? { code: plain, flavorDropped: Boolean(cleanDesign(design).flavor) } : null;
}

/** A shared design from a route code: a short code (`c/…`), or an old full code (`f1.…`, `f2.…`). */
export function decodeShared(code: string): ForgeDesign | null {
  if (code.startsWith(SHORT_PREFIX)) {
    if (code.length > LINK_BUDGET) return null;
    try { return unpackDesign(fromBase64Url(code.slice(SHORT_PREFIX.length))); } catch (error) { softFailure("forge: short share code", error); return null; }
  }
  return decodeDesign(code);
}
