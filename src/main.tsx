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

import { saveKey } from "../app/platform/save-manifest.ts";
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
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: "none" })
      .then((registration) => registration.update())
      .catch(() => undefined);
  }, { once: true });
}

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
