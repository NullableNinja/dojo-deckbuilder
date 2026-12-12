// A one-time offer put off for one visit. A page that sends the player somewhere for a named reason (the Forge's "Play a
// Quick Duel with it") asks the destination's one-time offer to wait, so the player lands where they asked to go: the
// first-match guided match is a seeded Orientation table that never deals the Forge Five, so offering it there would
// lead away from the card they just made. The offer is not filed: it is still due and shows on the next visit. Held in
// memory only, for this page load; the destination releases the hold when it closes.
const held = new Set<string>();

export const holdOffer = (tourId: string) => { held.add(tourId); };
export const offerHeld = (tourId: string) => held.has(tourId);
export const releaseOffer = (tourId: string) => { held.delete(tourId); };
