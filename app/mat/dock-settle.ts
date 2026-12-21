// The dock's settle window (P2-01): when a pointer tap on the dock changes the dock's actions (a new phase's main button
// mounts in the same slot, a scene or Combo chip appears under the finger), the dock's next taps are held for a moment,
// so a double tap can't skip a phase or spend an ability that was not on screen when the finger went down. A change that
// came from anywhere else (a card picked in the hand, the opponent's move, the dock's first appearance) opens no window,
// and the keyboard is never held, so a deliberate select-then-confirm lands at once. Pure: the hook is
// app/mat/dock-settle-hook.ts.

/** How long after a change the dock ignores taps. Covers a quick double tap (the scanner measured 120, 250 and 400 ms gaps) without blocking a read-then-tap. */
export const DOCK_SETTLE_MS = 450;

/** What the dock offers, as one string of action ids: labels can change under a button without making it a new action. */
export const dockSignature = (buttons: readonly { id: string }[], chips: readonly { id: string }[]) =>
  `${buttons.map((button) => button.id).join(",")}|${chips.map((chip) => chip.id).join(",")}`;

/** Whether a tap at `now` lands, given when the window last opened (null: it never has). */
export const tapLands = (changedAt: number | null, now: number, settle = DOCK_SETTLE_MS) => changedAt === null || now - changedAt >= settle;

/** When the settle window last opened, and when a pointer tap last landed on the dock (null: not since the last change). */
export type DockSettle = { changedAt: number | null; dockTapAt: number | null };
export const settleStart = (): DockSettle => ({ changedAt: null, dockTapAt: null });

/** A tap on the dock: whether it lands, and the state after it. Only a pointer tap is ever held, or can open a window. */
export function dockTap(state: DockSettle, now: number, pointer: boolean): { lands: boolean; state: DockSettle } {
  if (!pointer) return { lands: true, state };
  if (!tapLands(state.changedAt, now)) return { lands: false, state };
  return { lands: true, state: { ...state, dockTapAt: now } };
}

/** The dock's actions changed: the window opens only when a pointer tap on the dock just caused it. */
export function dockChanged(state: DockSettle, now: number): DockSettle {
  const causedByDockTap = state.dockTapAt !== null && now - state.dockTapAt < DOCK_SETTLE_MS;
  return { changedAt: causedByDockTap ? now : state.changedAt, dockTapAt: null };
}
