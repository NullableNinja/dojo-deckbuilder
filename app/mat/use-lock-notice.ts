// The lock notice (mat-clunky PR 3): when the player's own play locks cards that were playable (Stapled after a Block,
// a Combo that ends their Attacks), one line says why, through the shell's paper toast (a polite live region). It
// compares the hand's reasons each time the player can act on their own turn (the opponent's Defense in between is
// part of that turn); the opponent's own turn resets it, and it
// stays quiet while Auto plays, a dialog is open or the match is over. Read-only: it never touches the game.
import { useEffect, useRef } from "react";
import { usePaperToast } from "../ui/paper-toast-context.ts";
import { isPlayLock, lockNotice, type HandWhy, type WhyReason } from "./why-chip.ts";

/** Each hand card's reason, by instance ID (null: playable). */
export type HandSnapshot = ReadonlyMap<string, WhyReason | null>;

/** The line for cards that were not locked before and are now, grouped under the first new lock; null when none. */
export function newLockLine(before: HandSnapshot, after: HandSnapshot): string | null {
  const locked = [...after].filter(([id, reason]) => reason && isPlayLock(reason) && !(before.get(id) && isPlayLock(before.get(id) as WhyReason)));
  if (!locked.length || !before.size) return null;
  const cause = locked[0][1] as WhyReason;
  const same = locked.filter(([, reason]) => reason?.kind === cause.kind);
  return lockNotice(cause, same.length);
}

type Watch = { hand: readonly { instanceId?: string }[]; why: HandWhy; ownTurn: boolean; acting: boolean; quiet: boolean; tick: unknown };

/** Posts the lock line after a play that locks cards. `ownTurn`: it is the player's turn; `acting`: they can act now. */
export function useLockNotice({ hand, why, ownTurn, acting, quiet, tick }: Watch): void {
  const toast = usePaperToast();
  const last = useRef<HandSnapshot | null>(null);
  useEffect(() => {
    if (!ownTurn) { last.current = null; return; }
    if (quiet || !acting) return;
    const now: HandSnapshot = new Map(hand.flatMap((card) => card.instanceId ? [[card.instanceId, playableOrWhy(why(card.instanceId))] as const] : []));
    const line = last.current ? newLockLine(last.current, now) : null;
    last.current = now;
    if (line) toast({ kind: "note", group: "mat-lock", title: line, duration: 5000 });
  }, [tick, ownTurn, acting, quiet]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** handReasons says NOT NOW for a playable card; a lock is never that, so NOT NOW reads as "not locked". */
const playableOrWhy = (reason: WhyReason): WhyReason | null => reason.kind === "not-now" ? null : reason;
