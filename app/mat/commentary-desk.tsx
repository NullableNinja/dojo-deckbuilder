// The Ringside Commentary Desk on the mat: the two announcers' latest calls pop up as speech bubbles at the top of
// the stage (clear of the hand) and fade after a few seconds, a polite live region reads the play-by-play to screen
// readers, and the full transcript is in the Fight log. Lines come from app/mat/commentary.ts.
import { useEffect, useState } from "react";
import { AVATAR_IMAGES } from "../platform/avatar-catalog";
import type { AvatarKey } from "../platform/user-preferences";
import { ANNOUNCERS, type CommentaryLine } from "./commentary";
import "./commentary-desk.css";

const HOLD_MS = 5200; // keep in step with --commentary-hold in commentary-desk.css

function Speaker({ line }: { line: CommentaryLine }) {
  const announcer = ANNOUNCERS[line.voice];
  return <p className={`commentary-line commentary-line--${line.voice}`}>
    <img src={AVATAR_IMAGES[announcer.avatar as AvatarKey]} alt="" />
    <span><b>{announcer.name}</b><span>{line.text}</span></span>
  </p>;
}

/** The bubbles show the newest batch of calls and fade after a few seconds; the live region keeps them. */
export function CommentaryDesk({ lines, still }: { lines: CommentaryLine[]; still: boolean }) {
  const latest = lines.slice(-2);
  const key = latest.map((line) => line.id).join("|");
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!latest.length) return;
    setVisible(true);
    const timer = window.setTimeout(() => setVisible(false), HOLD_MS);
    return () => window.clearTimeout(timer);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const spoken = lines.filter((line) => line.voice === "pbp").at(-1);
  return <>
    <p className="sr-only" role="log" aria-live="polite" aria-relevant="additions">{spoken ? `${ANNOUNCERS.pbp.name}: ${spoken.text}` : ""}</p>
    {visible && latest.length > 0 && <aside className={`commentary-chyron${still ? " is-still" : ""}`} key={key} aria-hidden="true">
      {latest.map((line) => <Speaker line={line} key={line.id} />)}
    </aside>}
  </>;
}

/** The whole broadcast so far, newest first, for the Fight log dialog. */
export function CommentaryTranscript({ lines }: { lines: CommentaryLine[] }) {
  if (!lines.length) return null;
  return <section className="commentary-transcript" aria-labelledby="commentary-transcript-title">
    <h3 id="commentary-transcript-title">Press box transcript</h3>
    <ol>{[...lines].reverse().map((line) => <li key={line.id} className={`is-${line.voice}`}><b>{ANNOUNCERS[line.voice].name}</b> {line.text}</li>)}</ol>
  </section>;
}
