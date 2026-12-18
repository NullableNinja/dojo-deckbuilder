// Lazy page loading that survives a new deploy: when a file fails to load and the build check confirms a newer
// version, the page reloads once (only while nothing has the player's attention); any other failure offers a retry.
import { lazy, type ComponentType } from "react";
import { navigate } from "./routing";
import { shellQuiet } from "./shell-busy";
import { buildCheckUrl, claimStaleBuildReload, servedBuildDiffers, sessionStoreOrNull } from "./stale-build.ts";
import { softFailure } from "../platform/soft-failure.ts";
import { SavedActivityLinks } from "./saved-activity-links";

/** Reload once to pick up the newest deploy. Returns false when it already tried (or cannot track that safely). */
export function reloadForNewVersion(): boolean {
  if (!navigator.onLine || !shellQuiet(document)) return false;
  if (!claimStaleBuildReload(sessionStoreOrNull(), Date.now())) return false;
  window.location.reload();
  return true;
}

/** Asks the network (never a cache or the service worker) for the current page and compares its game files with this one's. Any doubt answers false. */
async function newerBuildIsServed(): Promise<boolean> {
  try {
    const open = Array.from(document.querySelectorAll<HTMLScriptElement>('script[type="module"][src]'), (script) => script.getAttribute("src") ?? "");
    const response = await fetch(buildCheckUrl(window.location.pathname, Date.now()), { cache: "no-store" });
    return response.ok && servedBuildDiffers(open, await response.text());
  } catch (error) {
    softFailure("build-check", error);
    return false;
  }
}

const SAVE_IS_SAFE = "Your career and saved settings stay on this device.";

function NewVersionNotice() {
  return <section className="mat-loading load-failure paper-stack" role="alert">
    <span className="eyebrow">Department memo</span>
    <h2>A newer version of the game was filed</h2>
    <p>This page was opened before the latest update, so part of it can no longer be found. Reloading fetches the new version. {SAVE_IS_SAFE}</p>
    <div className="load-failure-actions">
      <button type="button" className="button primary" onClick={() => window.location.reload()}>Reload the game</button>
      <SavedActivityLinks />
    </div>
  </section>;
}

function LoadFailedNotice() {
  return <section className="mat-loading load-failure paper-stack" role="alert">
    <span className="eyebrow">Filing error</span>
    <h2>This file couldn't be loaded</h2>
    <p>{navigator.onLine ? "The connection may have dropped." : "This page needs files that are not available offline yet."} {SAVE_IS_SAFE}</p>
    <div className="load-failure-actions">
      <button type="button" className="button primary" onClick={() => window.location.reload()}>Try again</button>
      <SavedActivityLinks />
      <button type="button" className="button" onClick={() => navigate({ page: "home" })}>Back to Home</button>
    </div>
  </section>;
}

/**
 * React.lazy that survives a deploy: when the build check confirms a newer version, a failed file load reloads the page
 * once, then explains. Any other failure says the file could not be loaded and offers a retry.
 */
export function lazyWithRetry<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  return lazy(async () => {
    try {
      return await load();
    } catch (error) {
      console.warn("A page file could not be loaded.", error);
      if (!(await newerBuildIsServed())) return { default: LoadFailedNotice as unknown as T };
      if (reloadForNewVersion()) return new Promise<{ default: T }>(() => undefined); // the fallback stays up while the page reloads
      return { default: NewVersionNotice as unknown as T };
    }
  });
}
