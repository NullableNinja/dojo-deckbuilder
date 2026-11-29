// A one-shot hand-off from any page to the #play mat: "start this exact match". Pages that launch a special
// match (the Daily Bout, Orientation Day, puzzles, Case Files, the Field Test) queue a request, then navigate
// to #play; the play page takes it once on arrival. Kept in sessionStorage so a refresh does not relaunch it.
import type { SessionMode, TableOptions } from "./engine-session.ts";

/** What kind of special match this is. The mat and the payroll read it; the engine never does. */
export type MatchEvent = { kind: "daily"; day: number } | { kind: string; id?: string; day?: number };

export type LaunchRequest = {
  mode?: SessionMode;
  fighterId: string;
  opponentId: string;
  team?: string[];
  opponentTeam?: string[];
  seed: number;
  table: TableOptions;
  difficulty: string;
  event: MatchEvent;
};

const KEY = "paper-fu-launch-v1";
/** Fired after a launch is queued, so a #play page that is already open can take it at once. */
export const LAUNCH_EVENT = "paper-fu-launch";
let memory: LaunchRequest | null = null;

export function queueLaunch(request: LaunchRequest) {
  memory = request;
  try { window.sessionStorage.setItem(KEY, JSON.stringify(request)); } catch { /* storage blocked: the in-memory copy is enough */ }
  window.dispatchEvent(new Event(LAUNCH_EVENT));
}

/** Takes the queued request (once). */
export function takeLaunch(): LaunchRequest | null {
  let request = memory;
  try {
    const raw = window.sessionStorage.getItem(KEY);
    if (raw) request = JSON.parse(raw) as LaunchRequest;
    window.sessionStorage.removeItem(KEY);
  } catch { /* storage blocked */ }
  memory = null;
  return request;
}
