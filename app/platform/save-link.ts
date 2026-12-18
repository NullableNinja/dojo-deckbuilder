// The #save/<code> link a transfer QR carries, and the history it leaves once its save is loaded. Framework-free, so
// tests/shell/overlay-history.test.mjs runs the scan → load → Back steps against a stand-in history.

/** A link that opens this site with the code ready to load (what the QR carries). */
export const saveLink = (code: string) => `${window.location.origin}${window.location.pathname}#save/${code}`;

/**
 * Whether the saves sheet holds a Back entry (app/ui/file-sheet.tsx `backCloses`). Not when a #save/<code> link opened
 * it: loading rewrites the current entry to #save, and a held entry would be the one rewritten, leaving the link
 * under it for Back to offer the same save again. Nor would Chrome on Android keep an entry pushed without a tap.
 */
export const savesSheetHoldsBack = (initialCode?: string) => !initialCode;

/** Rewrites a #save/<code> address to #save before the reload, so the reloaded page does not offer the save again. */
export function leaveSaveLink() {
  window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#save`);
}
