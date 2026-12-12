// The printing new matches deal, from app/play/edition-policy.ts. Split from app/result/match-edition.ts (which re-exports it) so
// pages that only show the printing do not load the match-table builder and the Workshop behind it
// (docs/performance-audit.md). There is no printing pick (cut-over M12): every player gets the same answer.
import { EDITION_POLICY, editionFor, type Activity } from "../play/edition-policy.ts";
import type { Edition } from "../play/editions.ts";

/** The printing a new match of this activity deals, in a session mode (Quick Duel unless said). */
export const matchEdition = (activity: Activity, mode = "quick-duel"): Edition => editionFor(activity, undefined, EDITION_POLICY, mode);

/** The printing a new Quick Duel of this activity deals. For another mode, pass the result through editionForMode
 * (app/play/edition-policy.ts). A hook by name only: the answer never changes while the page is open. */
export function useMatchEdition(activity: Activity): Edition {
  return matchEdition(activity);
}
