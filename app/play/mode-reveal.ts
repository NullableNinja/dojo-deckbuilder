// The unlock reveal (the owner, Dec 12): closed modes are never shown while a player browses. When a level-up opens
// one, its picture arrives on Home wrapped in tape, shakes, the tape tears under a CLEARED stamp, and the tile flies to
// its home in the bar or the Desk (app/play/mode-reveal-stage.tsx). This file is the bookkeeping, framework-free so Node
// tests it: which modes still owe a reveal (once per mode), the first-run seed so a player who already has modes open
// is never flooded, and the one-line welcome on a revealed mode's first visit.
import type { ModeAccess } from "./mode-unlocks.ts";

import { saveKey } from "../platform/save-manifest.ts";
import { softFailure } from "../platform/soft-failure.ts";
/** The save record (app/platform/save-manifest.ts): progress, so it travels with saves and the cloud and never replays. */
export const REVEAL_RECORD = "paper-fu-mode-reveals-v1";
export const REVEAL_KEY = saveKey(REVEAL_RECORD);

/** `revealed`: modes whose reveal has played or was never owed. `greet`: revealed modes not yet visited. */
export type RevealRecord = { revealed: string[]; greet: string[] };

const ids = (list: unknown) => (Array.isArray(list) ? [...new Set(list.filter((id): id is string => typeof id === "string"))] : []);

export function parseRevealRecord(text: string | null): RevealRecord | null {
  try {
    const value = JSON.parse(text ?? "null") as Partial<RevealRecord> | null;
    if (!value || typeof value !== "object" || !Array.isArray(value.revealed)) return null;
    return { revealed: ids(value.revealed), greet: ids(value.greet) };
  } catch (error) {
    softFailure("mode-reveal-record", error);
    return null;
  }
}

/**
 * The reveals still owed, lowest level first: modes open because the player reached their level and not yet revealed.
 * A mode open from the start, opened by playing it before the locks (grandfathered), or open because everything is
 * open never owes one.
 */
export function pendingReveals(access: readonly ModeAccess[], record: RevealRecord): ModeAccess[] {
  const done = new Set(record.revealed);
  return access.filter((entry) => entry.open && entry.reason === "level" && !done.has(entry.mode.id)).sort((a, b) => a.level - b.level);
}

/**
 * The record to keep. On first run (no record yet) every mode open now counts as revealed, so a player who already
 * has modes open sees nothing on the first load after this ships. On later runs, modes that opened without a level-up
 * (played before, or everything open) are added quietly; modes opened by a level-up are left to their reveal.
 */
export function settleRecord(access: readonly ModeAccess[], record: RevealRecord | null): RevealRecord {
  if (!record) return { revealed: access.filter((entry) => entry.open).map((entry) => entry.mode.id), greet: [] };
  const quiet = access.filter((entry) => entry.open && entry.reason !== "level" && !record.revealed.includes(entry.mode.id)).map((entry) => entry.mode.id);
  return quiet.length ? { ...record, revealed: [...record.revealed, ...quiet] } : record;
}

/** A reveal has played: the mode counts as revealed, and its first visit owes a welcome. */
export const markRevealed = (record: RevealRecord, modeIds: readonly string[]): RevealRecord => ({
  revealed: [...new Set([...record.revealed, ...modeIds])],
  greet: [...new Set([...record.greet, ...modeIds.filter((id) => !record.revealed.includes(id))])],
});

/** The first visit has said hello: no more welcomes for this mode. */
export const markGreeted = (record: RevealRecord, modeId: string): RevealRecord => ({ ...record, greet: record.greet.filter((id) => id !== modeId) });

/** Where the tile flies when its reveal ends: the bar tab whose own page is the mode's page, else the Desk tab. */
export function revealHome(barTabs: readonly { id: string; page?: string }[], modePages: readonly string[]): string {
  return barTabs.find((tab) => tab.page && modePages.includes(tab.page))?.id ?? "desk";
}

/** The words said once, politely, to screen readers, and shown on the calm (reduced motion) card. */
export const revealAnnouncement = (name: string) => `New mode open: ${name}.`;

/** The welcome on a revealed mode's first visit. */
export const welcomeWords = (name: string) => ({ eyebrow: "Newly cleared", title: `Welcome to ${name}` });

/**
 * Whether the reveal may start now: only on Home, with the tab in view and nothing else holding the player's
 * attention (a match, a tour, a pack opening, any dialog: app/shell/shell-busy.ts).
 */
export const revealMayStart = (facts: { onHome: boolean; visible: boolean; busy: string | null }) => facts.onHome && facts.visible && facts.busy === null;

/** Whether a mode is open by level but still waits for its reveal, so the bar, the Desk and search keep it out of view
 *  until the tile lands. */
export const awaitingReveal = (record: RevealRecord | null, access: ModeAccess | null) =>
  Boolean(record && access && access.open && access.reason === "level" && !record.revealed.includes(access.mode.id));

// The shared store: the record as this device holds it (null until the reveal mount has read it).
type Listener = () => void;
let current: RevealRecord | null = null;
const listeners = new Set<Listener>();

export const revealStore = {
  get: () => current,
  set(next: RevealRecord) {
    current = next;
    for (const listener of [...listeners]) listener();
  },
  subscribe(listener: Listener) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
  /** Tests only. */
  reset() { current = null; listeners.clear(); },
};
