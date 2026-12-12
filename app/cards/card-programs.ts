// The Second Printing's effect programs (content/editions/second-printing/effects.json), loaded once on demand for
// the one-line effect a compact face prints (app/cards/card-summary.ts). The file is large, so it is fetched as its own
// chunk the first time a face asks, shared with the Card Library's Technique Breakdown. Until it arrives, a face
// shows its trigger label instead of the summary.
import { useSyncExternalStore } from "react";
import type { ProgramStep } from "./card-summary.ts";
import { softFailure } from "../platform/soft-failure.ts";

type Programs = Record<string, readonly ProgramStep[]>;
let programs: Programs | null = null;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function load() {
  loading ??= import("../../content/editions/second-printing/effects.json")
    .then((module) => { programs = (module.default as unknown as { programs: Programs }).programs; for (const listener of listeners) listener(); })
    .catch((error) => { softFailure("card-programs-load", error); loading = null; });
  return loading;
}
const subscribe = (listener: () => void) => { listeners.add(listener); void load(); return () => { listeners.delete(listener); }; };

/** A card's program by catalog ID, once the programs have loaded (undefined until then, or for a card without one). */
export function useCardProgram(catalogId: string | undefined): readonly ProgramStep[] | undefined {
  const all = useSyncExternalStore(subscribe, () => programs, () => null);
  return catalogId ? all?.[catalogId] : undefined;
}
