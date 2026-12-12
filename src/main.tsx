import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../app/ui/globals.css";
import CompanionApp from "../app/shell/companion-app";
import PlaytestCardRouteLifecycle from "../app/mat/card-route-lifecycle";
import "../app/cards/card-inspector.css";
import "../app/mat/mat.css";
import "../app/ui/a11y-contrast.css";
import "../app/shell/mobile-pages.css";
import { reloadForNewVersion } from "../app/shell/lazy-with-retry";
import { applyThemeToDocument, readInitialTheme, readUserPreferences } from "../app/platform/user-preferences";
import { visitStorage } from "../app/platform/save-store.ts";
import { prepareSaves } from "../app/platform/save-startup.ts";

import { saveKey } from "../app/platform/save-manifest.ts";
const buildMeta = document.querySelector<HTMLMetaElement>('meta[name="ddb-build"]');
const currentBuild = buildMeta?.content;

if (import.meta.env.MODE !== "offline" && currentBuild && currentBuild !== "__DDB_BUILD__") {
  fetch(`${import.meta.env.BASE_URL}build.json?ts=${Date.now()}`, { cache: "no-store" })
    .then((response) => response.ok ? response.json() as Promise<{ build?: string }> : null)
    .then((payload) => {
      const latestBuild = payload?.build;
      if (!latestBuild || latestBuild === currentBuild) return;
      const reloadKey = saveKey(`ddb-reloaded-${latestBuild}`);
      if (visitStorage.getItem(reloadKey)) return;
      visitStorage.setItem(reloadKey, "1");
      const refreshedUrl = new URL(window.location.href);
      refreshedUrl.searchParams.set("_ddb_build", latestBuild.slice(0, 12));
      window.location.replace(refreshedUrl.toString());
    })
    .catch(() => undefined);
}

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
  window.addEventListener("load", () => {
    // Reload only when a new build's worker replaces an older one. A first visit's worker taking control (after it has
    // kept every file, which can take a while) serves the build already on screen, so reloading then would only throw
    // away what the player started, such as a match they just began.
    const updatingWorker = Boolean(navigator.serviceWorker.controller);
    let refreshingForWorker = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!updatingWorker || refreshingForWorker) return;
      refreshingForWorker = true;
      window.location.reload();
    });

    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: "none" })
      .then((registration) => registration.update())
      .catch(() => undefined);
  }, { once: true });
}

// Vite reports a failed preload of a deploy-removed file here; recover instead of leaving a blank page.
window.addEventListener("vite:preloadError", (event) => { if (reloadForNewVersion()) event.preventDefault(); });

// Saves first (migrations), then the theme and the app, so every page reads the migrated records.
prepareSaves();
const initialPreferences = readUserPreferences();
document.documentElement.dataset.accent = initialPreferences.accent;
applyThemeToDocument(readInitialTheme());
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <>
      <CompanionApp />
      <PlaytestCardRouteLifecycle />
    </>
  </StrictMode>,
);
