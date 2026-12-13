// A page opened before a new deploy asks for game files (hashed names) that the new deploy removed.
// Recovery: reload once to fetch the new page; if that does not help within the window, stop and tell the player.
import { visitStorage } from "../platform/save-store.ts";
import { saveKey } from "../platform/save-manifest.ts";
const STALE_BUILD_RETRY_KEY = saveKey("ddb-stale-build-retry-at");
export const STALE_BUILD_WINDOW_MS = 30_000;

type KeyValueStore = Pick<Storage, "getItem" | "setItem">;

/** True when an automatic reload is allowed right now (and records it). Blocked storage never auto-reloads, so a page can never loop. */
export function claimStaleBuildReload(store: KeyValueStore | null, now: number): boolean {
  if (!store) return false;
  try {
    const last = Number(store.getItem(STALE_BUILD_RETRY_KEY) ?? 0);
    if (Number.isFinite(last) && now - last < STALE_BUILD_WINDOW_MS) return false;
    store.setItem(STALE_BUILD_RETRY_KEY, String(now));
    return true;
  } catch {
    return false;
  }
}

export function sessionStoreOrNull(): KeyValueStore | null {
  return visitStorage.available ? visitStorage : null;
}

/** Marks the build check's page request; public/sw.js hands any request carrying it straight to the network. */
export const BUILD_CHECK_PARAM = "build-check";

/** The build check's address: this page, made unique so neither the HTTP cache nor the service worker answers it. */
export function buildCheckUrl(pathname: string, now: number): string {
  return `${pathname}?${BUILD_CHECK_PARAM}=${now}`;
}

/** The module script addresses a page names, in order. Hashed names change with every deploy. */
export function moduleScriptSources(html: string): string[] {
  return Array.from(html.matchAll(/<script\b[^>]*\btype=["']module["'][^>]*>/gi))
    .map((tag) => /\bsrc=["']([^"']+)["']/i.exec(tag[0])?.[1])
    .filter((src): src is string => Boolean(src));
}

/** True only when the served page names different game files from the open one: a confirmed newer version. */
export function servedBuildDiffers(openSources: readonly string[], servedHtml: string): boolean {
  const served = moduleScriptSources(servedHtml);
  return served.length > 0 && served.join("\n") !== openSources.join("\n");
}
