// Nested dialogs: the innermost open one owns Escape. A dialog that closes on Escape opens an escape layer when it opens
// and releases it when it closes; one keydown listener hands each Escape to the layer opened last, and to that layer
// alone, so a card inspector opened from the Acquisition Desk closes by itself and the desk stays open under it.
// Framework-free, so Node tests the rule against a stand-in window.

type EscapeLayer = { close: () => void };

/** The open layers, oldest first: the last one is the innermost dialog. */
const openLayers: EscapeLayer[] = [];

/** Hands one Escape to the innermost open layer, and marks the key as used so no other handler acts on it too. */
function closeInnermost(event: KeyboardEvent): void {
  if (event.key !== "Escape") return;
  const innermost = openLayers[openLayers.length - 1];
  if (!innermost) return;
  event.preventDefault();
  innermost.close();
}

/**
 * Opens an escape layer above every layer already open; Escape then runs `close` while no layer opened after it is
 * still open. Returns the release, to call when the dialog closes however it closes (Escape, a button, a tap outside).
 */
export function openEscapeLayer(close: () => void): () => void {
  const layer: EscapeLayer = { close };
  if (!openLayers.length) window.addEventListener("keydown", closeInnermost);
  openLayers.push(layer);
  return () => {
    const at = openLayers.indexOf(layer);
    if (at < 0) return;
    openLayers.splice(at, 1);
    if (!openLayers.length) window.removeEventListener("keydown", closeInnermost);
  };
}
