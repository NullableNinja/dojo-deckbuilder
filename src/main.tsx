// The browser entry: listens for crashes (app/platform/crash-reporter.ts), applies the saved theme and accent before
// the first paint, mounts the app shell (CompanionApp) and the card-route keeper (app/mat/card-route-lifecycle.tsx)
// inside the last-resort crash boundary (app/shell/crash-boundary.tsx), and in development removes any service worker left
// from a production visit so a local build is never served from a stale cache.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../app/ui/globals.css";
import CompanionApp from "../app/shell/companion-app";
import PlaytestCardRouteLifecycle from "../app/mat/card-route-lifecycle";
import "../app/cards/card-inspector.css";
import "../app/mat/mat.css";
import "../app/ui/a11y-contrast.css";
import "../app/shell/mobile-pages.css";
import { applyThemeToDocument, readInitialTheme, readUserPreferences } from "../app/platform/user-preferences";
import { visitStorage } from "../app/platform/save-store.ts";
import { prepareSaves } from "../app/platform/save-startup.ts";
import { reopenShownResultSafely } from "../app/result/result-return.ts";

import { saveKey } from "../app/platform/save-manifest.ts";
import { loadedAssetPaths } from "../app/shell/loaded-assets.ts";
import { softFailure } from "../app/platform/soft-failure.ts";
import { installCrashCapture } from "../app/platform/crash-capture.ts";
import { CrashBoundary } from "../app/shell/crash-boundary";

// First, so an error anywhere below (the save migrations included) is reported.
installCrashCapture();
if (import.meta.env.DEV && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    const scope = new URL(import.meta.env.BASE_URL, window.location.origin).toString();
    navigator.serviceWorker.getRegistrations()
      .then(async (registrations) => {
        const localRegistrations = registrations.filter((registration) => registration.scope.startsWith(scope));
        if (!localRegistrations.length) return;
        await Promise.all(localRegistrations.map((registration) => registration.unregister()));
        const reloadKey = saveKey("ddb-dev-service-worker-cleared");
        if (navigator.serviceWorker.controller && !visitStorage.getItem(reloadKey)) {
          visitStorage.setItem(reloadKey, "1");
          window.location.reload();
        }
      })
      .catch(() => undefined);
  }, { once: true });
}

if (import.meta.env.PROD && import.meta.env.MODE !== "offline" && "serviceWorker" in navigator) {
  // Files a first visit loaded before the worker took control never passed through it: once the worker is active,
  // name them so it keeps them (public/sw.js KEEP_LOADED). Files loaded after it takes control pass through it.
  const keepLoaded = () => navigator.serviceWorker.ready.then((registration) => {
    const paths = loadedAssetPaths(performance.getEntriesByType("resource").map((entry) => entry.name), new URL(import.meta.env.BASE_URL, window.location.href).href);
    registration.active?.postMessage({ type: "KEEP_LOADED", paths });
  }).catch((error: unknown) => softFailure("service-worker-keep-loaded", error));
  window.addEventListener("load", () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: "none" })
      .then((registration) => registration.update())
      .catch(() => undefined);
    void keepLoaded();
  }, { once: true });
}

// Saves first (migrations), then the theme and the app, so every page reads the migrated records.
prepareSaves();
// A result that was on screen when this tab reloaded (or the phone discarded it) opens again, once. It can never stop
// the game from starting: anything wrong with the kept record is named and the tab opens as usual.
reopenShownResultSafely();
const initialPreferences = readUserPreferences();
document.documentElement.dataset.accent = initialPreferences.accent;
applyThemeToDocument(readInitialTheme());
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <CrashBoundary>
      <CompanionApp />
      <PlaytestCardRouteLifecycle />
    </CrashBoundary>
  </StrictMode>,
);
