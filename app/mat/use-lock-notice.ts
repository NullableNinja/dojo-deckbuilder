// The lock notice (mat-clunky PR 3): when the player's own play locks cards that were playable (Stapled after a Block,
// a Combo that ends their Attacks), one line says why, through the shell's paper toast (a polite live region). It
// compares the hand's reasons each time the player can act on their own turn (the opponent's Defense in between is
// part of that turn); the opponent's turn, the match's end or Auto taking the seat resets it, and it stays quiet
// while a dialog is open. Read-only: it never touches the game.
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

/** What the watcher sees at each render: the hand and its reasons, whose turn it is and whether the player can act. */
export type LockWatch = { hand: readonly { instanceId?: string }[]; why: HandWhy; ownTurn: boolean; acting: boolean; quiet: boolean };

/**
 * One look at the hand. The "before" hand is kept through any choice inside the player's own turn (the opponent's
 * Defense, a Combo's own choices): a lock that lands there still posts. It is forgotten only when the turn is not
 * the player's: the opponent's turn, the match over, or Auto playing the seat. Pure, so tests can step a session.
 */
export function watchStep(last: HandSnapshot | null, { hand, why, ownTurn, acting, quiet }: LockWatch): { last: HandSnapshot | null; line: string | null } {
  if (!ownTurn) return { last: null, line: null };
  if (quiet || !acting) return { last, line: null };
  const now: HandSnapshot = new Map(hand.flatMap((card) => card.instanceId ? [[card.instanceId, playableOrWhy(why(card.instanceId))] as const] : []));
  return { last: now, line: last ? newLockLine(last, now) : null };
}

/** Posts the lock line after a play that locks cards (one toast group: a new lock replaces the last line). */
export function useLockNotice({ tick, ...watch }: LockWatch & { tick: unknown }): void {
  const toast = usePaperToast();
  const last = useRef<HandSnapshot | null>(null);
  useEffect(() => {
    const step = watchStep(last.current, watch);
    last.current = step.last;
    if (step.line) toast({ kind: "note", group: "mat-lock", title: step.line, duration: 5000 });
  }, [tick, watch.ownTurn, watch.acting, watch.quiet]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** handReasons says NOT NOW for a playable card; a lock is never that, so NOT NOW reads as "not locked". */
const playableOrWhy = (reason: WhyReason): WhyReason | null => reason.kind === "not-now" ? null : reason;
