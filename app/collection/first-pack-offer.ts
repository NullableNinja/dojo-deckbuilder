// Whether this device may offer a new career its first pack (content/packs.json boosterRules.firstPack): only for a
// career it can write to (not a read-only copy from a newer version) whose collection is in use (not Open Dojo, not
// "everything unlocked"), the same places the Pack Counter, Lost & Found, the foil draw and the shop can spend, and only
// once the player is past Orientation Day.
import { collectionActive, economy, type CareerSnapshot, type CareerState } from "../career/career.ts";

type Offer = (state: CareerState | null | undefined) => { seriesId: string; grantId: string } | null;

/**
 * The first-pack offer for this career snapshot, or null where nothing may be spent or the engine offers none.
 * `oriented`: the player is past Orientation Day (fought it, or skipped it with "I know the drill"), since the first
 * pack rewards the first fight; Orientation's own result passes true.
 */
export function firstPackOfferFor(snapshot: CareerSnapshot, { oriented, offerOf = economy.firstPackOffer }: { oriented: boolean; offerOf?: Offer }) {
  if (!oriented || snapshot.status !== "career" || !collectionActive(snapshot)) return null;
  return offerOf(snapshot.state);
}
