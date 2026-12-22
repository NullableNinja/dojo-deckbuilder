// Lazy pages that survive a deploy and a dropped connection: the failure notices, the retry in place, the reload
// fallback when a retry fails online, and focus handed back after a retry (P2-08; app/shell/retryable-import.ts).
import { lazy, useCallback, useEffect, useRef, useSyncExternalStore, type ComponentProps, type ComponentType, type LazyExoticComponent, type ReactNode } from "react";
import { navigate } from "./routing";
import { shellQuiet } from "./shell-busy";
import { buildCheckUrl, claimStaleBuildReload, servedBuildDiffers, sessionStoreOrNull } from "./stale-build.ts";
import { softFailure } from "../platform/soft-failure.ts";
import { SavedActivityLinks } from "./saved-activity-links";
import { retryableImport, type RetryableImport } from "./retryable-import.ts";
import { focusNewPage } from "./route-focus";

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
const OFFLINE_COPY = "This part needs the network. It will load by itself when you're back online.";
const reloadTheGame = () => window.location.reload();
const backToHome = () => navigate({ page: "home" });
const stillLoading = <T,>() => new Promise<T>(() => undefined); // the fallback stays up while the page reloads

/** The paper slip every failure shows: what happened, that the save is safe, and the ways on. */
function FailureNotice({ eyebrow, title, text, children }: { eyebrow: string; title: string; text: string; children: ReactNode }) {
  return <section className="mat-loading load-failure paper-stack" role="alert">
    <span className="eyebrow">{eyebrow}</span>
    <h2>{title}</h2>
    <p>{text} {SAVE_IS_SAFE}</p>
    <div className="load-failure-actions">{children}</div>
  </section>;
}

function NewVersionNotice() {
  return <FailureNotice eyebrow="Department memo" title="A newer version of the game was filed" text="This page was opened before the latest update, so part of it can no longer be found. Reloading fetches the new version.">
    <button type="button" className="button primary" onClick={reloadTheGame}>Reload the game</button>
    <SavedActivityLinks />
  </FailureNotice>;
}

/** Trying again in place failed while online (a browser can keep a failed file): only a full reload fetches it afresh. */
function ReloadNotice({ takeFocus }: { takeFocus: () => boolean }) {
  const reload = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (takeFocus()) reload.current?.focus(); }, [takeFocus]);
  return <FailureNotice eyebrow="Filing error" title="This file still couldn't be loaded" text="Trying again here didn't fetch it. Reloading the game fetches every file afresh.">
    <button ref={reload} type="button" className="button primary" onClick={reloadTheGame}>Reload the game</button>
    <SavedActivityLinks />
    <button type="button" className="button" onClick={backToHome}>Back to Home</button>
  </FailureNotice>;
}

type RetryFrom = (notice: HTMLElement | null) => void;

/** The page could not be loaded: it tries again by itself when the connection comes back, or in place on "Try again". */
function LoadFailedNotice({ onRetry, takeFocus }: { onRetry: RetryFrom; takeFocus: () => boolean }) {
  const tryAgain = useRef<HTMLButtonElement>(null);
  const retry = useCallback(() => onRetry(tryAgain.current?.closest(".load-failure") as HTMLElement | null), [onRetry]);
  useEffect(() => { if (takeFocus()) tryAgain.current?.focus(); }, [takeFocus]);
  useEffect(() => {
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [retry]);
  return <FailureNotice eyebrow="Filing error" title="This file couldn't be loaded" text={navigator.onLine ? "The connection dropped while loading." : OFFLINE_COPY}>
    <button ref={tryAgain} type="button" className="button primary" onClick={retry}>Try again</button>
    <SavedActivityLinks />
    <button type="button" className="button" onClick={backToHome}>Back to Home</button>
  </FailureNotice>;
}

type Attempt<T> = { source: RetryableImport<{ default: T }>; version: number; onRetry: RetryFrom; takeFocus: () => boolean };

/**
 * One attempt at the page: the page itself, the new-version path, or a failure. A retry that failed while online gets
 * a full reload (when nothing on screen would be lost) or the button for one; any other failure gets the notice.
 */
async function loadPage<T extends ComponentType<any>>({ source, version, onRetry, takeFocus }: Attempt<T>): Promise<{ default: T }> {
  try {
    return await source.get();
  } catch (error) {
    console.warn("A page file could not be loaded.", error);
    if (await newerBuildIsServed()) return reloadForNewVersion() ? stillLoading() : { default: NewVersionNotice as unknown as T };
    if (navigator.onLine && source.startedByRetry(version)) {
      if (shellQuiet(document)) { reloadTheGame(); return stillLoading(); }
      return { default: (() => <ReloadNotice takeFocus={takeFocus} />) as unknown as T };
    }
    return { default: (() => <LoadFailedNotice onRetry={onRetry} takeFocus={takeFocus} />) as unknown as T };
  }
}

/** After a retry started from inside the notice: the new page's heading takes focus, so it doesn't drop to <body>. */
function FocusAfterRetry({ version, takeStage }: { version: number; takeStage: () => Element | null }) {
  useEffect(() => {
    const stage = takeStage();
    return stage ? focusNewPage(stage as HTMLElement) : undefined;
  }, [version, takeStage]);
  return null;
}

/**
 * React.lazy that survives a deploy and a dropped connection: when the build check confirms a newer version, a failed
 * file load reloads the page once, then explains. Any other failure shows a notice that retries in place (by itself when
 * the device comes back online); if that fails too while online, the game reloads. A page opened again later loads
 * afresh: React.lazy caches what it resolved, so each attempt gets its own lazy page (app/shell/retryable-import.ts).
 */
export function lazyWithRetry<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  const source = retryableImport(load);
  const pages = new Map<number, LazyExoticComponent<T>>();
  // Where focus goes back to after a retry started with focus inside the notice; taken by whatever that retry shows.
  let focusStage: Element | null = null;
  const takeStage = () => { const stage = focusStage; focusStage = null; return stage; };
  const takeFocus = () => takeStage() !== null;
  const onRetry: RetryFrom = (notice) => {
    // Only ever set here: a second retry (the online event right after a tap) finds focus already gone with the notice.
    if (notice?.contains(document.activeElement)) focusStage = notice.closest(".view-stage") ?? notice.parentElement;
    source.retry();
  };
  const pageFor = (version: number) => {
    if (!pages.has(version)) pages.set(version, lazy(() => loadPage({ source, version, onRetry, takeFocus })));
    return pages.get(version)!;
  };
  const RetryingPage = function RetryingPage(props: ComponentProps<T>) {
    // Left after a failure (Back to Home, another tab): the next visit loads afresh. A cleanup, so it runs only for a
    // mount that was shown, never for a render that suspended while loading.
    useEffect(() => () => source.freshAfterFailure(), []);
    const version = useSyncExternalStore(source.subscribe, source.version, source.version);
    const Page = pageFor(version) as unknown as ComponentType<ComponentProps<T>>;
    return <><Page {...props} /><FocusAfterRetry version={version} takeStage={takeStage} /></>;
  };
  // Fetch the page's file ahead of showing it (a screen transition does, so the slide shows the page, not its loading
  // note): the browser keeps the module, so the lazy page then resolves at once. A failure is left to the real load.
  return Object.assign(RetryingPage, { preload: () => load().then(() => undefined, () => undefined) });
}
