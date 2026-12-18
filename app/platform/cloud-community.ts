// Community rows from the cloud (docs/supabase-setup.md, step 2c, "Migration 3: community"): real players' ghosts for
// Former Employees, what real players pulled for Lost & Found, and the Department Rivalry's totals.
//
// Additive, never required. Without cloud settings, signed out, offline, before the owner has run the migration or
// with zero rows, every read answers an empty list and the callers keep their local and seeded content unchanged
// (mixCloudGhosts returns the local list itself). Nothing here is ever a reason to pay a reward: the rivalry's cloud
// totals are display only.
//
// Security notes:
//   - Reads ask only for the columns the database grants (never user_id); writes go through the database's file_*
//     functions, which take no player id and enforce every cap below again. These constants mirror that SQL, and
//     tests/platform/supabase-policies.test.mjs fails if the two ever differ.
//   - The engine never trusts a ghost: every downloaded ghost is checked against the card pool (engine/run/ghosts.mjs)
//     and dropped if it is not legal. Pulls of unknown cards and sides this build does not know are dropped too.
//   - A Report hides a ghost on this device at once, for this visit (hiddenGhosts), and sends nothing.
//   - A downloaded nameplate is checked again by this build's own name rules and word lists (app/platform/screen-name.ts):
//     one that fails them (or a list updated since it was filed) shows as the fallback handle.
import { useSyncExternalStore } from "react";
import type { CloudConfig } from "./cloud-config.ts";
import { saveKey, visitStorage } from "./save-store.ts";
import { sortGhosts } from "../../engine/run/ghosts.mjs";
import { validateScreenName } from "./screen-name.ts";

/** The database's caps (docs/supabase-setup.md, step 2c). */
export const COMMUNITY_LIMITS = Object.freeze({
  ghostsPerPlayer: 50, ghostEverySeconds: 30, pullsPerCall: 15, pullsPerDay: 40, pullDaysKept: 30, pullDaysShown: 7, rivalryKosPerDay: 10,
});
/** Seasons are two weeks, numbered from this Monday (UTC), as `paper_fu_rivalry_season` counts them. */
export const RIVALRY_SEASON_START = "2026-01-05";
export const RIVALRY_SEASON_DAYS = 14;
/** The nameplate of a ghost whose player has no agent profile. */
export const FALLBACK_HANDLE = "Former Employee";
/** At most this many reported ghosts are remembered (the oldest report is forgotten first). */
const HIDDEN_CAP = 200;

const DAY_MS = 86_400_000;
const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CATALOG_PATTERN = /^[A-Z0-9][A-Z0-9-]{0,31}$/;
const SIDE_PATTERN = /^[a-z0-9-]{1,32}$/;
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Why the last community read or write fell back (for debugging and tests). Never logged, never shown to the player. */
let lastProblem: string | null = null;
export const lastCommunityProblem = () => lastProblem;
/** A fallback that keeps the reason it was needed. */
const fallback = <T>(value: T) => (error: unknown): T => { lastProblem = error instanceof Error ? error.message : String(error); return value; };

/** The rivalry season a moment falls in (the same count as the database's). */
export function rivalrySeasonOf(at: Date): number {
  const day = Math.floor(at.getTime() / DAY_MS) - Math.floor(Date.parse(`${RIVALRY_SEASON_START}T00:00:00Z`) / DAY_MS);
  return Math.floor(day / RIVALRY_SEASON_DAYS);
}

// ---------- Ghosts ----------

type Ghost = { handle: string; fighter: string; deck: string[]; floor: number; seed: number };
type GhostPool = { cards: Array<{ catalogId: string; cardType?: string; deck?: string }>; definition: { economy: { market: { decks: string[] } } } };
/** A legal ghost from the cloud. `cloudId` is the row's own random id (what Report hides), never a player's id. */
export type CommunityGhost = Ghost & { cloudId: string };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** A cloud ghost's nameplate as this build shows it: the cleaned name when it passes the screen-name check, else the fallback. */
export function ghostHandle(raw: unknown): string {
  if (typeof raw !== "string") return FALLBACK_HANDLE;
  const check = validateScreenName(raw);
  return check.ok ? check.name : FALLBACK_HANDLE;
}

/** The cloud's ghost rows as legal ghosts: malformed, illegal and reported ones are dropped, never thrown. */
export function ghostsFromCloud(rows: unknown, pool: GhostPool, hidden: ReadonlySet<string> = new Set()): CommunityGhost[] {
  const candidates = (Array.isArray(rows) ? rows : []).filter(isRecord)
    .filter((row) => typeof row.id === "string" && ID_PATTERN.test(row.id) && !hidden.has(row.id))
    .map((row) => ({
      cloudId: row.id as string,
      ghost: { handle: ghostHandle(row.handle), fighter: row.fighter, deck: row.deck, floor: row.floor, seed: typeof row.run_seed === "string" ? Number(row.run_seed) : row.run_seed },
    }));
  const { kept, dropped } = sortGhosts(candidates.map((candidate) => candidate.ghost), pool) as { kept: Ghost[]; dropped: { index: number }[] };
  const droppedAt = new Set(dropped.map((entry) => entry.index));
  const ids = candidates.filter((_, index) => !droppedAt.has(index)).map((candidate) => candidate.cloudId);
  return kept.map((ghost, index) => ({ ...ghost, cloudId: ids[index] }));
}

/**
 * Real players' ghosts mixed in after the local ones, only when the cloud has any: with none, the local list itself
 * comes back (the same array), so a game with zero cloud rows is exactly the local game.
 */
export function mixCloudGhosts<T>(local: readonly T[], cloud: readonly CommunityGhost[], max = Infinity): readonly (T | CommunityGhost)[] {
  if (!cloud.length) return local;
  return [...local, ...cloud].slice(0, Math.max(local.length, max));
}

// ---------- Report: hide a ghost on this device ----------

const HIDDEN_RECORD = saveKey("cloud-hidden-ghosts-v1");
const hiddenListeners = new Set<() => void>();
let hiddenCache: ReadonlySet<string> | null = null;

function readHidden(): ReadonlySet<string> {
  if (hiddenCache) return hiddenCache;
  try {
    const kept: unknown = JSON.parse(visitStorage.getItem(HIDDEN_RECORD) ?? "[]");
    hiddenCache = new Set(Array.isArray(kept) ? kept.filter((id): id is string => typeof id === "string" && ID_PATTERN.test(id)).slice(-HIDDEN_CAP) : []);
  } catch (error) { hiddenCache = fallback(new Set<string>())(error); /* storage blocked or the record unreadable: nothing hidden yet */ }
  return hiddenCache;
}

/** Ghosts this player reported: hidden on this device for this visit (the tab). */
export const hiddenGhosts = {
  get: readHidden,
  has: (cloudId: string) => readHidden().has(cloudId),
  /** Hide a reported ghost at once. Sends nothing; the owner moderates by hand (docs/supabase-setup.md, step 2c). */
  hide(cloudId: string) {
    if (!ID_PATTERN.test(cloudId) || readHidden().has(cloudId)) return;
    const next = [...readHidden(), cloudId].slice(-HIDDEN_CAP);
    hiddenCache = new Set(next);
    try { visitStorage.setItem(HIDDEN_RECORD, JSON.stringify(next)); } catch (error) { fallback(null)(error); /* storage blocked: hidden while the page is open */ }
    for (const listener of hiddenListeners) listener();
  },
  /** For tests and an account switch: read the record again next time. */
  forget() { hiddenCache = null; for (const listener of hiddenListeners) listener(); },
  subscribe(listener: () => void) { hiddenListeners.add(listener); return () => { hiddenListeners.delete(listener); }; },
};
const EMPTY: ReadonlySet<string> = new Set();
export const useHiddenGhosts = () => useSyncExternalStore(hiddenGhosts.subscribe, readHidden, () => EMPTY);

// ---------- Pack pulls and rivalry totals ----------

export type PackPull = { pulledOn: string; catalogId: string; pulls: number };
/** The pack_pulls view's rows, cards this build knows only. */
export function pullsFromCloud(rows: unknown, knownCards: ReadonlySet<string>): PackPull[] {
  return (Array.isArray(rows) ? rows : []).filter(isRecord).flatMap((row) => {
    const { pulled_on: pulledOn, catalog_id: catalogId, pulls } = row;
    if (typeof pulledOn !== "string" || !DAY_PATTERN.test(pulledOn) || typeof catalogId !== "string" || !knownCards.has(catalogId)) return [];
    if (typeof pulls !== "number" || !Number.isInteger(pulls) || pulls < 1) return [];
    return [{ pulledOn, catalogId, pulls }];
  });
}

export type RivalryStanding = { season: number; side: string; players: number; kos: number };
/** rivalry_standings() rows, sides this build knows only. */
export function standingsFromCloud(rows: unknown, knownSides: ReadonlySet<string>): RivalryStanding[] {
  return (Array.isArray(rows) ? rows : []).filter(isRecord).flatMap((row) => {
    const season = Number(row.season), players = Number(row.players), kos = Number(row.kos);
    if (typeof row.side !== "string" || !knownSides.has(row.side) || ![season, players, kos].every((n) => Number.isSafeInteger(n) && n >= 0)) return [];
    return [{ season, side: row.side, players, kos }];
  });
}

// ---------- The service ----------

export type CommunityFailure = "off" | "signed-out" | "offline" | "rate-limited" | "capped" | "refused";
export type CommunityResult<T> = { ok: true; value: T } | { ok: false; reason: CommunityFailure };
export type RivalryFiling = { season: number; side: string; kos: number; kosToday: number; counted: number };

type Deps = {
  fetch: typeof fetch;
  /** The signed-in player's fresh access token, or null when signed out. */
  accessToken: () => Promise<string | null>;
  /** The clock for the client-side write spacing (tests pass their own). */
  now?: () => number;
};

/**
 * The least time between two writes of one kind from this device. The database enforces its own caps; this keeps a
 * stuck loop or a double tap from sending requests the database would refuse anyway.
 */
export const CLIENT_WRITE_SPACING_MS = Object.freeze({
  ghost: COMMUNITY_LIMITS.ghostEverySeconds * 1000, pulls: 2_000, rivalry: 2_000,
});
type WriteKind = keyof typeof CLIENT_WRITE_SPACING_MS;

/**
 * Spaces writes of each kind. The slot is taken before the request goes out, so a second write made while the first is
 * still on its way is held too; a write that went nowhere (sign-in off, signed out) gives its slot back.
 */
function writeSpacing(now: () => number) {
  const lastSent = new Map<WriteKind, number>();
  return async <T>(kind: WriteKind, send: () => Promise<CommunityResult<T>>): Promise<CommunityResult<T>> => {
    const last = lastSent.get(kind);
    if (last !== undefined && now() - last < CLIENT_WRITE_SPACING_MS[kind]) return { ok: false, reason: "rate-limited" };
    lastSent.set(kind, now());
    const result = await send();
    if (!result.ok && (result.reason === "off" || result.reason === "signed-out")) {
      if (last === undefined) lastSent.delete(kind); else lastSent.set(kind, last);
    }
    return result;
  };
}

/** What a refused write means, from the database's error names (docs/supabase-setup.md, step 2c). */
export function communityFailureOf(status: number, text: string): CommunityFailure {
  if (status === 401 || status === 403 || /paper_fu_community_not_signed_in/.test(text)) return "signed-out";
  if (/paper_fu_ghost_rate_limited/.test(text) || status === 429) return "rate-limited";
  if (/paper_fu_pulls_daily_cap|paper_fu_rivalry_side_locked/.test(text)) return "capped";
  if (status >= 500) return "offline";
  return "refused";
}

/** The requests: the player's token, the anon key, no cookies, no redirects. Failures become reasons, never throws. */
function transport(config: CloudConfig | null, deps: Deps) {
  async function call(path: string, body?: unknown): Promise<Response | CommunityFailure> {
    if (!config) return "off";
    const token = await deps.accessToken().catch(fallback(undefined));
    if (token === undefined) return "offline";
    if (!token) return "signed-out";
    const headers: Record<string, string> = { apikey: config.anonKey, Authorization: `Bearer ${token}` };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const init: RequestInit = { method: body === undefined ? "GET" : "POST", headers, body: body === undefined ? undefined : JSON.stringify(body), credentials: "omit", cache: "no-store", redirect: "error" };
    return deps.fetch(`${config.url}${path}`, init).catch(fallback<CommunityFailure>("offline"));
  }
  return {
    async read(path: string, body?: unknown): Promise<unknown[]> {
      const response = await call(path, body);
      if (typeof response === "string" || !response.ok) return [];
      const rows: unknown = await response.json().catch(fallback([]));
      return Array.isArray(rows) ? rows : [];
    },
    async write<T>(path: string, body: unknown, valueOf: (answer: unknown) => T | null): Promise<CommunityResult<T>> {
      const response = await call(path, body);
      if (typeof response === "string") return { ok: false, reason: response };
      if (!response.ok) return { ok: false, reason: communityFailureOf(response.status, await response.text().catch(fallback(""))) };
      const value = valueOf(await response.json().catch(fallback(null)));
      return value === null ? { ok: false, reason: "refused" } : { ok: true, value };
    },
  };
}

/**
 * The community service. With no config (sign-in off) every read is an empty list and every write answers "off",
 * without a request. Reads never throw: any failure is an empty list.
 */
export function createCommunityCloud(config: CloudConfig | null, deps: Deps) {
  const { read, write } = transport(config, deps);
  const spaced = writeSpacing(deps.now ?? Date.now);
  return {
    /** Real players' legal, unreported ghosts for a floor (newest first), or none. */
    async ghosts(floor: number, pool: GhostPool, limit = 20): Promise<CommunityGhost[]> {
      if (!Number.isInteger(floor) || floor < 1 || floor > 7) return [];
      const rows = await read(`/rest/v1/ladder_ghosts?select=id,handle,floor,fighter,deck,run_seed&floor=eq.${floor}&order=created_at.desc&limit=${Math.min(Math.max(1, limit), 50)}`);
      return ghostsFromCloud(rows, pool, hiddenGhosts.get());
    },
    /** File this player's ghost (a legal ghost from engine/run/ghosts.mjs fileGhost). The nameplate is their profile's. */
    fileGhost(ghost: Ghost): Promise<CommunityResult<string>> {
      return spaced("ghost", () => write("/rest/v1/rpc/file_ladder_ghost", { ghost_floor: ghost.floor, ghost_fighter: ghost.fighter, ghost_deck: ghost.deck, ghost_seed: ghost.seed },
        (answer) => (typeof answer === "string" && ID_PATTERN.test(answer) ? answer : null)));
    },
    /** What real players pulled in the last seven days, per day and card, or none. */
    async packPulls(knownCards: ReadonlySet<string>): Promise<PackPull[]> {
      return pullsFromCloud(await read("/rest/v1/pack_pulls?select=pulled_on,catalog_id,pulls&order=pulled_on.desc"), knownCards);
    },
    /** File the cards of one opened pack (at most COMMUNITY_LIMITS.pullsPerCall). */
    filePackPulls(catalogIds: readonly string[]): Promise<CommunityResult<number>> {
      const cards = catalogIds.filter((id) => CATALOG_PATTERN.test(id)).slice(0, COMMUNITY_LIMITS.pullsPerCall);
      if (!cards.length) return Promise.resolve({ ok: false, reason: "refused" });
      return spaced("pulls", () => write("/rest/v1/rpc/file_pack_pulls", { pulled: cards }, (answer) => (typeof answer === "number" ? answer : null)));
    },
    /** Add K.O.s to this season's side (the database counts at most COMMUNITY_LIMITS.rivalryKosPerDay a day). */
    fileRivalryKos(side: string, kos: number): Promise<CommunityResult<RivalryFiling>> {
      if (!SIDE_PATTERN.test(side) || !Number.isInteger(kos) || kos < 1) return Promise.resolve({ ok: false, reason: "refused" });
      return spaced("rivalry", () => write("/rest/v1/rpc/file_rivalry_kos", { chosen_side: side, filed_kos: Math.min(kos, 1000) }, (answer) => {
        if (!isRecord(answer)) return null;
        const filing = { season: Number(answer.season), side: String(answer.side), kos: Number(answer.kos), kosToday: Number(answer.kosToday), counted: Number(answer.counted) };
        return [filing.season, filing.kos, filing.kosToday, filing.counted].every(Number.isSafeInteger) ? filing : null;
      }));
    },
    /** This season's totals per side (sides this build knows), or none. */
    async rivalryStandings(knownSides: ReadonlySet<string>): Promise<RivalryStanding[]> {
      return standingsFromCloud(await read("/rest/v1/rpc/rivalry_standings", {}), knownSides);
    },
  };
}

export type CommunityCloud = ReturnType<typeof createCommunityCloud>;
