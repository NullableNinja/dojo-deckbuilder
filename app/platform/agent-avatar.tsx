// The player's face wherever it shows (the badge, the ID card, Settings, Home): their own picture when they chose one
// (app/platform/avatar-picture.ts), else the built-in avatar. A picture from another site is drawn with no referrer, and any
// picture that fails (offline, a removed photo, Gravatar's 404 for an unknown address) falls back to the built-in
// avatar at once, so the face is never an empty square.
import { useEffect, useState, type ImgHTMLAttributes } from "react";
import "./picture-settings.css";

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "alt" | "referrerPolicy" | "onError"> & {
  /** The built-in avatar's picture: always there underneath. */
  fallback: string;
  /** The player's own picture, or null for the built-in avatar. */
  picture?: string | null;
};

export function AgentAvatar({ fallback, picture = null, ...rest }: Props) {
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => { setFailed(null); }, [picture]);
  const src = picture && failed !== picture ? picture : fallback;
  // data-picture="own": a photo fills its frame (object-fit: cover, app/platform/picture-settings.css), where the built-in
  // fighters stand inside theirs.
  return <img {...rest} src={src} alt="" referrerPolicy="no-referrer" decoding="async" data-picture={src === picture ? "own" : undefined} onError={() => { if (src === picture) setFailed(picture); }} />;
}
