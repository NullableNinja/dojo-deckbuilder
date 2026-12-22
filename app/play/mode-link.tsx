// Links into a mode a player may not have opened yet (row 16 of docs/qa/new-player-30min.md): Home's "Today's work" and
// the arc-complete screen's Forge led a new player into a locked mode's gate with no warning. A link into a mode goes
// through here: open, it is an ordinary link or button; locked, it reads as its label and when it opens ("Opens at
// Clearance Level 7") and leads nowhere. One rule for every mode (app/play/mode-locks.ts).
import type { ReactNode } from "react";
import { useModeAccess } from "./mode-gate";
import { opensAt, opensAtWords } from "./mode-locks.ts";
import { navigate, serializeRoute, type SiteRoute } from "../shell/routing";

/** `opensAt` for the career on this device, kept current as it levels up. */
export function useOpensAt(route: SiteRoute): number | null {
  return opensAt(useModeAccess(), route);
}

/** A locked mode's entry: its label, muted, and when it opens beneath. Not a control: there is nowhere to go yet. */
export function LockedEntry({ level, className = "", children }: { level: number; className?: string; children: ReactNode }) {
  return <span className={`mode-locked${className ? ` ${className}` : ""}`}>{children}<span className="sr-only">, </span><small className="mode-locked-when">{opensAtWords(level)}</small></span>;
}

/** What a locked entry shows: when it opens, or the label alone when something beside it already says so. */
function Locked({ level, className, saysWhen, children }: { level: number; className?: string; saysWhen: boolean; children: ReactNode }) {
  return saysWhen ? <LockedEntry level={level} className={className}>{children}</LockedEntry> : <span className={className}>{children}</span>;
}

type ModeEntryProps = { route: SiteRoute; className?: string; saysWhen?: boolean; children: ReactNode };

/** A link into a mode. Open: an ordinary link (with a trailing arrow when `arrow`). Locked: see `Locked`. */
export function ModeLink({ route, className, arrow = false, saysWhen = true, children }: ModeEntryProps & { arrow?: boolean }) {
  const level = useOpensAt(route);
  if (level === null) return <a className={className} href={serializeRoute(route)}>{children}{arrow && <> <span aria-hidden="true">→</span></>}</a>;
  return <Locked level={level} className={className} saysWhen={saysWhen}>{children}</Locked>;
}

/**
 * A button into a mode, for places that act before they go (`onGo` closes a sheet, say). Locked: see `Locked`, drawn
 * with `lockedClassName` rather than the button's own class so it never looks pressable.
 */
export function ModeButton({ route, className, lockedClassName, saysWhen = true, onGo, children }: ModeEntryProps & { lockedClassName?: string; onGo?: () => void }) {
  const level = useOpensAt(route);
  if (level === null) return <button type="button" className={className} onClick={() => { onGo?.(); navigate(route); }}>{children}</button>;
  return <Locked level={level} className={lockedClassName} saysWhen={saysWhen}>{children}</Locked>;
}
