// The dock's settle window as a React hook, used by the phone dock and the table pill's DockRow (app/mat/dock-settle.ts
// has the rule). One capture handler on the dock covers its main buttons and every chip; `settling` lets the CSS show the new
// buttons arriving (a short label fade with full motion, nothing under reduced motion; the guard applies either way).
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { DOCK_SETTLE_MS, tapLands } from "./dock-settle.ts";

export function useDockSettle(signature: string) {
  const changedAt = useRef<number | null>(null);
  const [settling, setSettling] = useState(false);
  useLayoutEffect(() => {
    changedAt.current = performance.now();
    setSettling(true);
  }, [signature]);
  useEffect(() => {
    if (!settling) return;
    const timer = window.setTimeout(() => setSettling(false), DOCK_SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [settling, signature]);
  const onClickCapture = (event: MouseEvent) => {
    if (tapLands(changedAt.current, performance.now())) return;
    event.preventDefault();
    event.stopPropagation();
  };
  return { onClickCapture, "data-settling": settling || undefined };
}
