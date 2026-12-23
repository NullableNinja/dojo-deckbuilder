// Crash reports (docs/decisions/crash/crash-reports.md), loaded on the first crash (app/platform/crash-capture.ts): an
// error the page did not handle is sent, once, to the client_errors table through the same Data API the cloud save uses
// (app/platform/cloud-supabase.ts), only while the player is signed in to cloud save, with their session token (the
// database checks it and caps each player). The report itself carries no account id, e-mail or token. At most five
// reports leave a tab's session, each distinct message and stack once. Nothing here may ever throw: a reporter that
// fails names the failure (softFailure) and the game carries on.
import { cloudConfig, type CloudConfig } from "./cloud-config.ts";
import { cloudAccessToken } from "./cloud-runtime.ts";
import { crashReportsLeaveDevice } from "./crash-capture.ts";
import { crashPayloadOf, type CrashContext, type CrashPayload, type CrashSource } from "./crash-payload.ts";
import { saveKey, saveStorage, visitStorage, type StorageBackend } from "./save-store.ts";
import { softFailure } from "./soft-failure.ts";

export const MAX_REPORTS_PER_SESSION = 5;
const INSTALL_ID = saveKey("crash-install-id-v1");
const SENT = saveKey("crash-reports-sent-v1");

type Storage = Pick<StorageBackend, "getItem" | "setItem">;
export type CrashReporterDeps = {
  send: (payload: CrashPayload) => Promise<unknown>;
  /** This tab's storage: the count and the fingerprints already sent survive a reload, so a crash loop stops at five. */
  visit: Storage;
  /** This device's storage: the anonymous install id. */
  local: Storage;
  context: () => Omit<CrashContext, "installId">;
  randomId: () => string;
  /** Whether a report may leave the device now (signed in, a sending build): checked before anything is counted or kept. */
  mayLeaveDevice: () => boolean;
};

/** FNV-1a over the message and stack: the same crash twice in one session is sent once. */
export function fingerprintOf(payload: Pick<CrashPayload, "message" | "stack">) {
  let hash = 0x811c9dc5;
  for (const character of `${payload.message}\n${payload.stack}`) {
    hash ^= character.codePointAt(0)!;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

type SentRecord = { count: number; fingerprints: string[] };
function readSent(visit: Storage, fallback: SentRecord): SentRecord {
  try {
    const value = JSON.parse(visit.getItem(SENT) ?? "null") as SentRecord | null;
    if (value && Number.isInteger(value.count) && Array.isArray(value.fingerprints)) return value;
  } catch (error) { softFailure("crash-report-sent-record", error); }
  return fallback;
}

function installIdOf(deps: CrashReporterDeps) {
  try {
    const kept = deps.local.getItem(INSTALL_ID);
    if (kept) return kept;
    const fresh = deps.randomId();
    deps.local.setItem(INSTALL_ID, fresh);
    return fresh;
  } catch (error) {
    softFailure("crash-report-install-id", error);
    return deps.randomId();
  }
}

/** A reporter: `report(source, error)` sends at most one report per distinct crash, five per session, and never throws. */
export function createCrashReporter(deps: CrashReporterDeps) {
  // Storage can be blocked (private mode): the count is then kept in memory for this page.
  let memory: SentRecord = { count: 0, fingerprints: [] };
  return function report(source: CrashSource, error: unknown): boolean {
    try {
      if (!deps.mayLeaveDevice()) return false;
      const sent = readSent(deps.visit, memory);
      if (sent.count >= MAX_REPORTS_PER_SESSION) return false;
      const payload = crashPayloadOf(source, error, { ...deps.context(), installId: installIdOf(deps) });
      if (!payload) return false;
      const fingerprint = fingerprintOf(payload);
      if (sent.fingerprints.includes(fingerprint)) return false;
      memory = { count: sent.count + 1, fingerprints: [...sent.fingerprints, fingerprint] };
      try { deps.visit.setItem(SENT, JSON.stringify(memory)); } catch (storageError) { softFailure("crash-report-sent-record", storageError); }
      deps.send(payload).catch((sendError: unknown) => softFailure("crash-report-send", sendError));
      return true;
    } catch (reporterError) {
      softFailure("crash-report", reporterError);
      return false;
    }
  };
}

/**
 * One POST to the Data API as the signed-in player (the database accepts reports from signed-in players only and caps
 * each one; the row itself carries no account id). `return=minimal`, so the table needs no read grant.
 */
export function sendToCloud(config: CloudConfig, fetcher: typeof fetch, accessToken: () => Promise<string | null>) {
  return async (payload: CrashPayload) => {
    const token = await accessToken();
    if (!token) throw new Error("crash report not sent: signed out");
    const response = await fetcher(`${config.url}/rest/v1/client_errors`, {
      method: "POST",
      headers: { apikey: config.anonKey, Authorization: `Bearer ${token}`, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify(payload),
      credentials: "omit", cache: "no-store", redirect: "error", keepalive: true,
    });
    if (!response.ok) throw new Error(`crash report refused: ${response.status}`);
  };
}

function randomId() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

const buildStamp = () => ((import.meta as ImportMeta & { env?: { VITE_APP_BUILD?: string } }).env?.VITE_APP_BUILD ?? "unbuilt");
const pageContext = (): Omit<CrashContext, "installId"> => ({
  hash: window.location.hash, build: buildStamp(), userAgent: navigator.userAgent,
  width: window.innerWidth, height: window.innerHeight, theme: document.documentElement.dataset.theme,
});

/**
 * This page's reporter: sends only for a signed-in player on a production website build with cloud settings (never in
 * development, the offline package, a build without Supabase or signed out: then nothing is counted or kept either).
 */
export const reportCrash = createCrashReporter({
  send: cloudConfig ? sendToCloud(cloudConfig, (...args) => window.fetch(...args), cloudAccessToken) : () => Promise.resolve(),
  visit: visitStorage, local: saveStorage, context: pageContext, randomId, mayLeaveDevice: crashReportsLeaveDevice,
});
