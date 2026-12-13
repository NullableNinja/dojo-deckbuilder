// The shell's view of what is open today (app/today/open-tasks.ts): read after first paint, again whenever the app
// comes back to the foreground or the address changes, and once a minute (midnight deals a new day).
import { useCallback, useEffect, useMemo, useState } from "react";
import { placeById, type Place } from "../shell/site-navigation";
import { openTasks, tasksByKey, type OpenTask, type TaskFacts } from "./open-tasks.ts";
import { softFailure } from "../platform/soft-failure.ts";

/** The keys a place's tasks also count under: its parent place, its Thumb Tab (`tab:<owner>`) and its Desk drawer. */
export function placeKeys(placeId: string): string[] {
  const place = placeById(placeId);
  if (!place) return [];
  const parent = place.parent ? placeById(place.parent) : null;
  const drawer = place.drawer ?? parent?.drawer;
  return [...(parent ? [parent.id] : []), `tab:${place.owner}`, ...(drawer ? [`drawer:${drawer}`] : [])];
}

export type OpenTaskView = { tasks: OpenTask[]; at: (key: string) => OpenTask[] };

/** Open tasks for this player; `reachable(placeId)` hides work in places that are still sealed. */
export function useOpenTasks(reachable: (placeId: string) => boolean): OpenTaskView {
  const [facts, setFacts] = useState<TaskFacts | null>(null);
  useEffect(() => {
    let live = true;
    const read = () => { import("./open-tasks-facts").then(({ readTaskFacts }) => { if (live) setFacts(readTaskFacts()); }).catch((error) => softFailure("open-tasks", error)); };
    const onVisible = () => { if (document.visibilityState === "visible") read(); };
    read();
    const timer = window.setInterval(read, 60_000);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("hashchange", read);
    window.addEventListener("storage", read);
    return () => { live = false; window.clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); window.removeEventListener("hashchange", read); window.removeEventListener("storage", read); };
  }, []);
  return useMemo(() => {
    const tasks = facts ? openTasks(facts, reachable) : [];
    const byKey = tasksByKey(tasks, placeKeys);
    return { tasks, at: (key: string) => byKey.get(key) ?? [] };
  }, [facts, reachable]);
}

/** The shell's dots: work in places the shell does not seal (`sealOf`, app/shell/companion-app.tsx). */
export function useShellOpenTasks(sealOf: (place: Place) => unknown): OpenTaskView {
  const reachable = useCallback((placeId: string) => { const place = placeById(placeId); return Boolean(place && !sealOf(place)); }, [sealOf]);
  return useOpenTasks(reachable);
}
