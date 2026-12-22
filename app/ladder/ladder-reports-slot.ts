// The Ladder's reports (ladder-reports.tsx) for the run view, loaded on their own: fetched a moment after the run view
// is up, while its bouts play, then rendered straight from the loaded module. A lazy component suspends once even
// when its chunk is cached, and React holds that fallback for about 300 ms, so the run end and each bout's report
// would still open on a blank "Opening the report…" (owner-path pass #3). The lazy, retrying versions are used only
// until the module is in.
import { useEffect, useSyncExternalStore } from "react";
import { lazyWithRetry } from "../shell/lazy-with-retry";
import { softFailure } from "../platform/soft-failure.ts";

type ReportsModule = typeof import("./ladder-reports");

let loaded: ReportsModule | null = null;
const listeners = new Set<() => void>();
const loadReports = () => import("./ladder-reports").then((module) => {
  if (!loaded) { loaded = module; listeners.forEach((listener) => listener()); }
  return module;
});

const LAZY = {
  FiledBoutReport: lazyWithRetry(() => loadReports().then(({ FiledBoutReport }) => ({ default: FiledBoutReport }))),
  RunReport: lazyWithRetry(() => loadReports().then(({ RunReport }) => ({ default: RunReport }))),
};

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const loadedNow = () => loaded;

/**
 * The run view's report components: the loaded module's own once it is in (no suspense, no fallback), the lazy ones
 * before. Also starts the fetch 0.8 s after the run view mounts; a failed fetch only loses that head start (the lazy
 * load retries), and is reported.
 */
export function useReports(): Pick<ReportsModule, "FiledBoutReport" | "RunReport"> {
  const module = useSyncExternalStore(subscribe, loadedNow, loadedNow);
  useEffect(() => {
    if (loaded) return;
    const timer = window.setTimeout(() => { loadReports().catch((error) => softFailure("ladder reports prefetch", error)); }, 800);
    return () => window.clearTimeout(timer);
  }, []);
  return module ?? LAZY;
}
