// Build-time pieces of the installable app (docs/platform-plan.md, section 3), used by vite.config.ts and tested in
// tests/shell/app-shell.test.mjs:
//   - the Content-Security-Policy written into every page: scripts only from the site itself (plus the exact inline
//     theme script, by hash), connections only to the site and, when sign-in is configured, the Supabase project;
//   - the service worker's build id and the list of the build's own files it keeps for offline play.
import { createHash } from "node:crypto";

/** The Supabase project host to allow, or null without (valid) cloud settings. Only https origins are accepted. */
export function supabaseHost(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) return null;
  try {
    const url = new URL(rawUrl.trim());
    return url.protocol === "https:" && !url.username && !url.password ? url.host : null;
  } catch {
    return null;
  }
}

/** sha256 hashes of the page's inline scripts that run (not JSON-LD data blocks), in CSP form. */
export function inlineScriptHashes(html) {
  const hashes = [];
  for (const match of html.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/g)) {
    const attributes = match[1] ?? "";
    if (/\ssrc=/.test(attributes) || /type="application\/ld\+json"/.test(attributes) || !match[2].trim()) continue;
    hashes.push(`'sha256-${createHash("sha256").update(match[2]).digest("base64")}'`);
  }
  return hashes;
}

/** Hosts a player's own picture may come from, for images only: the sign-in photo (Google, Discord; the same list as
 *  app/platform/account-identity.ts PHOTO_HOSTS) and Gravatar, once the player has chosen it (app/platform/avatar-picture.ts). */
export const PICTURE_HOSTS = ["lh3.googleusercontent.com", "lh4.googleusercontent.com", "lh5.googleusercontent.com", "lh6.googleusercontent.com", "cdn.discordapp.com", "www.gravatar.com"];

/**
 * The policy. A meta tag cannot carry frame-ancestors, report-to or sandbox, and GitHub Pages sets no custom headers
 * (docs/security/review-2026-12.md lists what that leaves out). Inline styles stay allowed because React sets style attributes (custom properties) everywhere. */
export function contentSecurityPolicy({ scriptHashes = [], connectHost = null } = {}) {
  return [
    "default-src 'self'",
    `script-src 'self'${scriptHashes.map((hash) => ` ${hash}`).join("")}`,
    // No inline event handlers (onclick="..."): React never writes them, so an injected one would be the only kind.
    "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${PICTURE_HOSTS.map((host) => ` https://${host}`).join("")}`,
    "font-src 'self' data:",
    "media-src 'self' data: blob:",
    `connect-src 'self'${connectHost ? ` https://${connectHost}` : ""}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "upgrade-insecure-requests",
  ].join("; ");
}

/** Put the policy first in <head>, so it covers everything after it. */
export function withContentSecurityPolicy(html, options) {
  const policy = contentSecurityPolicy({ ...options, scriptHashes: inlineScriptHashes(html) });
  return html.replace(/<head>/, `<head>\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`);
}

/**
 * Every script and style the game page can load: the entry chunk named `entry` and everything it imports, at once or
 * lazily, with their stylesheets. Any other entry of the build is left out. `bundle` is Rollup's.
 */
export function shellAssets(bundle, entry = "main", includeDeferred = true) {
  const chunks = Object.values(bundle).filter((output) => output.type === "chunk");
  const byFile = new Map(chunks.map((chunk) => [chunk.fileName, chunk]));
  const start = chunks.find((chunk) => chunk.isEntry && chunk.name === entry);
  if (!start) return [];
  const files = new Set(), queue = [start];
  while (queue.length) {
    const chunk = queue.pop();
    if (files.has(chunk.fileName)) continue;
    files.add(chunk.fileName);
    for (const css of chunk.viteMetadata?.importedCss ?? []) files.add(css);
    const imports = includeDeferred ? [...chunk.imports, ...chunk.dynamicImports] : chunk.imports;
    for (const next of imports) if (byFile.has(next)) queue.push(byFile.get(next));
  }
  return [...files].filter((name) => /^assets\/[^/]+\.(?:js|css)$/.test(name)).sort();
}

/** Fill the worker template with the first-paint files and the optional offline groups. */
export function fillServiceWorker(template, assets, { essential = assets, packs = {}, fileBytes = {} } = {}) {
  const plan = { assets, essential, packs, fileBytes };
  const build = createHash("sha256").update(template).update(JSON.stringify(plan)).digest("hex").slice(0, 16);
  return Object.entries({ BUILD: build, ASSETS: assets, ESSENTIAL: essential, PACKS: packs, FILE_BYTES: fileBytes }).reduce((source, [name, value]) => {
    const placeholder = `__SW_${name}__`;
    if (!source.includes(placeholder)) throw new Error(`public/sw.js lost ${placeholder}.`);
    return source.replace(placeholder, name === "BUILD" ? value : JSON.stringify(value));
  }, template);
}
