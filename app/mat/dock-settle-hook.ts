// The dock's settle window as a React hook, used by the phone dock and the table pill's DockRow (app/mat/dock-settle.ts
// has the rule). One capture handler on the dock covers its main buttons and every chip; `settling` lets the CSS show the new
// buttons arriving (a short label fade with full motion, nothing under reduced motion; the guard applies either way).
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { DOCK_SETTLE_MS, dockChanged, dockTap, settleStart } from "./dock-settle.ts";

export function useDockSettle(signature: string) {
  const settle = useRef(settleStart());
  const shownSignature = useRef(signature);
  const [openedAt, setOpenedAt] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (shownSignature.current === signature) return; // the dock's first appearance opens no window
    shownSignature.current = signature;
    const now = performance.now();
    settle.current = dockChanged(settle.current, now);
    if (settle.current.changedAt === now) setOpenedAt(now);
  }, [signature]);
  useEffect(() => {
    if (openedAt === null) return;
    const timer = window.setTimeout(() => setOpenedAt(null), DOCK_SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [openedAt]);
  const onClickCapture = (event: MouseEvent) => {
    // A click with no pointer behind it (detail 0) is the keyboard's or assistive tech's: never held.
    const tap = dockTap(settle.current, performance.now(), event.detail > 0);
    settle.current = tap.state;
    if (tap.lands) return;
    event.preventDefault();
    event.stopPropagation();
  };
  return { onClickCapture, "data-settling": openedAt !== null || undefined };
}
