// The session a mat plays: which match it opens on (a launch, a save, a bout handed back from the pop-up), keeping
// its save up to date, starting it over, and what happens to it when the player leaves. No rules live here.
import { useEffect, useRef, useState } from "react";
import { EngineSession, type SavedSession, type TableOptions } from "./engine-session.ts";
import { newMatSession, type MatLaunch } from "./mat-session.ts";
import { careerStore } from "../career/career";
import { isRetiredSave } from "../play/retired-match.ts";
import { finishUnattended, markUnattended } from "./auto-runner";
import { keepFinishedAway } from "./auto-finished.ts";
import { readDuelSave, updateDuelSave } from "./duel-save.ts";
import { liveBout, type LiveOrigin, type ReleaseMode } from "./live-bout.ts";
import { browserDeps, fileFinishedMatch } from "../result/match-filing";
import { recordForgeMatch } from "../forge/forge-ledger-record";
import { eventReturn } from "../result/match-events";
import { isPractice } from "../result/redo.ts";
import { matchReceipt } from "../career/career-match";
import { navigate } from "../shell/routing";
import { usePaperToast } from "../ui/paper-toast-context";
import { AUTO_WORDS } from "./auto-battle-controls.ts";
import { restoreCampaignReelRevision } from "./campaign-reel-save.ts";
import type { MatchNoticeKind } from "../play/retired-match-notice";

/** The mat's filing deps: the browser's stores, with the Forge ledger (already loaded here) recorded at once for the receipt. */
export const matFilingDeps = () => browserDeps({ recordForge: (session) => recordForgeMatch(session) });

/** A launch can fix the seed, table and difficulty (the Daily Bout, puzzles, Case Files); otherwise the player's settings apply. */
export type QuickDuelStart = MatLaunch | "resume";

type SessionOptions = { rulesVersion: string; table: TableOptions; difficulty: string };

function readSaved(raw: string | null): SavedSession | null {
  try { return JSON.parse(raw ?? "null") as SavedSession | null; } catch { return null; }
}

/** `notice`: the match asked for can't open, so the mat shows one message instead of a table: a retired First Printing
 * match (app/play/retired-match.ts), or a save this build can't read. `kept` when it is the mat's own save, which the
 * message's Remove clears (the save is never deleted without the player asking). */
export type Opening = { session: EngineSession | null; returned?: ReleaseMode; arrivedFinished?: boolean; notice?: { kind: MatchNoticeKind; kept: boolean } };

/**
 * The session a mat opens with: a launch's new match, a finished save to show its result ("See the result" on the
 * card), or the saved duel. A bout handed back from the pop-up is the very session it was playing (no replay,
 * docs/auto-battle-reel-plan.md §3.1). A save left to Auto (unattended: a reload or a closed app mid-bout) resumes where
 * it was, with Auto on (owner, Dec 17). It only reads, so it may run twice; the mat lets go of the pop-up's session once
 * it is mounted.
 */
export function openingSession(start: QuickDuelStart, options: SessionOptions, rawSave = readDuelSave()): Opening {
  if (start !== "resume") {
    if (start.restore && isRetiredSave(start.restore)) return { session: null, notice: { kind: "retired", kept: false } };
    if (start.resultOnly && !start.restore) return { session: null, notice: { kind: "unreadable", kept: false } };
    const session = start.restore ? EngineSession.restore(start.restore) : newMatSession(start, { ...options, player: careerStore.get().state?.profileId ?? "" });
    if (start.restore && !session) return { session: null, notice: { kind: "unreadable", kept: false } };
    if (start.resultOnly && !session?.over) return { session: null, notice: { kind: "unreadable", kept: false } };
    // A finished save opened by "See the result" (the Auto pop-up's card): the player saw the ending already.
    return { session, arrivedFinished: Boolean(start.restore && session?.over) };
  }
  const raw = readSaved(rawSave);
  // A slot text that isn't a mat save, or a save from other rules, can't be resumed: say so and keep it (never delete it unasked).
  if (!raw?.setup) return rawSave ? { session: null, notice: { kind: "unreadable", kept: true } } : { session: null };
  const saved = restoreCampaignReelRevision(raw, options.rulesVersion);
  if (saved.setup.rulesVersion !== options.rulesVersion) return { session: null, notice: { kind: "unreadable", kept: true } };
  if (isRetiredSave(saved)) return { session: null, notice: { kind: "retired", kept: true } };
  const released = liveBout().peekReleased(saved);
  if (released) return { session: released.session, returned: released.mode };
  // A save left to Auto (a reload, the app closed mid-bout) resumes where it was, Auto still on (owner, Dec 17): nothing
  // was played while the page was gone, so no turn was skipped unwatched. The next save drops its `unattended` mark.
  const session = EngineSession.restore(saved);
  return session ? { session } : { session: null, notice: { kind: "unreadable", kept: true } };
}

/** Where "Hand it to Auto and go" takes the player: the mode's home when it has one (Story Mode, the Ladder), else Home. */
function goToModeHome(kind: string | undefined, id?: string) {
  const returnTo = eventReturn(kind, id);
  if (returnTo) window.location.hash = returnTo.hash;
  else navigate({ page: "home" });
}

export type MatchSession = {
  session: EngineSession | null;
  opening: Opening;
  /** How many times the bout was started over; the table remounts on each. */
  restarts: number;
  save: (current: EngineSession) => void;
  restartBout: () => void;
  markUnattended: (flag: boolean) => void;
  leave: (fate: "hand-off" | "keep" | "abandon") => void;
  removeSavedMatch: () => void;
};

/**
 * Started over mid-match: the bout so far files as a forfeit (a loss, through the one reward door), and the new one is
 * reshuffled from a seed derived from the old (engine-session.ts startOver).
 */
function forfeitAndStartOver(session: EngineSession, restarts: number) {
  const forfeit = session.game.winner === null && !isPractice(session.setup) ? matchReceipt(session, { forfeit: true }) : null;
  if (forfeit) careerStore.fileResult(forfeit);
  return session.startOver(restarts);
}

/** Starts (or resumes) a Quick Duel session and keeps its save up to date. */
export function useMatchSession(start: QuickDuelStart, options: SessionOptions, onExit: () => void): MatchSession {
  // Take over from the start swaps in the same match from the first bell; the table remounts with it.
  const [restarts, setRestarts] = useState(0);
  const unattended = useRef(false);
  const toast = usePaperToast();
  const [opening] = useState(() => {
    const rawSave = readDuelSave();
    return { ...openingSession(start, options, rawSave), rawSave };
  });
  const lastSaved = useRef(opening.rawSave);
  const [session, setSession] = useState<EngineSession | null>(opening.session);
  const live = useRef(session);
  live.current = session;
  // Leaving by "Keep it for later" or "Abandon" decides the match's fate; any other way out with Auto on hands it over.
  const decided = useRef(false);
  // How the bout reaches the pop-up when the mat goes: by the Leave sheet, or any other way out (Back, another page).
  const leaving = useRef<LiveOrigin>("back");
  const replaceSaved = (next: string | null) => {
    if (!updateDuelSave(lastSaved.current, next)) return false;
    lastSaved.current = next;
    return true;
  };
  const save = (current: EngineSession) => {
    if (opening.arrivedFinished || current.setup.event?.kind === "forge-draft") return false;
    if (current.over) return replaceSaved(null);
    const saved = current.save();
    return replaceSaved(JSON.stringify(unattended.current ? markUnattended(saved) : saved));
  };
  /**
   * Auto holds every seat its person owns: the bout moves to the pop-up and plays on. If the pop-up cannot take it (it
   * is already playing another), mark the save unattended, then finish and file it now (decision 249).
   */
  const handOffIfOnAuto = (current: EngineSession | null, origin: LiveOrigin) => {
    if (!current || current.over || !current.allOnAuto()) return;
    if (liveBout().adopt(current, origin, lastSaved.current)) return;
    unattended.current = true;
    save(current);
    const finished = finishUnattended(markUnattended(current.save()), (result) => fileFinishedMatch(result, matFilingDeps()));
    if (finished) {
      replaceSaved(null);
      keepFinishedAway(finished);
    }
  };
  // The pop-up's session is the mat's now.
  useEffect(() => { liveBout().clearReleased(); }, []);
  // Leaving the mat with Auto holding the seat (another page, the Index, the Leave sheet): the bout plays on in the
  // pop-up on the page you went to (docs/auto-battle-reel-plan.md §3.1). Checked a moment after unmount, so a
  // development remount is not a leave, and the mat's own Auto timers are gone before the pop-up paces the session.
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      window.setTimeout(() => { if (!mounted.current && !decided.current) handOffIfOnAuto(live.current, leaving.current); }, 0);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!session && opening.notice) return;
    if (!session && start !== "resume" && start.event?.kind === "forge-draft") { goToModeHome("forge-draft"); return; }
    if (!session) {
      if (start === "resume") replaceSaved(null);
      onExit();
      return;
    }
    // A new duel is saved before its first move, so a reload during the face-off resumes it (a launched special
    // match, such as a Story Mode bout, would otherwise be lost: its launch request is taken on arrival).
    if (start !== "resume") save(session);
  }, [session]); // eslint-disable-line react-hooks/exhaustive-deps
  const restartBout = () => {
    if (!session) return;
    const next = forfeitAndStartOver(session, restarts + 1);
    unattended.current = false;
    save(next);
    setSession(next);
    setRestarts((count) => count + 1);
    toast({ kind: "note", eyebrow: "Take over", title: AUTO_WORDS.restarted, message: "Same fighters, a fresh shuffle. The bout you left counts as a forfeit. You have the seat.", duration: 3600 });
  };
  const markUnattendedNow = (flag: boolean) => { unattended.current = flag; if (session) save(session); };
  const leave = (fate: "hand-off" | "keep" | "abandon") => {
    const event = session?.setup.event;
    if (event?.kind === "forge-draft") { decided.current = true; goToModeHome("forge-draft"); return; }
    // Handing it to Auto leaves the match's fate to the pop-up: the mat's unmount moves it there (above).
    if (fate === "hand-off") { leaving.current = "leave"; goToModeHome(event?.kind, event?.from ?? event?.id); return; }
    if (fate === "keep" && session) {
      if (!save(session)) {
        const slotChanged = readDuelSave() !== lastSaved.current;
        toast({
          kind: "warning", title: "Match save failed", duration: 6000,
          message: slotChanged ? "The match save changed while you played. Your current bout is open." : "Your current bout is open. Try saving it again.",
        });
        return;
      }
      decided.current = true;
      navigate({ page: "home" });
      return;
    }
    decided.current = true;
    if (!opening.arrivedFinished) replaceSaved(null);
    if (event?.kind === "forge") { goToModeHome(event.kind, event.id); return; }
    onExit();
  };
  const removeSavedMatch = () => {
    replaceSaved(null);
    onExit();
  };
  return { session, opening, restarts, save, restartBout, markUnattended: markUnattendedNow, leave, removeSavedMatch };
}
