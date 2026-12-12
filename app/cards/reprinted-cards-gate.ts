// Whether this device may owe the one-time "Your cards were reprinted" note (app/cards/reprinted-cards.tsx), read without
// loading the renamed-card list or the career: the career store kept the pre-migration save here, and the note has not
// been read. Home's shell imports only this; the note's module and its data load when it can be owed.
import { saveStorage } from "../platform/save-store.ts";

import { saveKey } from "../platform/save-manifest.ts";
const BEFORE_ONE_COLLECTION_KEY = saveKey("paper-fu-career-v1-before-one-collection");
const SEEN_KEY = saveKey("paper-fu-reprints-seen-v1");

export function reprintNoteMayBeOwed(storage: Pick<Storage, "getItem"> | null = saveStorage): boolean {
  try {
    if (!storage?.getItem(BEFORE_ONE_COLLECTION_KEY)) return false;
    const seen = storage.getItem(SEEN_KEY);
    return !seen || !(JSON.parse(seen) as { seen?: boolean })?.seen;
  } catch { return false; }
}
