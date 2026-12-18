// The first pack (content/packs.json boosterRules.firstPack, docs/design/monetisation-readiness-2026-12.md §1 option A):
// a new career may open one pack with a ticket it already holds before the Pack Counter opens. The offer is data, ships
// off, is once per career through claimedGrants, and spends an ordinary Booster Ticket: no new currency, no new pay.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { loadEconomy } from "../../scripts/lib/economy-inputs.mjs";
import { firstPackOfferFor } from "../../app/collection/first-pack-offer.ts";

const packs = JSON.parse(readFileSync(new URL("../../content/packs.json", import.meta.url), "utf8"));
const withFirstPack = (enabled) => ({ ...packs, boosterRules: { ...packs.boosterRules, firstPack: { ...packs.boosterRules.firstPack, enabled } } });
const on = loadEconomy({ packs: withFirstPack(true) });
const off = loadEconomy();
const fresh = (economy, rngSeed = 7) => economy.newCareer({ profileId: `profile-${rngSeed}`, createdAt: "2026-12-18T09:00:00Z", rngSeed });

test("the first pack ships off: the data names it, and with it off no career is offered one", () => {
  assert.equal(packs.boosterRules.firstPack.enabled, false, "shipped off; turning it on is this one line");
  assert.match(packs.boosterRules.firstPack.grantId, /^[a-z-]+$/);
  assert.equal(off.firstPackOffer(fresh(off)), null);
});

test("with it on, a new career holding a ticket is offered one pack from a series it can open", () => {
  const state = fresh(on);
  assert.ok((state.wallet["booster-ticket"] ?? 0) >= 1, "Level 1 already pays a ticket");
  const offer = on.firstPackOffer(state);
  assert.ok(offer, "offered");
  assert.equal(on.boosterBlocker(state, offer.seriesId), null, "an ordinary pack of an open series");
  assert.equal(offer.grantId, packs.boosterRules.firstPack.grantId);
});

test("opening it spends one ordinary ticket, files the cards and claims the offer for good", () => {
  const state = fresh(on);
  const offer = on.firstPackOffer(state);
  const opened = on.openBooster(state, offer.seriesId, "2026-12-18T09:05:00Z", { grantId: offer.grantId });
  assert.equal(opened.error, null);
  assert.equal(opened.state.wallet["booster-ticket"], state.wallet["booster-ticket"] - 1, "one ticket, the usual price");
  assert.ok(opened.cards.length > 0 && opened.cards.every((card) => on.ownedCards(opened.state).has(card)));
  assert.ok(opened.state.claimedGrants.includes(offer.grantId), "claimed in the career, which every device merges");
  assert.equal(opened.state.merit, state.merit, "no Merit: a pack is not a reward");
  assert.equal(on.firstPackOffer(opened.state), null, "offered once");
  assert.equal(on.openBooster(opened.state, offer.seriesId, null, { grantId: offer.grantId }).error, "claimed", "and refused if asked again");
});

test("a career that has opened any pack, or has no ticket, is not offered one", () => {
  const state = fresh(on);
  const series = on.firstPackOffer(state).seriesId;
  const plain = on.openBooster(state, series).state;
  assert.equal(on.firstPackOffer(plain), null, "it is the first pack only");
  assert.equal(on.firstPackOffer({ ...state, wallet: { ...state.wallet, "booster-ticket": 0 } }), null, "no ticket, no offer");
});

test("a merged career keeps the claim: a second device's copy cannot be offered it again", () => {
  const state = fresh(on);
  const offer = on.firstPackOffer(state);
  const opened = on.openBooster(state, offer.seriesId, null, { grantId: offer.grantId }).state;
  const merged = on.mergeCareers(fresh(on), opened);
  assert.equal(on.firstPackOffer(merged), null);
});

test("nothing is offered where nothing may be spent: Open Dojo, a read-only copy, or no career in use", () => {
  const state = fresh(on);
  assert.equal(on.firstPackOffer({ ...state, openDojo: true }), null, "the engine refuses under Open Dojo, like the Pack Counter");
  const snapshot = (status, over = {}) => ({ status, state: { ...state, ...over }, restoredFromBackup: false });
  const past = { oriented: true, offerOf: on.firstPackOffer };
  assert.ok(firstPackOfferFor(snapshot("career"), past), "a career this device can write to");
  assert.equal(firstPackOfferFor(snapshot("read-only"), past), null, "a copy from a newer version");
  assert.equal(firstPackOfferFor(snapshot("career", { openDojo: true }), past), null, "Open Dojo");
  assert.equal(firstPackOfferFor({ status: "everything", state: null, restoredFromBackup: false }, past), null, "everything unlocked");
});

test("the first pack rewards the first fight: nothing is offered before the player is past Orientation Day", () => {
  const snapshot = { status: "career", state: fresh(on), restoredFromBackup: false };
  assert.equal(firstPackOfferFor(snapshot, { oriented: false, offerOf: on.firstPackOffer }), null, "before Orientation (not fought, not skipped)");
  assert.ok(firstPackOfferFor(snapshot, { oriented: true, offerOf: on.firstPackOffer }), "after it was fought, or skipped with I know the drill");
});

test("only the Pack Counter's early gate asks about the first pack, so no other gate prefetches its opener", () => {
  const gate = readFileSync(new URL("../../app/play/mode-gate.tsx", import.meta.url), "utf8");
  assert.match(gate, /const packCounterGate = access\.mode\.id === modeOfRoute\(\{ page: "collection", tab: "packs" \}\)\?\.id;/);
  assert.match(gate, /useFirstPackEntry\([^\n]*\{ enabled: packCounterGate \}\)/);
  const entry = readFileSync(new URL("../../app/collection/first-pack-entry.tsx", import.meta.url), "utf8");
  assert.match(entry, /const offered = enabled && /, "a disabled entry neither checks the offer nor prefetches");
});
