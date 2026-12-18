// Pass-and-play saves (Fight a Friend on one device): the saved friendly match, and the visit marker that lets only
// the tab playing it resume it on the mat.
import type { SavedSession } from "../mat/engine-session.ts";
import { asObject, defineRecord } from "../platform/save-record.ts";
import { saveKey } from "../platform/save-manifest.ts";
import { tryRemove, tryWrite, visitStorage } from "../platform/save-store.ts";
import type { FriendMeta } from "./friend-duel.ts";
import type { LaunchRequest } from "./launch-queue.ts";

export type HotseatMatch = { saved: SavedSession; meta: FriendMeta; viewSeat: number };

export const hotseatRecord = defineRecord<HotseatMatch | null>({
  key: saveKey("paper-fu-hotseat-v1"), version: 1, empty: () => null,
  parse(value) {
    const match = asObject(value), meta = asObject(match?.meta), saved = asObject(match?.saved);
    const setup = asObject(saved?.setup), event = asObject(setup?.event);
    if (!meta || meta.kind !== "hotseat" || typeof meta.id !== "string" || !meta.id
      || !Array.isArray(meta.names) || meta.names.length !== 2 || !meta.names.every((name) => typeof name === "string")
      || !Array.isArray(meta.orders) || meta.orders.length !== 2 || !meta.orders.every((order) => order === "ask")) return null;
    if (!saved || (saved.format !== 1 && saved.format !== 2) || !Array.isArray(saved.decisions)
      || !setup || setup.mode !== "quick-duel" || !Number.isInteger(setup.seed) || typeof setup.rulesVersion !== "string"
      || !Array.isArray(setup.fighters) || setup.fighters.length !== 2 || !setup.fighters.every((fighter) => typeof fighter === "string")
      || !Array.isArray(setup.humanSeats) || setup.humanSeats.length !== 2 || !setup.humanSeats.includes(0) || !setup.humanSeats.includes(1)
      || event?.kind !== "hotseat" || event.id !== meta.id || (match?.viewSeat !== 0 && match?.viewSeat !== 1)) return null;
    return value as HotseatMatch;
  },
});

const visitKey = saveKey("paper-fu-hotseat-on-mat-v1");

/** Recheck authorization after Play has loaded. An older queued resume cannot adopt a newer tape. */
export function matchesHotseatOpening(stored: HotseatMatch | null, saved: SavedSession, expectedId?: string | null) {
  return (stored?.meta.id ?? null) === (expectedId ?? null)
    && (stored?.meta.id !== saved.setup.event?.id || JSON.stringify(stored?.saved) === JSON.stringify(saved));
}

export function markHotseatOnMat(id: string) {
  tryWrite(visitStorage, visitKey, id); // Friends still offers the saved match.
}

export function leaveHotseatMat(id?: string) {
  if (id === undefined || visitStorage.getItem(visitKey) === id) tryRemove(visitStorage, visitKey);
}

export function friendLaunch({ saved, meta, viewSeat }: HotseatMatch, hotseatExpectedId?: string | null): LaunchRequest {
  const [fighterId, opponentId] = saved.setup.fighters;
  return {
    mode: "quick-duel", fighterId, opponentId, seed: saved.setup.seed, table: saved.setup.table ?? {},
    difficulty: "certified", event: saved.setup.event ?? { kind: meta.kind }, restore: saved, viewSeat, friends: meta, hotseatExpectedId,
  };
}

/** Only a reload of the tab playing this friendly resumes it instead of the ordinary mat. */
export function resumeHotseatOnMat() {
  const id = visitStorage.getItem(visitKey);
  if (!id) return null;
  const match = hotseatRecord.read();
  return match?.meta.id === id ? friendLaunch(match, id) : null;
}
