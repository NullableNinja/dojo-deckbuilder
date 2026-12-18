// Whether this build can resume the mat's saved match: the one predicate the mat opens a save with
// (app/mat/use-match-session.ts openingSession) and checks before a new match replaces the slot (app/mat/duel-save.ts),
// so a save the notice says was kept is the save that was kept. It needs the engine (the save must replay), so it lives
// with the mat rather than in saved-match.ts, which Home loads without the engine.
import { EngineSession, type SavedSession } from "./engine-session.ts";
import { restoreCampaignReelRevision } from "./campaign-reel-save.ts";
import { isRetiredSave } from "../play/retired-match.ts";
import { softFailure } from "../platform/soft-failure.ts";
import rulesRevisionSlice from "../data/rules-revision.json" with { type: "json" };

/** The rules revision this build plays. */
export const RULES_REVISION = rulesRevisionSlice.rulesRevision;

/** Why a slot text can't be resumed: not a mat save, other rules, a retired match, or moves that no longer replay. */
export type ResumeCheck = { save: SavedSession; session: EngineSession } | { refused: "unreadable" | "retired" };

/** Read a slot text the way the mat resumes it: a mat save, on this build's rules, not retired, that replays. */
export function checkResumable(text: string, rulesVersion = RULES_REVISION): ResumeCheck {
  let raw: SavedSession | null = null;
  try { raw = JSON.parse(text) as SavedSession | null; } catch (error) { softFailure("resumable-save-json", error); }
  if ((raw?.format !== 1 && raw?.format !== 2) || !raw?.setup || typeof raw.setup !== "object") return { refused: "unreadable" };
  const save = restoreCampaignReelRevision(raw, rulesVersion);
  if (save.setup.rulesVersion !== rulesVersion) return { refused: "unreadable" };
  if (isRetiredSave(save)) return { refused: "retired" };
  const session = EngineSession.restore(save);
  return session ? { save, session } : { refused: "unreadable" };
}

/** `readable` for the mat's save slot: this build can resume it. */
export const resumableSave = (text: string) => "session" in checkResumable(text);
