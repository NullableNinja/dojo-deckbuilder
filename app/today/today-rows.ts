// The Today rows registry (docs/cleanup/plan.md §2.7): small daily rows that live on another page but are counted on
// Today (Lost & Found at the Pack Counter, Quota contracts, ...). Today lists every row whose status says it is shown,
// under its tabs, and counts the open ones in its tally.
//
// Append-only registry: one row per line, so parallel branches each add a line and merge cleanly. A row:
// - `id`: unique, stable (also the list key);
// - `route`: where the row opens (its page's mode gate decides whether the row is shown at all);
// - `status(now)`: read from the row's own store, never written; `shown` false hides it (a feature switched off).
import type { SiteRoute } from "../shell/routing";
import { lostAndFoundRow } from "../collection/lost-and-found-row.ts";

export type TodayRowStatus = { shown: boolean; done: boolean; label: string; note: string };
export type TodayRow = { id: string; route: SiteRoute; status: (now: Date) => TodayRowStatus };

export const TODAY_ROWS: readonly TodayRow[] = [
  lostAndFoundRow(),
];

/** The rows to list today: shown by their own status and open to this player. */
export function todayRows(now: Date, open: (page: SiteRoute["page"]) => boolean, rows: readonly TodayRow[] = TODAY_ROWS) {
  return rows.filter((row) => open(row.route.page)).map((row) => ({ row, status: row.status(now) })).filter(({ status }) => status.shown);
}
