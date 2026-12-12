// Whether this build can sign in (docs/supabase-setup.md). The Supabase project URL and its anon (publishable) key are
// public by design: row-level security protects the data, not the key. They come from build-time variables
// (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, and optionally VITE_SUPABASE_REDIRECT_URL) and are absent by default.
// Without them the sign-in never appears, nothing is downloaded for it and no request leaves the device.
// The secret (service_role) key is never read here and must never be put in the site or the repository.

type OAuthProvider = "google" | "discord";
export type CloudConfig = { url: string; anonKey: string; host: string; redirectUrl: string | null; providers: OAuthProvider[] };
const OAUTH_PROVIDERS: readonly OAuthProvider[] = ["google", "discord"];

/**
 * The social sign-ins this build offers, from VITE_AUTH_PROVIDERS (for example "google,discord"). E-mail links are
 * always offered; a social button only appears once the owner has switched that provider on in Supabase and listed it.
 */
function readAuthProviders(env: Env): OAuthProvider[] {
  const raw = typeof env.VITE_AUTH_PROVIDERS === "string" ? env.VITE_AUTH_PROVIDERS : "";
  const wanted = raw.split(",").map((name) => name.trim().toLowerCase());
  return OAUTH_PROVIDERS.filter((provider) => wanted.includes(provider));
}
type Env = Record<string, string | boolean | undefined>;

/** Anon keys are JWTs or `sb_publishable_...` keys: letters, digits, dots, dashes and underscores. */
const KEY_PATTERN = /^[A-Za-z0-9._-]{20,2048}$/;
/** A secret key must never ship: refuse to start rather than send one from a browser. */
const SECRET_PATTERN = /^sb_secret_|service_role/;

/** The cloud settings, or null when they are missing or not safe to use. */
export function readCloudConfig(env: Env): CloudConfig | null {
  // The offline package opens from file://: no sign-in return address, no Content-Security-Policy, and file pages can
  // share storage with every other local file. Sign-in stays on the website (and, later, the Android app).
  if (env.MODE === "offline") return null;
  const rawUrl = typeof env.VITE_SUPABASE_URL === "string" ? env.VITE_SUPABASE_URL.trim() : "";
  const anonKey = typeof env.VITE_SUPABASE_ANON_KEY === "string" ? env.VITE_SUPABASE_ANON_KEY.trim() : "";
  if (!rawUrl || !KEY_PATTERN.test(anonKey) || SECRET_PATTERN.test(anonKey) || !legacyKeyIsAnon(anonKey)) return null;
  let url: URL;
  try { url = new URL(rawUrl); } catch { return null; }
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) return null;
  const redirect = typeof env.VITE_SUPABASE_REDIRECT_URL === "string" ? env.VITE_SUPABASE_REDIRECT_URL.trim() : "";
  return { url: url.origin, anonKey, host: url.host, redirectUrl: redirect || null, providers: readAuthProviders(env) };
}

/**
 * A legacy key is a JWT that names its role. Only the anon role is safe in a browser (the service role bypasses
 * row-level security), so a JWT-shaped key that names another role, or cannot be read, is refused. Keys that are not
 * JWTs (`sb_publishable_...`) pass.
 */
function legacyKeyIsAnon(key: string) {
  const parts = key.split(".");
  if (parts.length !== 3) return true;
  try {
    const json = JSON.parse(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/"))) as { role?: unknown };
    return json.role === "anon";
  } catch {
    return false;
  }
}

/**
 * The address without sign-in tokens, or null when it carries none. This site signs in with codes (PKCE), but if the
 * service ever answers the older way, with tokens after the #, they must not stay in the address bar, the history or a
 * shared link. They are dropped, never used.
 */
export function withoutTokenFragment(href: string): string | null {
  const url = new URL(href);
  if (!/(?:^#|&)(?:access_token|refresh_token|provider_token|provider_refresh_token)=/.test(url.hash)) return null;
  url.hash = "";
  return url.toString();
}

/** True when this page is shown inside another site's frame (account actions are then not offered). */
export const framedPage = () => { try { return window.top !== window.self; } catch { return true; } };

// Vite writes the values in at build time; under Node (the tests) `import.meta.env` is undefined.
const viteEnv = (import.meta.env ?? {}) as Env;
/** This build's cloud settings (null: sign-in is off). */
export const cloudConfig = readCloudConfig(viteEnv);
export const cloudEnabled = cloudConfig !== null;
