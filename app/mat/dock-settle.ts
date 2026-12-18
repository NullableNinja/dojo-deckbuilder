// The dock's settle window (P2-01): when the dock's actions change (a new phase's main button mounts in the same slot,
// a scene or Combo chip appears), taps are held for a moment, so a double tap can't skip a phase or spend an ability
// that was not on screen when the finger went down. Pure: the hook is app/mat/dock-settle-hook.tsx.

/** How long after a change the dock ignores taps. Covers a quick double tap (the scanner measured 120, 250 and 400 ms gaps) without blocking a read-then-tap. */
export const DOCK_SETTLE_MS = 450;

/** What the dock offers, as one string of action ids: labels can change under a button without making it a new action. */
export const dockSignature = (buttons: readonly { id: string }[], chips: readonly { id: string }[]) =>
  `${buttons.map((button) => button.id).join(",")}|${chips.map((chip) => chip.id).join(",")}`;

/** Whether a tap at `now` lands, given when the dock last changed (null: it never has). */
export const tapLands = (changedAt: number | null, now: number, settle = DOCK_SETTLE_MS) => changedAt === null || now - changedAt >= settle;
