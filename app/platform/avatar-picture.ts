// A player's own picture (the owner, Dec 12: sign-in photo, Gravatar, or upload your own), over the built-in avatar.
// Framework-free, so Node tests it. The built-in avatar is always kept underneath: any picture that fails to load falls
// back to it (app/platform/agent-avatar.tsx), and nothing here is a rule.
//
//   sign-in   the Google or Discord photo of the account signed in here (app/platform/account-identity.ts keeps only https
//             URLs on those image hosts). Not stored in the save: it comes from the session.
//   gravatar  a SHA-256 of the e-mail, made in the browser. Nothing is sent anywhere until the player picks it; the
//             e-mail itself is never kept, only the hash. Gravatar answers 404 for an address it does not know.
//   upload    a picture the player chose, cropped square and redrawn at 256px in the browser as WebP (JPEG where the
//             browser cannot write WebP), which also drops its metadata (location, camera); kept in the profile record so
//             it rides the save and the cloud save.

export type PictureSource = "built-in" | "sign-in" | "gravatar" | "upload";
export type AvatarPicture = { source: PictureSource; gravatar?: string; upload?: string };

export const PICTURE_SIZE = 256;
/** The largest uploaded picture kept (characters of its data URL, about 45 KB of image). */
export const UPLOAD_LIMIT = 60_000;
export const BUILT_IN: AvatarPicture = { source: "built-in" };

const HASH = /^[0-9a-f]{64}$/;
/** WebP, or JPEG where the browser cannot write WebP (Safari). Never SVG or anything that can carry script. */
const PICTURE_DATA = /^data:image\/(webp|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/;

const isGravatarHash = (value: unknown): value is string => typeof value === "string" && HASH.test(value);
export const isUploadedPicture = (value: unknown): value is string => typeof value === "string" && value.length <= UPLOAD_LIMIT && PICTURE_DATA.test(value);

/** The stored picture choice, defensively: anything odd is the built-in avatar. */
export function parsePicture(value: unknown): AvatarPicture {
  const raw = value as Partial<AvatarPicture> | null;
  if (!raw || typeof raw !== "object") return BUILT_IN;
  if (raw.source === "sign-in") return { source: "sign-in" };
  if (raw.source === "gravatar" && isGravatarHash(raw.gravatar)) return { source: "gravatar", gravatar: raw.gravatar };
  if (raw.source === "upload" && isUploadedPicture(raw.upload)) return { source: "upload", upload: raw.upload };
  return BUILT_IN;
}

/** Gravatar's picture for a hash: 256px, "pg" or milder, and a 404 (so the built-in avatar shows) when there is none. */
export const gravatarUrl = (hash: string, size = PICTURE_SIZE) => `https://www.gravatar.com/avatar/${hash}?s=${size}&d=404&r=pg`;

/** The hash Gravatar looks up: SHA-256 of the trimmed, lower-cased address. Made here; the address never leaves. */
export async function gravatarHash(email: string, subtle: SubtleCrypto = globalThis.crypto.subtle): Promise<string | null> {
  const address = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) || address.length > 254) return null;
  const digest = new Uint8Array(await subtle.digest("SHA-256", new TextEncoder().encode(address)));
  return [...digest].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** The picture to draw, or null for the built-in avatar. `signInPhoto` is the session's (null when signed out). */
export function pictureUrl(picture: AvatarPicture, signInPhoto: string | null): string | null {
  if (picture.source === "sign-in") return signInPhoto;
  if (picture.source === "gravatar" && picture.gravatar) return gravatarUrl(picture.gravatar);
  if (picture.source === "upload" && picture.upload) return picture.upload;
  return null;
}

/** The square to crop from a w x h image: the centred largest square (a portrait keeps a little more of the top). */
export function centreSquare(width: number, height: number) {
  const side = Math.min(width, height);
  const x = Math.round((width - side) / 2);
  const y = height > width ? Math.round((height - side) * 0.35) : Math.round((height - side) / 2);
  return { x, y, side };
}
