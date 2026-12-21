// Links between a paused match and the reference pages: leave the mat for search with the duel's position noted, then
// offer "Return to match" only while that same saved duel is still there.
import type { SavedSession } from "../mat/engine-session";
import { ENGINE_DUEL_STORAGE_KEY } from "../play/launch-queue";
import { defineRecord } from "../platform/save-record";
import { saveKey } from "../platform/save-manifest";
import { saveStorage, visitStorage } from "../platform/save-store";
import { navigate, RESUME_MATCH_ROUTE } from "../shell/routing";

const lookup = defineRecord<string>({ label: "reference setting",
  key: saveKey("paper-fu-reference-match"), version: 1, empty: () => "",
  parse: (value) => typeof value === "string" ? value : null,
});

function savedMatSignature() {
  try {
    const saved = JSON.parse(saveStorage.getItem(ENGINE_DUEL_STORAGE_KEY) ?? "null") as SavedSession | null;
    const setup = saved?.setup;
    return setup && Array.isArray(setup.fighters) ? `${setup.seed}:${setup.fighters.join(":")}` : "";
  } catch { return ""; }
}

/** The caller saved the position before leaving the mat. #play resumes the same saved duel. */
export function openMatchReference() {
  const signature = savedMatSignature();
  if (signature) lookup.write(signature, visitStorage);
  navigate({ page: "search" });
}

export function ReturnToMatch() {
  const signature = lookup.read(visitStorage);
  if (!signature || signature !== savedMatSignature()) return null;
  return <button type="button" className="button ghost" onClick={() => {
    lookup.clear(visitStorage);
    navigate(RESUME_MATCH_ROUTE);
  }}>Return to match</button>;
}

export function SearchAllReferences({ query }: { query: string }) {
  return <button type="button" className="button ghost" onClick={() => navigate({ page: "search", query: query.trim() || undefined })}>Search cards and rules</button>;
}
