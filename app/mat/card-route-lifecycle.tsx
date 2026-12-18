"use client";

// Keeps the address bar on the open card's #cards/... link while a Dossier is open over the Quick Duel mat, without
// unmounting the duel. Mounted once at the app root (src/main.tsx).
import { useEffect } from "react";
import type { Edition } from "../play/editions";
import { pushTransientRoute, replaceTransientRoute, serializeRoute, type SiteRoute } from "../shell/routing";

const VIEWER_SELECTOR = ".universal-card-inspector";
const VIEWER_BACKDROP_SELECTOR = ".universal-card-inspector-backdrop";
const VIEWER_CLOSE_SELECTOR = ".card-inspector-close";
const VIEWER_ID_SELECTOR = ".card-inspector-title-block .eyebrow";
const PLAYTEST_HASH = serializeRoute({ page: "playtest" });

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
 * Quick Duel keeps the duel mounted while the shared card Dossier is open, but
 * the address bar must expose the same canonical #cards/DDB-... deep link as the
 * Card Library. The unified router intentionally notifies the app shell when a
 * normal route changes, so this coordinator uses its transient route helpers:
 * the URL changes, the Playtest remains mounted, and a copied/reloaded URL still
 * opens the exact card through the normal Card Library route.
 */
export default function PlaytestCardRouteLifecycle() {
  useEffect(() => {
    let activeHash = "";
    let ownsTransientRoute = false;

    const restorePlaytestHash = () => {
      if (!ownsTransientRoute) return;
      if (!activeHash || window.location.hash === activeHash) {
        replaceTransientRoute({ page: "playtest" });
      }
      activeHash = "";
      ownsTransientRoute = false;
    };

    const syncFromViewer = () => {
      // Card Library already owns #cards/... through the normal router. This
      // lifecycle exists only for the inspector mounted over Quick Duel.
      if (!document.querySelector(".playtest-shell")) {
        activeHash = "";
        ownsTransientRoute = false;
        return;
      }

      const viewer = document.querySelector<HTMLElement>(VIEWER_SELECTOR);
      if (!viewer) {
        restorePlaytestHash();
        return;
      }

      const cardRoute = cardRouteFromViewer();
      if (!cardRoute) return;

      const nextHash = serializeRoute(cardRoute);
      if (!ownsTransientRoute) {
        activeHash = nextHash;
        ownsTransientRoute = true;
        if (window.location.hash === PLAYTEST_HASH) {
          pushTransientRoute(cardRoute);
        } else if (window.location.hash !== nextHash) {
          replaceTransientRoute(cardRoute);
        }
        return;
      }

      if (activeHash !== nextHash || window.location.hash !== nextHash) {
        activeHash = nextHash;
        replaceTransientRoute(cardRoute);
      }
    };

    const handleCloseCapture = (event: MouseEvent) => {
      if (!ownsTransientRoute) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest(`${VIEWER_SELECTOR} ${VIEWER_CLOSE_SELECTOR}`) || target?.matches(VIEWER_BACKDROP_SELECTOR)) {
        restorePlaytestHash();
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !ownsTransientRoute || !document.querySelector(VIEWER_SELECTOR)) return;
      restorePlaytestHash();
    };

    const handlePopState = () => {
      if (!ownsTransientRoute) return;
      if (activeHash && window.location.hash === activeHash) return;

      // Browser Back/Forward left the Dossier history entry. Close the overlay
      // so visible state and the URL cannot disagree.
      activeHash = "";
      ownsTransientRoute = false;
      document.querySelector<HTMLButtonElement>(`${VIEWER_SELECTOR} ${VIEWER_CLOSE_SELECTOR}`)?.click();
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
