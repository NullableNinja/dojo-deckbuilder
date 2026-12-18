// The build files this page has already loaded, named the way the service worker lists them ("assets/main-abc.js"),
// so the worker can keep the ones a first visit fetched before it took control (public/sw.js, KEEP_LOADED). Only the
// site's own scripts and stylesheets count; images, fonts and other sites are left out. Framework-free for Node tests.

const BUILD_FILE = /^assets\/[^/]+\.(?:js|css)$/;

/** `urls`: every resource the page loaded (performance entries); `scope`: the site's base URL, ending in "/". */
export function loadedAssetPaths(urls: readonly string[], scope: string): string[] {
  const paths = new Set<string>();
  for (const url of urls) {
    if (!url.startsWith(scope)) continue;
    const path = url.slice(scope.length).split(/[?#]/)[0];
    if (BUILD_FILE.test(path)) paths.add(path);
  }
  return [...paths];
}
