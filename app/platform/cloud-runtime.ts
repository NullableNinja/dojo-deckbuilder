// Cloud sync on this device: when to sync, and what the account panel shows. Inert without cloud settings: nothing
// here downloads the service module or sends a request unless the build is configured AND the player has signed in
// (or is returning from the sign-in page). Nothing is ever uploaded for a player who has not signed in.
import { useSyncExternalStore } from "react";
import { CAREER_KEY, careerStore } from "../career/career.ts";
import { cloudConfig, withoutTokenFragment } from "./cloud-config.ts";
import { SYNC_MESSAGES, syncMessage, syncOnce, travelsToCloud, type StoreFailure, type SyncDevice, type SyncResult } from "./cloud-sync.ts";
import type { Provider, SupabaseCloud } from "./cloud-supabase.ts";
import type { CommunityCloud } from "./cloud-community.ts";
import { ACCOUNT_ONLY_RECORDS, recordName } from "./save-manifest.ts";
import { applyRecords, listRecords, noticeOutsideWrites, onSaveChange, readStamps, saveKey, saveStorage, visitStorage, watchAccountSwitches } from "./save-store.ts";
import { noticeArrival } from "./sync-notice.ts";
import type { ToastInput } from "../ui/paper-toast-context.ts";
import type { createSyncSchedule } from "./sync-schedule.ts";
import { softFailure } from "./soft-failure.ts";
import { entitlements, KNOWN_ENTITLEMENTS, safePhotoUrl, type Entitlement } from "./account-identity.ts";

export type CloudState = "off" | "signed-out" | "working" | "synced" | "offline" | "attention";
/** `photo`: the sign-in photo, for "Use my sign-in photo" (app/platform/account-identity.ts). `offerWaiting`: the account waits on
    "Bring this device's progress into this account?" and nothing syncs until the player answers (app/platform/account-slots.ts). */
export type CloudStatus = { state: CloudState; email: string | null; provider: string | null; photo: string | null; lastSynced: string | null; message: string | null; offerWaiting?: boolean };

const CAREER = recordName(CAREER_KEY)!;
const SYNC_RECORD = saveKey("cloud-sync-v1");
const SIGN_IN_UNFINISHED = "The sign-in could not be finished. Check your connection and try again.";
const OFFER_WAITING = "Choose whether this device's progress joins your account. Nothing syncs until you do.";
const SLOTS_FULL = "This browser's storage is too full to keep this account's save apart from the one in use, so nothing was synced. Free some space (a save file keeps a copy) and try again.";
const AFTER_CHANGE_MS = 20_000;
const ON_RETURN_MS = 60_000;
/** However many saves keep arriving, a waiting sync runs no later than this after the first of them. */
const MAX_WAIT_MS = 90_000;

// ---------- Status, as a tiny external store for the account panel ----------

const lastSyncedOnDevice = () => { try { return (JSON.parse(saveStorage.getItem(SYNC_RECORD) ?? "null") as { at?: string } | null)?.at ?? null; } catch { /* storage blocked or the record unreadable: use the fallback */ return null; } };
/**
 * The kept session's photo, read once at start so it shows at once. Entitlements are never read from the kept record
 * (the player can edit it): the Founder frame waits for the service's own answer this visit (syncNow, below).
 */
function storedIdentity(): { photo: string | null; entitlements: Entitlement[] } {
  if (!cloudConfig) return { photo: null, entitlements: [] };
  try {
    const kept = JSON.parse(saveStorage.getItem(saveKey("cloud-session-v1")) ?? "null") as { photo?: unknown } | null;
    return { photo: safePhotoUrl(kept?.photo), entitlements: [] };
  } catch { return { photo: null, entitlements: [] }; }
}
const kept = storedIdentity();
entitlements.set(kept.entitlements);
let status: CloudStatus = { state: cloudConfig ? "signed-out" : "off", email: null, provider: null, photo: kept.photo, lastSynced: lastSyncedOnDevice(), message: null };
const listeners = new Set<() => void>();
function setStatus(next: Partial<CloudStatus>) { status = { ...status, ...next }; for (const listener of listeners) listener(); }
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const useCloudStatus = () => useSyncExternalStore(subscribe, () => status, () => status);

// ---------- The service, loaded on demand ----------

/** Who the records in use belong to (app/platform/account-slots.ts): loaded with the sign-in paths, never with the shell. */
const accountSlots = () => import("./account-slots.ts");
/** A slot switch replaced the records in use: every page must read them again (the next reload point reloads). */
let reloadOwed = false;
/** A sign-in is being finished: a device with no slot record holds a guest's progress, to offer once. */
let signingIn = false;

let service: Promise<SupabaseCloud> | null = null;
function cloud(): Promise<SupabaseCloud> {
  if (!cloudConfig) return Promise.reject(new Error("Sign-in is not set up on this build."));
  service ??= import("./cloud-supabase.ts").then((module) => module.createSupabaseCloud(cloudConfig!));
  return service;
}

const device: SyncDevice = {
  read() {
    noticeOutsideWrites(); // Story Mode and the Forge write around the adapter: give their changes a time first
    return { records: listRecords(saveStorage), stamps: readStamps() };
  },
  apply(records, stamps) {
    // The career is merged (app/platform/cloud-sync.ts), never replaced; any other record takes the newest copy by its stamp.
    applyRecords(records, stamps);
    if (CAREER in records) careerStore.reload();
  },
  ledgerSource: () => careerStore.ledgerSource(),
};

let toast: (input: ToastInput) => void = () => undefined;
let running: Promise<SyncResult | null> | null = null;
let lastRun = 0;

/** Counts sign-outs: a sync that started before one must not put the account back when it finishes. */
let sessionEpoch = 0;

/** Sync now (or join the sync already running). */
let identityRead = false;
export function syncNow(): Promise<SyncResult | null> {
  running ??= (async () => {
    const epoch = sessionEpoch;
    setStatus({ state: "working", message: null });
    try {
      const api = await cloud();
      // The first sync of a visit reads the account fresh (photo, entitlements); later ones use the kept session.
      const freshRead = !identityRead;
      const session = freshRead ? await api.identity() : await api.session();
      identityRead = true;
      if (epoch !== sessionEpoch) return null;
      if (!session) { await letGo("signed-out", null); return null; }
      // Only this account's own records may meet its cloud save: switch to its slot first, or wait on the guest offer.
      let entry: Awaited<ReturnType<typeof enterSlot>>;
      try { entry = await enterSlot(session.userId); } catch { setStatus({ state: "attention", email: session.email, provider: session.provider, message: SLOTS_FULL }); return null; }
      if (epoch !== sessionEpoch) return null;
      if (entry === "offer") { setStatus({ state: "attention", email: session.email, provider: session.provider, message: OFFER_WAITING, offerWaiting: true }); if (signingIn) arrive("offer"); return null; }
      // Checked again here, whatever the session says: only known entitlements, only a photo on the named hosts.
      // Only from the service's fresh answer (identity()), never the kept record a later sync reads.
      if (freshRead) entitlements.set(session.verified ? KNOWN_ENTITLEMENTS.filter((name) => (session.entitlements ?? []).includes(name)) : []);
      setStatus({ email: session.email, provider: session.provider, photo: safePhotoUrl(session.photo) });
      const result = await syncOnce(api.backend, device);
      if (epoch !== sessionEpoch) return null;
      lastRun = Date.now();
      if (result.status === "signed-out") { await api.signOut(); await letGo("signed-out", session.userId); return result; }
      if (result.status === "synced" || result.status === "up-to-date") {
        const at = new Date().toISOString();
        // `account`: whose records these are, should the owner record of app/platform/account-slots.ts ever be missing.
        try { saveStorage.setItem(SYNC_RECORD, JSON.stringify({ at, revision: result.revision, account: session.userId })); } catch { /* storage full */ }
        setStatus({ state: "synced", lastSynced: at, message: null });
      } else {
        setStatus({ state: result.status === "offline" ? "offline" : "attention", message: syncMessage(result) });
        if (result.status === "conflict" || result.status === "rate-limited") schedule(AFTER_CHANGE_MS);
      }
      return result;
    } catch (error) {
      if (epoch === sessionEpoch) setStatus({ state: "offline", message: error instanceof Error ? error.message : SYNC_MESSAGES.offline });
      return null;
    } finally {
      running = null;
    }
  })();
  return running;
}

/** The sync scheduler (app/platform/sync-schedule.ts), loaded with the first change: nothing waits before one. */
let syncSchedule: ReturnType<typeof createSyncSchedule> | null = null;
const schedule = (delay: number) => {
  if (syncSchedule) { syncSchedule.schedule(delay); return; }
  void import("./sync-schedule.ts").then(({ createSyncSchedule: create }) => {
    syncSchedule ??= create(() => void syncNow().then(announce), { wait: AFTER_CHANGE_MS, maxWait: MAX_WAIT_MS },
      { now: () => Date.now(), setTimer: (run, ms) => window.setTimeout(run, ms), clearTimer: (handle) => window.clearTimeout(handle as number) });
    syncSchedule.schedule(delay);
  }).catch((error) => softFailure("sync-schedule-load", error));
};
/** Sync now if a change is waiting (the page is hidden or closing, or a long auto-continue chain stopped). */
export function flushCloudSync() { if (hasSession()) syncSchedule?.flush(); }

/** Make `account`'s records the ones in use (app/platform/account-slots.ts). A switch leaves the page holding another player's
    records in memory: the career store reads again at once, and the page reloads at the next reload point. */
async function enterSlot(account: string) {
  const entry = (await accountSlots()).enterAccount(account, { signingIn });
  if (entry === "switched") { careerStore.reload(); reloadOwed = true; }
  return entry;
}

/**
 * Progress that arrived from another device: the career and records shown live update in place; anything a page read
 * once waits for a refresh, offered once a visit and never over a bout, Autopilot or a pack (app/platform/sync-notice.ts).
 * The toast lane is a polite live region and this note a "stamp" (role="status"): it never interrupts a screen reader.
 */
function announce(result: SyncResult | null) {
  if (reloadOwed) { window.location.reload(); return; }
  if (!result?.applied.length) return;
  noticeArrival(result.applied, () => toast({ kind: "stamp", group: "cloud-arrival", eyebrow: "Your saves", title: "Progress arrived from your other device", message: "Refresh to see it everywhere.", action: { label: "Refresh", onAct: () => window.location.reload() }, duration: 8000 }));
}

const hasSession = () => saveStorage.getItem(saveKey("cloud-session-v1")) !== null;
const returningFromSignIn = () => { const query = new URLSearchParams(window.location.search); return query.has("code") || query.has("error") || query.has("error_description"); };

let started = false;
/** Called once when the site starts. Does nothing without cloud settings, or for a player who never signed in. */
export function startCloud(onToast: (input: ToastInput) => void) {
  if (started || !cloudConfig || typeof window === "undefined") return;
  started = true;
  toast = onToast;
  // Another tab signing in or out swaps the records in use: this tab drops what it holds in memory and reads them again.
  watchAccountSwitches(() => window.location.reload());
  // A sign-out the service made reloaded the page: say why, once.
  const note = takeSignedOutNote();
  if (note) {
    setStatus({ state: "signed-out", message: note });
    toast({ kind: "warning", eyebrow: "Your saves", title: "You were signed out", message: `${note} Your progress on this device is safe.`, duration: 8000 });
  }
  const cleaned = withoutTokenFragment(window.location.href);
  if (cleaned) window.history.replaceState(null, "", cleaned);
  onSaveChange(({ name }) => { if (hasSession() && travelsToCloud(name)) schedule(AFTER_CHANGE_MS); });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && hasSession() && Date.now() - lastRun > ON_RETURN_MS) void syncNow().then(announce);
    if (document.visibilityState === "hidden") flushCloudSync();
  });
  window.addEventListener("pagehide", flushCloudSync);
  if (returningFromSignIn()) void finishSignIn();
  else if (hasSession()) void syncNow().then(announce);
}
/** A visit with no sign-in to finish: sync a kept session, or show the signed-out card. */
function startVisit() { if (hasSession()) void syncNow().then(announce); else setStatus({ state: "signed-out" }); }

// ---------- Arrivals: how a sign-in link ended, for the ID card's Badge Office (docs/design/nav-shell/plan.md, M6) ----------

/** "merged": the first sync merged this device with the account (the page reloads first); "welcome": a new file;
    "failed": the link did not work; "offer": the guest's progress waits on the player's answer; "shredded": the account
    was deleted (the page reloads first). The ID card opens on the matching step, once. */
type CloudArrival = "merged" | "welcome" | "failed" | "offer" | "shredded";
/** Arrivals that land after a reload, carried in this tab's visit storage. */
const CARRIED_ARRIVALS: readonly CloudArrival[] = ["merged", "welcome", "shredded"];
const ARRIVAL_KEY = saveKey("cloud-arrival");
const arrivalListeners = new Set<(arrival: CloudArrival) => void>();
let pendingArrival: CloudArrival | null = null;
function arrive(arrival: CloudArrival) {
  if (!arrivalListeners.size) { pendingArrival = arrival; return; }
  for (const listener of arrivalListeners) listener(arrival);
}
/** Listen for arrivals; one that happened before anyone listened (or before the reload) is delivered at once. */
export function onCloudArrival(listener: (arrival: CloudArrival) => void) {
  arrivalListeners.add(listener);
  let carried: CloudArrival | null = pendingArrival;
  pendingArrival = null;
  try {
    const saved = visitStorage.getItem(ARRIVAL_KEY) as CloudArrival | null;
    if (saved && CARRIED_ARRIVALS.includes(saved)) { carried = saved; visitStorage.removeItem(ARRIVAL_KEY); }
  } catch { /* storage blocked */ }
  if (carried) listener(carried);
  return () => { arrivalListeners.delete(listener); };
}

/** The ID card's step after a sign-in's first sync: only a save that really reached the cloud is "on file". */
export function arrivalAfterSignIn(result: SyncResult | null): CloudArrival | null {
  if (result?.status !== "synced" && result?.status !== "up-to-date") return null;
  return result.applied.length ? "merged" : "welcome";
}

async function finishSignIn() {
  setStatus({ state: "working" });
  try {
    const api = await cloud();
    const outcome = await api.completeSignIn(window.location.href).catch((error: unknown) => ({ next: window.location.href, session: null, error: error instanceof Error ? error.message : "The sign-in could not be completed." }));
    if (!outcome) { startVisit(); return; }
    window.history.replaceState(null, "", outcome.next);
    if (!outcome.session) {
      setStatus({ state: "signed-out", message: outcome.error });
      arrive("failed");
      return;
    }
    signingIn = true;
    const result = await syncNow().finally(() => { signingIn = false; });
    const arrival = arrivalAfterSignIn(result);
    // The first sync brings the account's save here (into its own slot, or merged with the guest's progress the player
    // chose to bring); reload so every page reads the records, and open the ID card on "Welcome back" after the reload
    // (a one-shot flag for this tab). A failed sync shows its own message on the card instead.
    if (result?.applied.length || reloadOwed) {
      reloadAfter(arrival === "merged" ? "merged" : null);
      return;
    }
    if (arrival) arrive(arrival);
  } catch {
    setStatus({ state: "signed-out", message: SIGN_IN_UNFINISHED });
    arrive("failed");
  }
}

/** Reload the page, opening the ID card on `arrival` afterwards (a one-shot flag for this tab). */
function reloadAfter(arrival: CloudArrival | null) {
  if (arrival) try { visitStorage.setItem(ARRIVAL_KEY, arrival); } catch { /* storage blocked: the reload simply shows the page */ }
  window.location.reload();
}

// ---------- Account actions (the panel in Your saves) ----------

export async function signInWith(provider: Provider) { await (await cloud()).signInWith(provider); }
export async function emailSignInLink(email: string) { await (await cloud()).emailLink(email); }
/**
 * The device lets go of the account (Sign out, Delete my account, or the service saying the session is gone): a sync
 * still running puts nothing back, and the account's own records (the picture) leave with it.
 */
export function forgetAccountHere(message: string | null = null, account: string | null = lastAccountHere()) {
  sessionEpoch += 1;
  syncSchedule?.cancel();
  try {
    saveStorage.removeItem(SYNC_RECORD);
    // Only the note of whose records these were stays (app/platform/account-slots.ts): never offered to the next account as a guest's.
    if (account) saveStorage.setItem(SYNC_RECORD, JSON.stringify({ account }));
  } catch { /* storage blocked */ }
  applyRecords(Object.fromEntries(ACCOUNT_ONLY_RECORDS.map((name) => [name, null])));
  entitlements.set([]);
  setStatus({ state: "signed-out", email: null, provider: null, photo: null, lastSynced: null, message, offerWaiting: false });
}
/** The account last signed in here: the one noted by the last sync, else the kept session's. */
function lastAccountHere(): string | null {
  for (const [key, field] of [[SYNC_RECORD, "account"], [saveKey("cloud-session-v1"), "userId"]] as const) {
    try {
      const value = (JSON.parse(saveStorage.getItem(key) ?? "null") as Record<string, unknown> | null)?.[field];
      if (typeof value === "string" && value) return value;
    } catch { /* unreadable: try the next */ }
  }
  return null;
}

const SIGNED_OUT_NOTE = saveKey("cloud-signed-out");
/** Carry why the device signed out across the reload that follows (this tab only). Only a reason, never words. */
export function rememberSignedOutNote(reason: StoreFailure) { try { visitStorage.setItem(SIGNED_OUT_NOTE, reason); } catch { /* storage blocked: the page reloads without it */ } }
/** The carried note in the site's own words, once; null when there is none. */
export function takeSignedOutNote(): string | null {
  try {
    const reason = visitStorage.getItem(SIGNED_OUT_NOTE);
    if (reason === null) return null;
    visitStorage.removeItem(SIGNED_OUT_NOTE);
    return reason === "signed-out" ? SYNC_MESSAGES["signed-out"] : null;
  } catch {
    return null;
  }
}

/**
 * Forget the account here, then put its records away in its slot and bring the guest's back (app/platform/account-slots.ts):
 * the page reloads in guest state. `account`: the session's account, for a device that never recorded an owner. When
 * the slot cannot be written (storage full) the records stay in use, still marked as the account's, so they never
 * merge into another account; the next sign-in tries the switch again.
 */
async function letGo(reason: "signed-out" | null, account: string | null) {
  const owner = account ?? lastAccountHere();
  forgetAccountHere(reason ? SYNC_MESSAGES[reason] : null, owner);
  try {
    if ((await accountSlots()).leaveAccount(owner)) {
      careerStore.reload();
      if (reason) rememberSignedOutNote(reason);
      window.location.reload();
    }
  } catch { /* storage full: see above */ }
}
export async function signOut() {
  const account = (await accountSlots()).keptAccountId();
  await (await cloud()).signOut();
  await letGo(null, account);
}
export async function downloadCloudData() { return (await cloud()).downloadMyData(); }
/** Delete the account: its records and its slot leave this device too, and the page reloads on "Account deleted". */
export async function deleteCloudAccount() {
  const slots = await accountSlots();
  const account = slots.keptAccountId();
  await (await cloud()).deleteAccount();
  forgetAccountHere();
  try { if (slots.dropAccount(account)) { careerStore.reload(); reloadAfter("shredded"); } } catch { /* storage blocked: the account's records stay, marked as its own */ }
}
/**
 * The player's answer to "Bring this device's progress into this account?": Yes merges the guest's progress into the
 * account on the first sync, No keeps it apart as the guest's. The page reloads either way.
 */
export async function answerGuestOffer(bring: boolean) {
  const [api, slots] = await Promise.all([cloud(), accountSlots()]);
  const session = await api.session();
  if (!session) { await letGo(null, null); return; }
  slots.answerGuestOffer(session.userId, bring);
  careerStore.reload();
  setStatus({ offerWaiting: false, message: null });
  const arrival = arrivalAfterSignIn(await syncNow());
  reloadAfter(arrival && !bring ? "welcome" : arrival);
}
/** Whether a session is kept on this device (the panel shows the account view at once, before any request). */
export const signedInHere = () => Boolean(cloudConfig) && hasSession();

// ---------- Community rows (docs/supabase-setup.md, step 2c) ----------

let communityService: Promise<CommunityCloud> | null = null;
/**
 * Real players' ghosts, pulls and rivalry totals. Inert without cloud settings or a session: reads answer empty lists
 * and nothing is sent (app/platform/cloud-community.ts). The module loads only when a caller asks.
 */
export function communityCloud(): Promise<CommunityCloud> {
  communityService ??= import("./cloud-community.ts").then(({ createCommunityCloud }) => createCommunityCloud(cloudConfig, {
    fetch: (...args) => window.fetch(...args),
    accessToken: async () => (hasSession() ? (await (await cloud()).session())?.accessToken ?? null : null),
  }));
  return communityService;
}
