// The player's own picture, in a record of its own (save manifest policy "account"): the cloud save carries it to
// the player's other devices; save files, #save/ links, transfer codes and QR codes never do.
// Written only when the player changes it, never on load. Validated on every read (app/platform/avatar-picture.ts).
import { useSyncExternalStore } from "react";
import { BUILT_IN, parsePicture, type AvatarPicture } from "./avatar-picture.ts";
import { onSaveChange, saveKey, saveStorage, showLive } from "./save-store.ts";

export const PICTURE_RECORD = "paper-fu-picture-v1";
const KEY = saveKey(PICTURE_RECORD);

/** The kept choice, without anything it no longer needs: only the field its own source uses survives. */
export function cleanPicture(picture: AvatarPicture): AvatarPicture {
  if (picture.source === "gravatar") return { source: "gravatar", gravatar: picture.gravatar };
  if (picture.source === "upload") return { source: "upload", upload: picture.upload };
  return { source: picture.source };
}

function read(): AvatarPicture {
  try { return parsePicture(JSON.parse(saveStorage.getItem(KEY) ?? "null")); } catch { /* storage blocked or the record unreadable: use the fallback */ return BUILT_IN; }
}

let current: AvatarPicture | null = null;
const listeners = new Set<() => void>();
const announce = () => { for (const listener of [...listeners]) listener(); };

export const pictureStore = {
  get: () => (current ??= read()),
  /** Keep a new choice. Switching away from Gravatar or an upload drops the hash or the picture with it. */
  set(next: AvatarPicture) {
    current = cleanPicture(parsePicture(next));
    // Back to the built-in avatar is stored like any other choice, never by removing the record: a sync never removes
    // a record, so a removal lost to the cloud's older picture on the next sync (decision 307).
    try { saveStorage.setItem(KEY, JSON.stringify(current)); } catch { /* storage blocked: kept for this visit */ }
    announce();
  },
  subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
};

// A cloud merge or a restore can change the record under us: read it again.
if (typeof window !== "undefined") { onSaveChange(({ name }) => { if (name === PICTURE_RECORD) { current = null; announce(); } }); showLive(PICTURE_RECORD); }

export const usePicture = () => useSyncExternalStore(pictureStore.subscribe, pictureStore.get, pictureStore.get);
