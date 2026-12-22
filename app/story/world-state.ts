// The browser's view of the World Changes (framework §1.3): the Saga save's world part, read through the one reader
// (engine/world-flags.mjs). Modes outside Story Mode import this, never the Saga or the story engine.
import { worldAllows, worldFlags, worldState, worldVariant } from "../../engine/world-flags.mjs";
import { saveStorage } from "../platform/save-store.ts";
import { softFailure } from "../platform/soft-failure.ts";

import { saveKey } from "../platform/save-manifest.ts";
/** The Saga's save record (engine/story/saga.mjs SAGA_KEY). */
const SAGA_RECORD = saveKey("paper-fu-story-saga-v1");

const stored = () => saveStorage.getItem(SAGA_RECORD);

/** The world flags the story has set so far on this device. */
export const currentWorldFlags = (): Set<string> => worldFlags(stored());

/** The variant a World Change gave a location's look, or null. */
export const currentWorldVariant = (location: string): string | null => worldVariant(stored(), location);

/** The Bulletins pinned on the Department Bulletin until read. */
export const pinnedBulletins = () => { const world = worldState(stored()); return world.bulletins.filter((bulletin: { id: string }) => world.pinned.includes(bulletin.id)); };

/** Whether content gated on the world (`requires: { worldFlag }`) may show with these flags. */
export const allowedByWorld = (requires: unknown, flags: Set<string> = currentWorldFlags()) => worldAllows(requires as never, flags);

/** A pinned Bulletin, once read on the Department Bulletin: it stays in the Saga's World changes list, unpinned (a write of the Saga's record). */
export function markBulletinRead(id: string) {
  try {
    const saga = JSON.parse(stored() ?? "null");
    if (!saga?.world?.pinned?.includes(id)) return;
    saga.world.pinned = saga.world.pinned.filter((entry: string) => entry !== id);
    saga.revision = (Number(saga.revision) || 0) + 1;
    saveStorage.setItem(SAGA_RECORD, JSON.stringify(saga));
  } catch (error) { softFailure("saga-bulletin-read", error); /* storage blocked or the save unreadable: it stays pinned */ }
}
