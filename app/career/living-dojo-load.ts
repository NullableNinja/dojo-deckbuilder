// Loads Living Dojo content on demand (LD-01): the small index ships with the Personnel page, each fighter's dossier
// is its own chunk fetched when the file is opened, and the investigation archive loads with its section.
// Missing or unreadable content resolves to null so the page can show a plain fallback instead of breaking.
import { useEffect, useState } from "react";
import index from "../data/living-dojo/index.json";
import type { CaseFile, Dossier, IndexEntry } from "./living-dojo";
import { softFailure } from "../platform/soft-failure.ts";

const dossiers = import.meta.glob<{ default: Dossier }>("../data/living-dojo/fighters/*.json");
const LIVING_INDEX = (index as { fighters: IndexEntry[] }).fighters;
export const livingEntry = (id: string) => LIVING_INDEX.find((entry) => entry.id === id) ?? null;
const SUPPORTED = 6;

const cache = new Map<string, Promise<Dossier | null>>();
export function loadDossier(id: string): Promise<Dossier | null> {
  if (!cache.has(id)) {
    const load = dossiers[`../data/living-dojo/fighters/${id}.json`];
    cache.set(id, load ? load().then((module) => module.default.schemaVersion === SUPPORTED ? module.default : null).catch((error) => { softFailure("living-dojo-dossier-load", error); return null; }) : Promise.resolve(null));
  }
  return cache.get(id)!;
}

let archive: Promise<{ caseFiles: CaseFile[]; supportingCast: { id: string; name: string; role: string; personality: string; sample: string }[] } | null> | null = null;
const loadArchive = () => archive ??= import("../data/living-dojo/archive.json").then((module) => module.default as never).catch((error) => { softFailure("living-dojo-archive-load", error); return null; });

/** A fighter's dossier: undefined while loading, null when there is none. */
export function useDossier(id: string | null): Dossier | null | undefined {
  const [state, setState] = useState<{ id: string | null; dossier: Dossier | null | undefined }>({ id, dossier: undefined });
  useEffect(() => {
    let live = true;
    if (!id) { setState({ id, dossier: null }); return; }
    setState({ id, dossier: undefined });
    loadDossier(id).then((dossier) => { if (live) setState({ id, dossier }); });
    return () => { live = false; };
  }, [id]);
  return state.id === id ? state.dossier : undefined;
}

export function useArchive() {
  const [value, setValue] = useState<Awaited<ReturnType<typeof loadArchive>> | undefined>(undefined);
  useEffect(() => { let live = true; loadArchive().then((data) => { if (live) setValue(data); }); return () => { live = false; }; }, []);
  return value;
}
