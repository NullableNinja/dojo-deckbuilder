// A hook so the phone's Back gesture closes an open sheet instead of leaving the page behind it.
import { useEffect, useRef } from "react";
import { holdOverlayEntry } from "./overlay-history.ts";

export { skipStaleOverlayEntries } from "./overlay-history.ts";

/**
 * The phone's Back gesture closes an open sheet instead of changing the page behind it (mobile audit shell-1): while
 * `open`, the overlay holds one history entry (app/shell/overlay-history.ts) and Back runs `close`.
 */
export function useBackCloses(id: string, open: boolean, close: () => void) {
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    if (!open || typeof window === "undefined") return;
    return holdOverlayEntry(id, () => closeRef.current());
  }, [id, open]);
}
