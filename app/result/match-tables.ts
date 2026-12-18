// The match-table builder (app/result/match-edition.ts) on demand. Building a table reads the Workshop's upgrades and the Forge
// Five, which need the card database and the structured effects; Home's launch buttons (Daily Bout, the Bulletin's
// Incident, Orientation Day) only need it at the tap. It is fetched once the page is idle (prefetchMatchTables), so the
// tap does not wait, and the shell never downloads it before first paint (docs/performance-audit.md).
import { reloadForNewVersion } from "../shell/lazy-with-retry";
import { mayPrefetch } from "../shell/prefetch-network";
import { PAPER_FU_TOAST_EVENT } from "../platform/paper-fu-events";
import { softFailure } from "../platform/soft-failure.ts";

type MatchEdition = typeof import("./match-edition");
type MatchTable = MatchEdition["matchTable"];

let loading: Promise<MatchEdition> | null = null;

function loadMatchTables(): Promise<MatchEdition> {
  loading ??= import("./match-edition").catch((error: unknown) => { loading = null; throw error; });
  return loading;
}

/** Fetch the builder when the browser is idle, so a launch tap finds it ready. */
export function prefetchMatchTables() {
  if (!mayPrefetch(navigator)) return;
  const run = () => { if (mayPrefetch(navigator)) loadMatchTables().catch((error) => softFailure("match-tables-prefetch", error)); };
  if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(run, { timeout: 4000 });
  else window.setTimeout(run, 2000);
}

/** Run a launch with the table builder: at once when it is loaded, else as soon as it arrives. A failed load (a newer
 * deploy removed the file) reloads the page once, the same as a lazy page. */
export function withMatchTable(launch: (matchTable: MatchTable) => void): void;
/** The same, with a second module the launch needs (loaded alongside, never before first paint). */
export function withMatchTable<T>(launch: (matchTable: MatchTable, loaded: T) => void, load: () => Promise<T>): void;
export function withMatchTable<T>(launch: (matchTable: MatchTable, loaded?: T) => void, load?: () => Promise<T>) {
  Promise.all([loadMatchTables(), load?.()]).then(([{ matchTable }, loaded]) => launch(matchTable, loaded), launchLoadFailed);
}

/** A launch whose code didn't load: a new deploy reloads the page; otherwise a paper note says what to try. */
export function launchLoadFailed() {
  if (reloadForNewVersion()) return;
  const message = navigator.onLine ? "Try opening the bout again." : "Reconnect or download this mode in Play settings.";
  window.dispatchEvent(new CustomEvent(PAPER_FU_TOAST_EVENT, { detail: { kind: "warning", title: "The mat couldn't open", message } }));
}
