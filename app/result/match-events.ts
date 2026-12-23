// Special matches ("events") in one place: a match's setup may carry `event: { kind, id }` (engine-session.ts); the
// engine never reads it. This registry says, per kind, what the match is called and whether it pays Merit although it
// is played with the full catalog (the same table for everyone). The verdict shown under each kind's result lives in
// app/result/match-verdicts.tsx. Add a new kind here (and a verdict there) instead of wiring it through the mat.
// Framework-free, so the career code and Node tests read it.

import { formatTitle, isPlayFormat } from "../play/play-formats.ts";
import type { SessionSetup } from "../mat/engine-session.ts";
import { earnGate } from "../../engine/economy/earn-rules.mjs";

type EventSpec = {
  /** What the payroll and other labels call it. */
  label: string;
  /** Pays as a career match although its table names no card pool. */
  pays: boolean;
  /** Story chapters keep their scripts: no generic banter around them. */
  banter?: "campaign";
  /** Everyone plays the same match (a shared daily, weekly or puzzle table, a Case File): no assist house rule. */
  shared?: true;
  /** Where the result screen leads instead of Rematch and Back to setup: the mode's own home (a hash route). */
  returnTo?: EventReturn;
  /** The match needs its player (a puzzle, an exam, a lesson): no Auto battle (docs/auto-battle-plan.md §3.9). */
  auto?: false;
  /** The result screen leads straight back (one tap): the K.O. comic and the payroll wait behind buttons on it. */
  quickReturn?: true;
  /** Off the clock: the career files no Merit for it and never charges it to the Timesheet (a Ladder grudge match). */
  offClock?: true;
  /** Practice (earnGate, engine/economy/earn-rules.mjs): files nothing at all, no Merit, stamps, records or run state. */
  practice?: true;
  /** The mode the match pays as, whatever mode it is played in: the receipt files this mode and no Boss stage. */
  paysAs?: string;
};
export type EventReturn = { label: string; hash: string };

export const MATCH_EVENTS: Record<string, EventSpec> = {
  daily: { label: "Daily Bout", pays: true, shared: true, returnTo: { label: "Daily Bout desk", hash: "#today/daily" } },
  orientation: { label: "Orientation Day", pays: true, auto: false },
  incident: { label: "Weekly Incident", pays: true, shared: true, returnTo: { label: "Back to Weekly Incident", hash: "#bulletin/weekly-incident" } },
  case: { label: "Boss Blitz Cases", pays: true, shared: true },
  /** A fighter's chapter on the retired Classic boards (Story Mode v1): kept so a match saved then, and the career's
   * records of it, still read. It leads back to Story Mode. */
  story: { label: "Story Mode chapter", pays: true, banter: "campaign", returnTo: { label: "Back to Story Mode", hash: "#campaigns/story" } },
  "field-test": { label: "Corporate Ladder", pays: true },
  /** A Corporate Ladder grudge match (app/ladder/ladder-run.ts GRUDGE_EVENT_KIND): filed into the run, off the clock. */
  "ladder-grudge": { label: "Grudge match", pays: false, offClock: true },
  /** A board bout of the retired Classic boards (Story Mode v1), kept for the same reason as `story`. */
  "story-mode": { label: "Story Mode", pays: true, banter: "campaign", returnTo: { label: "Back to Story Mode", hash: "#campaigns/story" } },
  /** A Story Mode v2 chapter's bout (app/story/story-launch.ts): the board files the result when you return to it. */
  saga: { label: "Story Mode", pays: true, banter: "campaign", returnTo: { label: "Back to the board", hash: "#campaigns/story/board" }, quickReturn: true },
  /** Pays as a Quick Duel on any Boss rules (lead, Dec 18: Bosses V3 is economy-neutral), so the V3 raid's Boss mode
   * never brings its stage and effort multipliers to the weekly review. */
  weekly: { label: "Quarterly Review", pays: true, shared: true, paysAs: "quick-duel" },
  contract: { label: "Job Board", pays: true, returnTo: { label: "Back to the Job Board", hash: "#jobs" } },
  /** A Temp contract bout (app/ladder/hiring/): both decks drafted; the contract files it when you return to the Ladder. */
  "temp-contract": { label: "Temp contract", pays: true, returnTo: { label: "Back to the Temp contract", hash: "#ladder/hiring" } },
  exam: { label: "The Fundamentals", pays: true, auto: false },
  personnel: { label: "Personnel Files", pays: false },
  forge: { label: "Forge practice", pays: false },
  "forge-draft": { label: "Forge draft tryout", pays: false, practice: true, auto: false, quickReturn: true, returnTo: { label: "Back to your draft", hash: "#forge/build/finish" } },
  kata: { label: "Kata Problems", pays: false, shared: true, auto: false },
  /** "Try the new Bosses (preview)" (app/play/boss-preview-panel.tsx): Bosses V3 before it is live. Off the clock, no
   * Merit and no Case progress; the result files through careerStore.fileResult like any other match. */
  "boss-preview": { label: "Boss preview", pays: false, offClock: true, returnTo: { label: "Back to Boss Blitz", hash: "#play/boss-blitz" } },
  /** Redo the Meeting (app/result/redo.ts): a finished match cut at one decision and played on from there. A detached
   * copy of its match: never filed into the Ladder, Story or the Daily Bout it came from. */
  redo: { label: "Redo", pays: false, practice: true, returnTo: { label: "Your redos", hash: "#fundamentals/practice/second-printing/redos" } },
};

/** Whether a match of this kind is practice: it files nothing (Redo the Meeting). */
export const eventIsPractice = (kind: string | undefined) => Boolean(kind && MATCH_EVENTS[kind]?.practice);
export const eventPays = (kind: string | undefined) => Boolean(kind && MATCH_EVENTS[kind]?.pays);
/** The mode a match of this kind pays as, when it pays as another mode than the one it is played in. */
export const eventPaysAs = (kind: string | undefined) => (kind && MATCH_EVENTS[kind]?.paysAs) || null;
/** Whether a match of this kind is off the clock: no Merit, never on the Timesheet. */
export const eventOffClock = (kind: string | undefined) => Boolean(kind && MATCH_EVENTS[kind]?.offClock);
/** Whether everyone plays this kind of match alike, so no assist house rule may join it. */
export const eventIsShared = (kind: string | undefined) => Boolean(kind && MATCH_EVENTS[kind]?.shared);
/** Whether a match of this kind may be handed to Auto. Every kind allows it unless it needs the player; so does an ordinary match. */
export const eventAllowsAuto = (kind: string | undefined) => !kind || MATCH_EVENTS[kind]?.auto !== false;
export const eventLabel = (kind: string | undefined) => (kind && MATCH_EVENTS[kind]?.label) || null;

export function matchLabel(mode: string, eventKind?: string): string {
  const format = mode === "dojo-drama" ? "boss-blitz" : mode;
  return eventLabel(eventKind) ?? formatTitle(isPlayFormat(format) ? format : "quick-duel");
}
/** The mode's return route, using its original event path or the Forge test's card ID when provided. */
export function eventReturn(kind: string | undefined, origin?: string): EventReturn | null {
  if (kind === "forge") {
    const cardUid = origin?.startsWith("test.") ? origin.slice(5) : "";
    return cardUid ? { label: "Back to your card", hash: `#forge/card/${encodeURIComponent(cardUid)}` } : { label: "Back to the Forge", hash: "#forge/binder" };
  }
  if (kind === "daily" && origin === "#today") return { label: "Back to Today", hash: origin };
  if (kind === "incident" && origin === "#today/schedule/weekly-incident") return { label: "Back to Weekly Incident", hash: origin };
  return (kind && MATCH_EVENTS[kind]?.returnTo) || null;
}

type Event = NonNullable<SessionSetup["event"]>;

/** Older match saves carry the same identifiers, even when they have no origin. */
export function activitySaveKey(event: SessionSetup["event"] | null): string | null {
  if (!event) return null;
  if (event.kind === "daily" && typeof event.day === "number") return `daily:${event.day}:${event.practice ? "practice" : "official"}`;
  if (event.kind === "weekly" && event.attemptId) return `weekly:${event.attemptId}`;
  if (event.kind === "contract" && event.id) return `contract:${event.id.split("/").slice(0, 2).join("/")}`;
  if (event.kind === "incident" && event.id) return `incident:${event.id}`;
  if (event.id && (event.kind === "saga" || event.kind === "field-test" || event.kind === "ladder-grudge" || event.kind === "temp-contract")) return `${event.kind}:${event.id}`;
  return null;
}

export function activityHandoff(event: Event, saved: SessionSetup["event"] | null, occupied: boolean) {
  if (!occupied) return "start";
  const key = activitySaveKey(event);
  return key && key === activitySaveKey(saved) ? "resume" : "replace";
}
/** The banter mode around a match: campaign chapters keep their own scripts. */
const eventBanterMode = (kind: string | undefined): "campaign" | "match" => kind && MATCH_EVENTS[kind]?.banter === "campaign" ? "campaign" : "match";

/**
 * The banter mode for a match's event. A Story Mode Carbon (`event.carbon`) is "carbon": it copies a fighter's card,
 * never their voice, so nobody speaks with the copied fighter's lines before, during or after the bout
 * (docs/story/story-mode.md §5.6: its only words are its invoice, shown on the board).
 */
type BanterMode = "campaign" | "match" | "carbon";
export const matchBanterMode = (event: { kind?: string; carbon?: boolean } | undefined): BanterMode =>
  event?.carbon ? "carbon" : eventBanterMode(event?.kind);

/** Modes where the mat says nothing generic: a chapter's script, or a Carbon's invoice, speaks instead. */
export const isScriptedBanter = (mode: string) => mode === "campaign" || mode === "carbon";

/** Whether a match is practice (a redo): the earn gate files nothing for it. */
export function isPractice(setup: Pick<SessionSetup, "event"> | null | undefined): boolean {
  const event = setup?.event;
  return !earnGate({ practice: event?.practice === true || eventIsPractice(event?.kind) }).records;
}
