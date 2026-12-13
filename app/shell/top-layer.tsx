// The one rule for full-screen overlays (owner, Dec 12: "on the phone's Ascend, a card I open opens BEHIND the Ascend
// screen"). A modal <dialog> (the Ascend desk, the ID card, the Desk, a file sheet) sits in the browser's top layer,
// above every z-index, and makes the rest of the page inert; an overlay drawn as a fixed <div> with a big z-index opens
// under it, where it cannot be seen or touched. So every modal overlay renders inside <TopLayer>: a bare, transparent
// modal <dialog> that holds the overlay exactly as it was drawn, and opens in the top layer above whatever opened it.
//
//   - The overlay keeps its own look, focus handling and Escape (the dialog's own Escape close is prevented, so the
//     overlay closes the way it always has, and focus returns where the overlay sends it).
//   - `rank` keeps the old stacking between overlays that can be open together: a higher rank stays above a lower
//     one whichever opened last (the level-up ceremony over the payroll, an unlock over both). Equal ranks stack in
//     the order they opened (a card opened from a pack reveal sits over the reveal).
//   - Each open layer holds the shell (app/shell/shell-busy.ts), as a modal dialog does.
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { holdShell } from "./shell-busy";
import { softFailure } from "../platform/soft-failure.ts";

/** The stacking ranks, low to high; the order the overlays' old z-indexes gave them. */
export const LAYER = { page: 0, sheet: 1, celebration: 2, payroll: 3, levelUp: 4, unlock: 5 } as const;

type Layer = { rank: number; dialog: HTMLDialogElement };
const openLayers = new Set<Layer>();

function show(dialog: HTMLDialogElement) {
  if (typeof dialog.showModal === "function") { try { dialog.showModal(); return; } catch (error) { softFailure("top-layer-show-modal", error); /* fall through */ } }
  dialog.setAttribute("open", "");
  dialog.dataset.fallback = "";
}

function hide(dialog: HTMLDialogElement) {
  if (!dialog.open) return;
  if ("fallback" in dialog.dataset) { dialog.removeAttribute("open"); delete dialog.dataset.fallback; return; }
  dialog.close();
}

/** Opens `dialog` in the top layer without taking focus from something already inside it. */
function raise(dialog: HTMLDialogElement) {
  const focused = document.activeElement;
  hide(dialog);
  show(dialog);
  if (focused instanceof HTMLElement && dialog.contains(focused)) focused.focus({ preventScroll: true });
}

export function TopLayer({ open = true, rank = LAYER.page, children }: { open?: boolean; rank?: number; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog || !open) return;
    raise(dialog);
    // A layer that must stay above this one goes back on top, lowest first.
    for (const other of [...openLayers].filter((layer) => layer.rank > rank).sort((a, b) => a.rank - b.rank)) raise(other.dialog);
    const layer = { rank, dialog };
    openLayers.add(layer);
    const release = holdShell("modal");
    // The browser may still close the dialog itself (a repeated Escape with no user activation): the overlay decides
    // when it closes, so a layer closed under it opens again unless the overlay has gone.
    const reopen = () => queueMicrotask(() => { if (openLayers.has(layer) && !dialog.open) show(dialog); });
    dialog.addEventListener("close", reopen);
    return () => { openLayers.delete(layer); dialog.removeEventListener("close", reopen); release(); hide(dialog); };
  }, [open, rank]);
  if (typeof document === "undefined") return null;
  return createPortal(<dialog ref={ref} className="top-layer" onCancel={(event) => event.preventDefault()}>{children}</dialog>, document.body);
}
