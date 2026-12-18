import { lazy, useEffect, useSyncExternalStore, type ComponentProps, type ComponentType, type LazyExoticComponent } from "react";
import { navigate } from "./routing";
import { shellQuiet } from "./shell-busy";
import { buildCheckUrl, claimStaleBuildReload, servedBuildDiffers, sessionStoreOrNull } from "./stale-build.ts";
import { softFailure } from "../platform/soft-failure.ts";
import { SavedActivityLinks } from "./saved-activity-links";
import { retryableImport, type RetryableImport } from "./retryable-import.ts";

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

/** The page could not be loaded: it tries again by itself when the connection comes back, or in place on "Try again". */
function LoadFailedNotice({ onRetry }: { onRetry: () => void }) {
  useEffect(() => {
    window.addEventListener("online", onRetry);
    return () => window.removeEventListener("online", onRetry);
  }, [onRetry]);
  return <section className="mat-loading load-failure paper-stack" role="alert">
    <span className="eyebrow">Filing error</span>
    <h2>This file couldn't be loaded</h2>
    <p>{navigator.onLine ? "The connection dropped while loading." : "This page needs the network the first time. It will open by itself when you're back online."} {SAVE_IS_SAFE}</p>
    <div className="load-failure-actions">
      <button type="button" className="button primary" onClick={onRetry}>Try again</button>
      <SavedActivityLinks />
      <button type="button" className="button" onClick={() => navigate({ page: "home" })}>Back to Home</button>
    </div>
  </section>;
}

/** One attempt at the page: the page itself, the failure notice (retrying through `source`), or the new-version path. */
async function loadPage<T extends ComponentType<any>>(source: RetryableImport<{ default: T }>): Promise<{ default: T }> {
  try {
    return await source.get();
  } catch (error) {
    console.warn("A page file could not be loaded.", error);
    if (!(await newerBuildIsServed())) return { default: (() => <LoadFailedNotice onRetry={source.retry} />) as unknown as T };
    if (reloadForNewVersion()) return new Promise<{ default: T }>(() => undefined); // the fallback stays up while the page reloads
    return { default: NewVersionNotice as unknown as T };
  }
}

/**
 * React.lazy that survives a deploy and a dropped connection: when the build check confirms a newer version, a failed
 * file load reloads the page once, then explains. Any other failure shows a notice that retries in place (by itself when
 * the device comes back online), and the page opened again later loads afresh: React.lazy caches what it resolved, so
 * each attempt gets its own lazy page (app/shell/retryable-import.ts).
 */
export function lazyWithRetry<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  const source = retryableImport(load);
  const pages = new Map<number, LazyExoticComponent<T>>();
  const pageFor = (version: number) => {
    if (!pages.has(version)) pages.set(version, lazy(() => loadPage(source)));
    return pages.get(version)!;
  };
  return function RetryingPage(props: ComponentProps<T>) {
    // Left after a failure (Back to Home, another tab): the next visit loads afresh. A cleanup, so it runs only for a
    // mount that was shown, never for a render that suspended while loading.
    useEffect(() => () => source.freshAfterFailure(), []);
    const version = useSyncExternalStore(source.subscribe, source.version, source.version);
    const Page = pageFor(version) as unknown as ComponentType<ComponentProps<T>>;
    return <Page {...props} />;
  };
}
