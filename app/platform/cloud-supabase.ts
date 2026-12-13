// The Supabase service behind cloud sync and sign-in (docs/supabase-setup.md). Loaded only when the build has cloud
// settings and the player opens the sign-in or already has a session. A small fetch client instead of the SDK: the
// whole contract is five endpoints, it adds no dependency and no bundle weight, and every request is visible here.
//
// Security notes:
//   - Sign-in uses the PKCE flow: a random verifier stays on this device and only its SHA-256 goes to the provider,
//     so a sign-in code is worthless to anyone without this device's verifier. A code is only exchanged when a
//     verifier is waiting and less than 15 minutes old.
//   - The return address is fixed by the build (or this page's own address) and must also be on the project's
//     allow-list, which pins it to the Pages site.
//   - Tokens live in the storage adapter under a private record: never in a save file or the cloud.
//     Signing out revokes the session with the service and removes them.
//   - Only the anon key is used; row-level security limits every request to the signed-in player's own row.
import type { CloudConfig } from "./cloud-config.ts";
import { type CloudBackend, type CloudRow, type CloudSave, type StoreResult } from "./cloud-sync.ts";
import { cloudSaveProblem } from "./cloud-save-rules.ts";
import { saveKey, saveStorage, type StorageBackend } from "./save-store.ts";
import { KNOWN_ENTITLEMENTS, entitlementsFromUser, photoFromUser, safePhotoUrl, type Entitlement } from "./account-identity.ts";

export type Provider = "google" | "discord";
/** `photo`: the sign-in photo (https, a known host); `entitlements`: from app_metadata, which only SQL can write. */
/** `verified`: in memory only, true when `entitlements` were read fresh from the service this visit (never from the kept record). */
type CloudSession = { accessToken: string; refreshToken: string; expiresAt: number; userId: string; email: string | null; provider: string | null; photo?: string | null; entitlements?: Entitlement[]; verified?: boolean };
type Pkce = { verifier: string; createdAt: number; returnHash: string };

type Deps = {
  fetch: typeof fetch;
  storage: Pick<StorageBackend, "getItem" | "setItem" | "removeItem">;
  crypto: Crypto;
  navigate: (url: string) => void;
  now: () => number;
  /** Where a quiet note goes when something falls back (the browser's console; tests listen). */
  warn?: (message: string) => void;
};

const SESSION = saveKey("cloud-session-v1");
const PKCE = saveKey("cloud-pkce-v1");
const PKCE_MAX_AGE_MS = 15 * 60_000;
const REFRESH_MARGIN_MS = 60_000;
const ID_PATTERN = /^[0-9a-f-]{36}$/i;
const SIGN_IN_FAILED = "The sign-in was cancelled or did not go through. Try again.";

const base64Url = (bytes: Uint8Array) => { let text = ""; for (const byte of bytes) text += String.fromCharCode(byte); return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };

type CloudErrorKind = "offline" | "signed-out" | "refused" | "rate-limited" | "too-large" | "conflict";
class CloudError extends Error {
  readonly kind: CloudErrorKind;
  constructor(message: string, kind: CloudErrorKind = "refused") { super(message); this.kind = kind; }
}

function readJson<T>(storage: Deps["storage"], key: string, valid: (value: unknown) => value is T): T | null {
  try { const value: unknown = JSON.parse(storage.getItem(key) ?? "null"); return valid(value) ? value : null; } catch { /* storage blocked or the record unreadable: use the fallback */ return null; }
}
const isSession = (value: unknown): value is CloudSession => {
  const session = value as CloudSession;
  if (!(Boolean(session) && typeof session.accessToken === "string" && typeof session.refreshToken === "string" && typeof session.expiresAt === "number" && typeof session.userId === "string" && ID_PATTERN.test(session.userId))) return false;
  // The photo and the entitlements are checked again on every read: a kept record edited by hand is not trusted.
  if (session.photo != null && safePhotoUrl(session.photo) === null) return false;
  if (session.entitlements !== undefined && !(Array.isArray(session.entitlements) && session.entitlements.every((name) => (KNOWN_ENTITLEMENTS as readonly string[]).includes(name)))) return false;
  return true;
};
const isPkce = (value: unknown): value is Pkce => {
  const pkce = value as Pkce;
  return Boolean(pkce) && typeof pkce.verifier === "string" && typeof pkce.createdAt === "number" && typeof pkce.returnHash === "string";
};

/** The parts of a token answer this site keeps: the tokens, the id, and the e-mail for "Signed in as" on this device. */
function sessionFrom(answer: unknown, now: number): CloudSession {
  const body = answer as { access_token?: unknown; refresh_token?: unknown; expires_in?: unknown; user?: { id?: unknown; email?: unknown; app_metadata?: { provider?: unknown } & Record<string, unknown>; user_metadata?: Record<string, unknown> } };
  const userId = body?.user?.id;
  if (typeof body?.access_token !== "string" || typeof body.refresh_token !== "string" || typeof userId !== "string" || !ID_PATTERN.test(userId)) throw new CloudError("The sign-in service sent an answer this site does not understand.");
  const expiresIn = typeof body.expires_in === "number" && body.expires_in > 0 ? body.expires_in : 3600;
  return {
    accessToken: body.access_token, refreshToken: body.refresh_token, expiresAt: now + expiresIn * 1000, userId,
    email: typeof body.user?.email === "string" ? body.user.email : null,
    provider: typeof body.user?.app_metadata?.provider === "string" ? body.user.app_metadata.provider : null,
    photo: photoFromUser(body.user), entitlements: entitlementsFromUser(body.user),
  };
}

/**
 * What the database's save checks say, in the sync's words (docs/supabase-setup.md, `check_player_save`). Every
 * refusal the database names has its own reason; a shape refusal says which rule the save broke, found by checking it
 * again here (app/platform/cloud-save-rules.ts). Only an answer nobody expected reads as a plain "refused".
 */
export function failureOf(status: number, text: string, save?: CloudSave): StoreResult {
  if (status === 401 || status === 403 || /paper_fu_save_not_yours/.test(text)) return { ok: false, reason: "signed-out" };
  // A foreign-key refusal (23503) on the insert: the account behind the token was deleted (on another device).
  if (/"23503"|foreign key/.test(text)) return { ok: false, reason: "signed-out" };
  if (status === 409 || /duplicate key|paper_fu_save_conflict/.test(text)) return { ok: false, reason: "conflict" };
  if (status === 429 || /paper_fu_save_rate_limited/.test(text)) return { ok: false, reason: "rate-limited" };
  if (/paper_fu_save_too_large/.test(text) || status === 413) {
    const problem = save && cloudSaveProblem(save)?.words;
    return problem ? { ok: false, reason: "too-large", problem } : { ok: false, reason: "too-large" };
  }
  if (/paper_fu_save_invalid|player_saves_save_shape/.test(text)) {
    return { ok: false, reason: "refused", problem: (save && cloudSaveProblem(save)?.words) || "The save service said the save is not in the shape it keeps." };
  }
  if (status >= 500) return { ok: false, reason: "offline" };
  return { ok: false, reason: "refused", problem: `The save service turned the save down (answer ${status}).` };
}

export function createSupabaseCloud(config: CloudConfig, deps: Deps = browserDeps()) {
  const { storage } = deps;
  const redirectUrl = () => config.redirectUrl ?? `${window.location.origin}${window.location.pathname}`;

  async function call(path: string, init: { method?: string; body?: unknown; token?: string; prefer?: string } = {}) {
    const headers: Record<string, string> = { apikey: config.anonKey, Authorization: `Bearer ${init.token ?? config.anonKey}` };
    if (init.body !== undefined) headers["Content-Type"] = "application/json";
    if (init.prefer) headers.Prefer = init.prefer;
    try {
      return await deps.fetch(`${config.url}${path}`, { method: init.method ?? "GET", headers, body: init.body === undefined ? undefined : JSON.stringify(init.body), credentials: "omit", cache: "no-store", redirect: "error" });
    } catch {
      throw new CloudError("No connection to the save service. Your progress is safe on this device.", "offline");
    }
  }

  const readSession = () => readJson(storage, SESSION, isSession);
  const writeSession = (session: CloudSession) => storage.setItem(SESSION, JSON.stringify(session));
  const forget = () => { storage.removeItem(SESSION); storage.removeItem(PKCE); };

  async function pkceChallenge(returnHash: string) {
    const verifier = base64Url(deps.crypto.getRandomValues(new Uint8Array(48)));
    const digest = new Uint8Array(await deps.crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
    storage.setItem(PKCE, JSON.stringify({ verifier, createdAt: deps.now(), returnHash } satisfies Pkce));
    return base64Url(digest);
  }

  /** A signed-in session with a fresh access token, or null (signed out, or the session was revoked). */
  async function session(): Promise<CloudSession | null> {
    const current = readSession();
    if (!current) return null;
    if (current.expiresAt - REFRESH_MARGIN_MS > deps.now()) return current;
    const response = await call("/auth/v1/token?grant_type=refresh_token", { method: "POST", body: { refresh_token: current.refreshToken } });
    if (response.status === 400 || response.status === 401 || response.status === 403) { forget(); return null; }
    if (!response.ok) throw new CloudError("The save service is not answering right now.", "offline");
    const next = sessionFrom(await response.json(), deps.now());
    writeSession(next);
    return next;
  }

  async function signedIn() {
    const current = await session();
    if (!current) throw new CloudError("You are signed out.", "signed-out");
    return current;
  }

  const backend: CloudBackend = {
    async load() {
      const { accessToken, userId } = await signedIn();
      const response = await call(`/rest/v1/player_saves?select=save,revision,updated_at&user_id=eq.${userId}`, { token: accessToken });
      if (response.status === 401 || response.status === 403) throw new CloudError("You are signed out.", "signed-out");
      if (!response.ok) throw new CloudError("The save service is not answering right now.", "offline");
      const rows = await response.json() as { save?: unknown; revision?: unknown; updated_at?: unknown }[];
      const row = Array.isArray(rows) ? rows[0] : null;
      // A row this build cannot read keeps its revision, so the sync overwrites it there instead of inserting a second.
      if (!row || typeof row.revision !== "number") return null;
      return { save: row.save, revision: row.revision, updatedAt: String(row.updated_at ?? "") };
    },
    async store(save: CloudSave, expectedRevision: number): Promise<StoreResult> {
      // Never send a save the database would refuse (the sync checks too; this is the last door out).
      const problem = cloudSaveProblem(save);
      if (problem) return { ok: false, reason: problem.rule === "size" ? "too-large" : "refused", problem: problem.words };
      const { accessToken, userId } = await signedIn();
      const response = expectedRevision === 0
        ? await call("/rest/v1/player_saves?select=save,revision,updated_at", { method: "POST", token: accessToken, prefer: "return=representation", body: { user_id: userId, save, revision: 1 } })
        : await call(`/rest/v1/player_saves?select=save,revision,updated_at&user_id=eq.${userId}&revision=eq.${expectedRevision}`, { method: "PATCH", token: accessToken, prefer: "return=representation", body: { save, revision: expectedRevision + 1 } });
      if (!response.ok) return failureOf(response.status, await response.text(), save);
      const rows = await response.json() as { save: CloudSave; revision: number; updated_at: string }[];
      // An update that matched no row means another device wrote first.
      if (!Array.isArray(rows) || !rows.length) return { ok: false, reason: "conflict" };
      const row: CloudRow = { save: rows[0].save, revision: rows[0].revision, updatedAt: rows[0].updated_at };
      return { ok: true, row };
    },
  };

  /**
   * The session with the account's photo and entitlements read fresh from the service (GET /auth/v1/user), once a
   * visit: an entitlement set in SQL (docs/supabase-setup.md, Founder) shows on the next load, without waiting for
   * the token to refresh. On any failure the kept session is used as it is, with a quiet note in the console saying
   * why (a 401 or 403 there is a sign-in to renew, never a reason to alarm the player).
   */
  async function identity(): Promise<CloudSession | null> {
    const current = await session();
    if (!current) return null;
    // The kept record is the player's to edit, so its entitlements are never trusted: only a fresh answer grants one.
    const kept = (why: string) => {
      (deps.warn ?? console.warn)(`Paper-Fu: kept the saved sign-in details; the account could not be read fresh (${why}). Entitlements and the sign-in photo update on a later load.`);
      return { ...current, entitlements: [], verified: false };
    };
    let response: Response;
    try { response = await call("/auth/v1/user", { token: current.accessToken }); } catch { return kept("no connection"); }
    if (!response.ok) return kept(`answer ${response.status}`);
    const user = await response.json().catch(() => null) as { id?: unknown; app_metadata?: Record<string, unknown>; user_metadata?: Record<string, unknown> } | null;
    if (!user) return kept("an answer this site does not understand");
    if (user.id !== current.userId) return kept("the answer was for another account");
    const next: CloudSession = { ...current, photo: photoFromUser(user), entitlements: entitlementsFromUser(user) };
    writeSession(next);
    return { ...next, verified: true };
  }

  return {
    backend,
    session,
    identity,
    /** Leave for Google's or Discord's sign-in page; it returns here with a code. */
    async signInWith(provider: Provider, returnHash = window.location.hash) {
      const challenge = await pkceChallenge(returnHash);
      const query = new URLSearchParams({ provider, redirect_to: redirectUrl(), code_challenge: challenge, code_challenge_method: "s256" });
      deps.navigate(`${config.url}/auth/v1/authorize?${query}`);
    },
    /** E-mail a sign-in link. It must be opened in this browser (the verifier waits here). */
    async emailLink(email: string, returnHash = window.location.hash) {
      const address = email.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) || address.length > 254) throw new CloudError("That does not look like an e-mail address.");
      const challenge = await pkceChallenge(returnHash);
      const response = await call(`/auth/v1/otp?${new URLSearchParams({ redirect_to: redirectUrl() })}`, { method: "POST", body: { email: address, create_user: true, code_challenge: challenge, code_challenge_method: "s256" } });
      if (response.status === 429) throw new CloudError("Too many sign-in e-mails were asked for. Wait a minute and try again.", "rate-limited");
      if (!response.ok) throw new CloudError("The sign-in e-mail could not be sent. Try again in a moment.");
    },
    /**
     * Finish a sign-in this device started, from the address the provider returned to. Returns the address to show
     * afterwards (the code removed, the page the player started from restored), or null when there was nothing to do.
     */
    async completeSignIn(href: string): Promise<{ next: string; session: CloudSession | null; error: string | null } | null> {
      const url = new URL(href);
      const code = url.searchParams.get("code");
      const failure = url.searchParams.get("error_description") ?? url.searchParams.get("error");
      if (!code && !failure) return null;
      const pkce = readJson(storage, PKCE, isPkce);
      for (const name of ["code", "error", "error_code", "error_description", "state"]) url.searchParams.delete(name);
      url.hash = pkce?.returnHash ?? url.hash;
      const next = url.toString();
      storage.removeItem(PKCE);
      // The provider's own words are never shown: anyone can put text in this address and send the link around.
      if (failure) return { next, session: null, error: SIGN_IN_FAILED };
      if (!pkce || deps.now() - pkce.createdAt > PKCE_MAX_AGE_MS) return { next, session: null, error: "That sign-in link was started on another device or has expired. Ask for a new one here." };
      const response = await call("/auth/v1/token?grant_type=pkce", { method: "POST", body: { auth_code: code, code_verifier: pkce.verifier } });
      if (!response.ok) return { next, session: null, error: "The sign-in could not be completed. Try again." };
      const signed = sessionFrom(await response.json(), deps.now());
      writeSession(signed);
      return { next, session: signed, error: null };
    },
    /** Sign out here: the service revokes this session, and the tokens are removed from the device. */
    async signOut() {
      const current = readSession();
      forget();
      if (current) await call("/auth/v1/logout?scope=local", { method: "POST", token: current.accessToken }).catch(() => undefined);
    },
    /** Everything the cloud holds for this player, as stored ("Download my data"). */
    async downloadMyData() {
      const { accessToken, userId } = await signedIn();
      const response = await call(`/rest/v1/player_saves?select=user_id,save,revision,created_at,updated_at&user_id=eq.${userId}`, { token: accessToken });
      if (!response.ok) throw new CloudError("Your cloud data could not be fetched. Try again.", "offline");
      return { account: { id: userId }, saves: await response.json() as unknown[] };
    },
    /** Delete the cloud save and the sign-in account (a database function that only ever acts on the caller). */
    async deleteAccount() {
      const { accessToken } = await signedIn();
      const response = await call("/rest/v1/rpc/delete_my_account", { method: "POST", token: accessToken, body: {} });
      if (!response.ok) throw new CloudError("The account could not be deleted. Nothing was changed; try again.");
      forget();
    },
  };
}

export type SupabaseCloud = ReturnType<typeof createSupabaseCloud>;

function browserDeps(): Deps {
  return { fetch: (...args) => window.fetch(...args), storage: saveStorage, crypto: window.crypto, navigate: (url) => window.location.assign(url), now: () => Date.now() };
}
