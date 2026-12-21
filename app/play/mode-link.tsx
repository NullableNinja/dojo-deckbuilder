// Links into a mode a player may not have opened yet (row 16 of docs/qa/new-player-30min.md): Home's "Today's work" and
// the arc-complete screen's Forge led a new player into a locked mode's gate with no warning. A link into a mode goes
// through here: open, it is an ordinary link or button; locked, it reads as its label and when it opens ("Opens at
// Clearance Level 7") and leads nowhere. One rule for every mode (app/play/mode-locks.ts).
import type { ReactNode } from "react";
import { useModeAccess } from "./mode-gate";
import { opensAt, opensAtWords } from "./mode-locks.ts";
import { serializeRoute, type SiteRoute } from "../shell/routing";

/** `opensAt` for the career on this device, kept current as it levels up. */
export function useOpensAt(route: SiteRoute): number | null {
  return opensAt(useModeAccess(), route);
}

/** A locked mode's entry: its label, muted, and when it opens beneath. Not a control: there is nowhere to go yet. */
export function LockedEntry({ level, className = "", children }: { level: number; className?: string; children: ReactNode }) {
  return <span className={`mode-locked${className ? ` ${className}` : ""}`}>{children}<small className="mode-locked-when">{opensAtWords(level)}</small></span>;
}

/**
 * A link into a mode. Open: an ordinary link (with a trailing arrow when `arrow`). Locked: a LockedEntry, or the label
 * alone when `saysWhen` is false because something beside it already says when the mode opens.
 */
export function ModeLink({ route, className, arrow = false, saysWhen = true, children }: { route: SiteRoute; className?: string; arrow?: boolean; saysWhen?: boolean; children: ReactNode }) {
  const level = useOpensAt(route);
  if (level === null) return <a className={className} href={serializeRoute(route)}>{children}{arrow && <> <span aria-hidden="true">→</span></>}</a>;
  return saysWhen ? <LockedEntry level={level} className={className}>{children}</LockedEntry> : <span className={className}>{children}</span>;
}
