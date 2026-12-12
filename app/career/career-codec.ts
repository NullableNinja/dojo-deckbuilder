// Checksums and compact encodings for career records and Dojo Record codes. Pure and framework-free; app/career/career.ts
// re-exports every name, so callers keep importing from there.

const CRC_TABLE = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});

/** CRC32 of a string's UTF-8 bytes, as 8 hex digits. */
export function crc32(text: string) {
  let crc = 0xffffffff;
  for (const byte of new TextEncoder().encode(text)) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, "0");
}

export const toBase64Url = (bytes: Uint8Array) => btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join("")).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
export const fromBase64Url = (text: string) => Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (char) => char.charCodeAt(0));

export async function pipeBytes(bytes: Uint8Array, stream: CompressionStream | DecompressionStream) {
  const output = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(output).arrayBuffer());
}
export const canCompress = () => typeof CompressionStream === "function" && typeof DecompressionStream === "function";

/** Opened cards as one bitset per Catalog ID prefix ("DDB-ATK-CORE" → bits for 001, 002, …). */
export function encodeCardSet(catalogIds: string[]) {
  const groups = new Map<string, number[]>();
  const loose: string[] = [];
  for (const catalogId of catalogIds) {
    const match = /^(.*)-(\d+)$/.exec(catalogId);
    if (!match) { loose.push(catalogId); continue; }
    groups.set(match[1], [...(groups.get(match[1]) ?? []), Number(match[2])]);
  }
  const bits = Object.fromEntries([...groups].map(([prefix, numbers]) => {
    const bytes = new Uint8Array(Math.ceil((Math.max(...numbers) + 1) / 8));
    for (const number of numbers) bytes[number >> 3] |= 1 << (number & 7);
    return [prefix, toBase64Url(bytes)];
  }));
  return { bits, loose };
}

export function decodeCardSet(encoded: { bits?: Record<string, string>; loose?: string[] }, width = 3) {
  const ids: string[] = [...(encoded.loose ?? [])];
  for (const [prefix, text] of Object.entries(encoded.bits ?? {})) {
    fromBase64Url(text).forEach((byte, index) => {
      for (let bit = 0; bit < 8; bit += 1) if (byte & (1 << bit)) ids.push(`${prefix}-${String(index * 8 + bit).padStart(width, "0")}`);
    });
  }
  return ids;
}
