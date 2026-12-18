// Whether this device may offer a new career its first pack (content/packs.json boosterRules.firstPack): only for a
// career it can write to (not a read-only copy from a newer version) whose collection is in use (not Open Dojo, not
// "everything unlocked"), the same places the Pack Counter, Lost & Found, the foil draw and the shop can spend.
import { collectionActive, economy, type CareerSnapshot, type CareerState } from "../career/career.ts";

type Offer = (state: CareerState | null | undefined) => { seriesId: string; grantId: string } | null;

/** The first-pack offer for this career snapshot, or null where nothing may be spent or the engine offers none. */
export function firstPackOfferFor(snapshot: CareerSnapshot, offerOf: Offer = economy.firstPackOffer) {
  if (snapshot.status !== "career" || !collectionActive(snapshot)) return null;
  return offerOf(snapshot.state);
}
