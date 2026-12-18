// Settings › You › Picture: the player's own face over the built-in avatar (app/platform/avatar-picture.ts). Four choices:
// the Paper-Fu avatar, the sign-in photo (only when signed in with Google or Discord), Gravatar (opt-in: the e-mail is
// hashed here and nothing goes to Gravatar until the player presses the button), or a picture of their own (cropped
// square and redrawn at 256px on this device, which drops its metadata, then kept in the save with a size cap).
import { useId, useRef, useState } from "react";
import { AgentAvatar } from "./agent-avatar";
import { BUILT_IN, PICTURE_SIZE, UPLOAD_LIMIT, centreSquare, gravatarHash, gravatarUrl, isUploadedPicture, type AvatarPicture } from "./avatar-picture";
import { playerMessage } from "../ui/player-message.ts";

type Props = {
  picture: AvatarPicture;
  /** The built-in avatar's image, shown for "Paper-Fu avatar" and under every other choice. */
  avatarSrc: string;
  /** The session's sign-in photo, or null (signed out, or the provider gave none). */
  signInPhoto: string | null;
  onChange: (picture: AvatarPicture) => void;
};

/** The largest file accepted before it is shrunk (a phone photo); the kept picture is far smaller. */
const FILE_LIMIT = 15 * 1024 * 1024;
/** Raster pictures only: never SVG (which can carry script) or anything else a browser might render as a document. */
export const PICTURE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"] as const;
/** The largest picture decoded, in pixels (about 50 megapixels): a tiny file that unpacks into a huge one is refused. */
export const PIXEL_LIMIT = 50_000_000;

/** The picture's size from its header, before any full decode: an <img> reports it once loaded, without drawing it. */
function measure(file: File): Promise<{ width: number; height: number; url: string }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const probe = new Image();
    probe.decoding = "async";
    probe.onload = () => resolve({ width: probe.naturalWidth, height: probe.naturalHeight, url });
    probe.onerror = () => { URL.revokeObjectURL(url); reject(new Error("That picture could not be read.")); };
    probe.src = url;
  });
}

/** Crop the centred square, redraw it at 256px and encode it (WebP, JPEG where WebP cannot be written). Redrawing
 *  on a canvas keeps only the pixels: location, camera and any other metadata are left behind. */
async function shrink(file: File): Promise<string> {
  if (!(PICTURE_TYPES as readonly string[]).includes(file.type)) throw new Error("Choose a JPEG, PNG, WebP, GIF or AVIF picture.");
  if (file.size > FILE_LIMIT) throw new Error("That picture is too large to read (15 MB at most).");
  const { width, height, url } = await measure(file);
  URL.revokeObjectURL(url);
  if (!width || !height || width * height > PIXEL_LIMIT) throw new Error("That picture is too large to read (50 megapixels at most).");
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const { x, y, side } = centreSquare(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = PICTURE_SIZE;
  canvas.height = PICTURE_SIZE;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot redraw pictures.");
  context.imageSmoothingQuality = "high";
  context.drawImage(bitmap, x, y, side, side, 0, 0, PICTURE_SIZE, PICTURE_SIZE);
  bitmap.close();
  for (const quality of [0.86, 0.72, 0.58, 0.44]) {
    for (const type of ["image/webp", "image/jpeg"]) {
      const data = canvas.toDataURL(type, quality);
      if (isUploadedPicture(data)) return data;
    }
  }
  throw new Error("That picture would not shrink small enough. Try a simpler one.");
}

export function PictureSettings({ picture, avatarSrc, signInPhoto, onChange }: Props) {
  const id = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pick = (next: AvatarPicture) => { setNote(null); onChange(next); };

  const useGravatar = async () => {
    const hash = await gravatarHash(email);
    if (!hash) { setNote("Type the e-mail address your Gravatar uses."); return; }
    setEmail("");
    pick({ source: "gravatar", gravatar: hash });
  };
  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try { pick({ source: "upload", upload: await shrink(file) }); }
    catch (error) { setNote(playerMessage(error, "That picture could not be read.")); }
    finally { setBusy(false); if (fileRef.current) fileRef.current.value = ""; }
  };

  const choice = (source: AvatarPicture["source"], label: string, preview: string | null, detail: string, onPick: (() => void) | null) => {
    const on = picture.source === source;
    return <li className={`picture-choice${on ? " is-on" : ""}`}>
      <span className="picture-choice-face"><AgentAvatar fallback={avatarSrc} picture={preview} /></span>
      <span className="picture-choice-copy"><b>{label}</b><small>{detail}</small></span>
      {onPick && <button type="button" className={`button ${on ? "ghost" : "primary"}`} aria-pressed={on} onClick={onPick} disabled={on}>{on ? "In use" : "Use"}</button>}
    </li>;
  };

  return <div className="picture-settings">
    <p>The face on your ID card. Your Paper-Fu avatar always stays underneath: if a picture cannot load, it shows instead.</p>
    <ul className="picture-choices">
      {choice("built-in", "Paper-Fu avatar", null, "The fighter you chose above.", () => pick(BUILT_IN))}
      {signInPhoto && choice("sign-in", "My sign-in photo", picture.source === "sign-in" ? signInPhoto : null, "The photo on the account you signed in with. It is only fetched once you choose it.", () => pick({ source: "sign-in" }))}
      {choice("gravatar", "Gravatar", picture.source === "gravatar" && picture.gravatar ? gravatarUrl(picture.gravatar) : null, "The picture your e-mail has on Gravatar.", null)}
      {choice("upload", "Your own picture", picture.source === "upload" ? picture.upload ?? null : null, "Any picture of yours, cropped square.", null)}
    </ul>
    <div className="picture-gravatar">
      <label htmlFor={`${id}-email`}>Gravatar e-mail</label>
      <div><input id={`${id}-email`} type="email" autoComplete="email" inputMode="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" />
        <button type="button" className="button ghost" onClick={() => void useGravatar()}>Use my Gravatar</button></div>
      <small>Only a one-way code (a hash) of the address goes to Gravatar, and only after you press the button. The address itself is not kept, but the code is, in your cloud save: anyone who already knows your address could work out the same code and match it. Choosing another picture deletes it.</small>
    </div>
    <div className="picture-upload">
      <input ref={fileRef} id={`${id}-file`} className="sr-only" type="file" accept={PICTURE_TYPES.join(",")} onChange={(event) => void upload(event.target.files?.[0])} />
      <label htmlFor={`${id}-file`} className="button ghost" aria-disabled={busy}>{busy ? "Shrinking…" : "Upload a picture"}</label>
      <small>Cropped square and shrunk to {PICTURE_SIZE}px on this device; its location and camera details are dropped. It rides your save (about {Math.round(UPLOAD_LIMIT * 0.75 / 1024)} KB at most).</small>
    </div>
    {note && <p className="picture-note" role="status">{note}</p>}
  </div>;
}
