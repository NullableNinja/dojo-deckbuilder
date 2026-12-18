// A value drawn at random once per mounted component, and never while rendering. React may run a render again, or set
// one aside unused, so a random draw in a useState initializer can happen twice. That costs the player nothing (only the
// kept render shows), but it shifts the seeded stream the screenshot harness relies on (scripts/probes/shots.mjs; the
// mat's deal had the same problem, app/mat/mat-session.ts). Here the draw happens in a layout effect, which runs once
// for a committed component, before its first paint; a ref keeps the value if the effect runs again (StrictMode).
import { useLayoutEffect, useRef, useState } from "react";

/** `draw()`'s value, drawn once after the component is committed; null on the first render only (never painted). */
export function useDrawnOnce<T>(draw: () => T): T | null {
  const drawn = useRef<{ value: T } | null>(null);
  const [value, setValue] = useState<T | null>(null);
  useLayoutEffect(() => {
    drawn.current ??= { value: draw() };
    setValue(drawn.current.value);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return value;
}
