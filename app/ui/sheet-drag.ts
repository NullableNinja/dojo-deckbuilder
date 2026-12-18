// A bottom sheet's drag handle (design study W2-06): drag the sheet down past SHEET_CLOSE_DISTANCE to close it, or tap the
// handle, which is a real button (its keyboard and screen-reader equivalent). The sheet follows the finger while it is
// dragged and snaps back when let go short; no animation is added, so reduced motion has nothing to remove.
import { useRef, type MouseEvent, type PointerEvent, type RefObject } from "react";

/** How far down (px) a drag must carry the sheet to close it. */
export const SHEET_CLOSE_DISTANCE = 90;
/** Movement under this (px) is a tap, not a drag. */
const TAP_SLOP = 6;

/** What letting go of the handle does: a tap closes (the button), a long enough drag closes, a short one snaps back. */
export function sheetDragOutcome(distance: number, dragged: boolean): "tap" | "close" | "stay" {
  if (!dragged) return "tap";
  return distance >= SHEET_CLOSE_DISTANCE ? "close" : "stay";
}

/** Handlers for the handle button; `sheet` is the element that moves with the finger. */
export function useSheetDrag(sheet: RefObject<HTMLElement | null>, onClose: () => void) {
  const start = useRef<number | null>(null);
  const dragged = useRef(false);
  const follow = (distance: number) => { if (sheet.current) sheet.current.style.translate = distance ? `0 ${distance}px` : ""; };
  const distanceTo = (event: PointerEvent) => Math.max(0, event.clientY - (start.current ?? event.clientY));
  return {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      start.current = event.clientY;
      dragged.current = false;
      event.currentTarget.setPointerCapture?.(event.pointerId);
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      if (start.current === null) return;
      const distance = distanceTo(event);
      if (distance > TAP_SLOP) dragged.current = true;
      if (dragged.current) follow(distance);
    },
    onPointerUp(event: PointerEvent<HTMLElement>) {
      if (start.current === null) return;
      const outcome = sheetDragOutcome(distanceTo(event), dragged.current);
      start.current = null;
      follow(0);
      if (outcome === "close") onClose();
    },
    onPointerCancel() { start.current = null; follow(0); },
    // The click that follows a drag was the drag's, not a tap.
    onClick(event: MouseEvent<HTMLElement>) {
      if (dragged.current) { dragged.current = false; event.preventDefault(); return; }
      onClose();
    },
  };
}
