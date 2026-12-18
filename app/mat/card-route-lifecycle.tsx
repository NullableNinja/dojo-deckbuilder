"use client";

// Keeps the address bar on the open card's #cards/... link while a Dossier is open over the Quick Duel mat, without
// unmounting the duel. Mounted once at the app root (src/main.tsx).
import { useEffect } from "react";
import type { Edition } from "../play/editions";
import { type SiteRoute } from "../shell/routing";
import { cardEntry } from "./card-route-history";

const VIEWER_SELECTOR = ".universal-card-inspector";
const VIEWER_BACKDROP_SELECTOR = ".universal-card-inspector-backdrop";
const VIEWER_CLOSE_SELECTOR = ".card-inspector-close";
const VIEWER_ID_SELECTOR = ".card-inspector-title-block .eyebrow";

/** The card the open Dossier shows, as its Card Library route. Catalog IDs repeat across printings, so a Second
 *  Printing card (data-edition on the Dossier) links to its own printing's tab. */
const cardRouteFromViewer = (): SiteRoute | null => {
  const eyebrow = document.querySelector<HTMLElement>(VIEWER_ID_SELECTOR)?.textContent ?? "";
  const cardId = eyebrow.split("·")[0]?.trim() || "";
  if (!cardId) return null;
  const edition = document.querySelector<HTMLElement>(VIEWER_SELECTOR)?.dataset.edition as Edition | undefined;
  return edition === "second-printing" ? { page: "cards", edition, cardId } : { page: "cards", cardId };
};

/**
 * A mat (Quick Duel, a friend's table, Kata) stays mounted while the shared card
 * Dossier is open, but the address bar must expose the same canonical
 * #cards/DDB-... deep link as the Card Library. The Dossier holds one transient
 * history entry over the mat's own address (app/mat/card-route-history.ts): the
 * mat stays mounted, Back closes the Dossier and stays on the mat, and a
 * copied/reloaded URL still opens the exact card through the Card Library route.
 */
export default function PlaytestCardRouteLifecycle() {
  useEffect(() => {
    const entry = cardEntry();

    const syncFromViewer = () => {
      // Card Library already owns #cards/... through the normal router. This
      // lifecycle exists only for the inspector mounted over a mat.
      if (!document.querySelector(".playtest-shell")) {
        entry.reset();
        return;
      }
      if (!document.querySelector(VIEWER_SELECTOR)) {
        entry.close();
        return;
      }
      const cardRoute = cardRouteFromViewer();
      if (cardRoute) entry.open(cardRoute);
    };

    const handleCloseCapture = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest(`${VIEWER_SELECTOR} ${VIEWER_CLOSE_SELECTOR}`) || target?.matches(VIEWER_BACKDROP_SELECTOR)) entry.close();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && document.querySelector(VIEWER_SELECTOR)) entry.close();
    };

    // Browser Back/Forward left the Dossier's entry: close the overlay so visible state and the URL cannot disagree.
    const handlePopState = () => {
      const showing = document.querySelector(".playtest-shell") && document.querySelector(VIEWER_SELECTOR) ? cardRouteFromViewer() : null;
      if (entry.left(showing)) document.querySelector<HTMLButtonElement>(`${VIEWER_SELECTOR} ${VIEWER_CLOSE_SELECTOR}`)?.click();
    };

    const observer = new MutationObserver(syncFromViewer);
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    document.addEventListener("click", handleCloseCapture, true);
    document.addEventListener("mousedown", handleCloseCapture, true);
    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("popstate", handlePopState);
    syncFromViewer();

    return () => {
      observer.disconnect();
      document.removeEventListener("click", handleCloseCapture, true);
      document.removeEventListener("mousedown", handleCloseCapture, true);
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("popstate", handlePopState);
    };
  }, []);

  return null;
}
