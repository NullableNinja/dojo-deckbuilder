/**
 * Packs and the collection: what a career owns, its series and roster, boosters, Foil Sheets, the reveal, the
 * collection score and a table's card pool. Part of createEconomy (collection.mjs): a function that takes `e` reads the
 * economy context the facade built; the rest are pure.
 */
import { Rng } from "../rng.mjs";
import { TICKET, WALLET_REWARDS, addWallet, alreadyPaid, bookReceipt, bookWallet, milestoneSource, sortedUnique, withGrants } from "./wallet.mjs";

const ZONES = ["High", "Mid", "Low"];
/** Each teaser's test, by the reveal rules' `when` vocabulary. `before` is what the profile owned before this pack. */
const TEASER_TESTS = {
  foil: (key, { foils }) => foils.has(key),
  "completes-series": (key, { completesSeries, lastKey }) => completesSeries && key === lastKey,
  "first-of-subtype-in-collection": (key, { before, cards, subtypeOf }) => {
    const subtype = subtypeOf(key);
    if (!subtype || [...before].some((owned) => subtypeOf(owned) === subtype)) return false;
    return cards.find((other) => subtypeOf(other) === subtype) === key;
  },
};
const cardZones = (card) => (String(card.zone ?? "").trim() === "Any" ? ZONES : String(card.zone ?? "").split(/,\s*/).filter((zone) => ZONES.includes(zone)));

// ---- Ownership ----------------------------------------------------------------------------
/** Every collectible card the profile owns: every-profile packs and opened cards (booster pulls, migrated twins). */
export function ownedCards(e, state) {
  const { cardsById, collectibleIds, everyProfile, packIds, unlockEverything } = e;
  if (unlockEverything) return new Set(collectibleIds);
  return new Set([...everyProfile.flatMap(packIds), ...state.opened.filter((id) => cardsById.has(id))]);
}

/**
 * Every series' standing for a career: each retired First Printing booster first (closed: never unlocked, complete
 * only for a career that collected it before the switch, counted from the plain IDs it opened), then each booster series.
 */
export function seriesStatus(e, state, owned = e.ownedCards(state)) {
  const { boosters, cardsPerPack, foilRules, levelOf, packById, packIds, retired, seriesLevel, seriesRewards, unlockEverything } = e;
  const level = levelOf(state);
  const foils = new Set(state.foils ?? []);
  const standing = (ids, holds) => {
    const have = ids.filter(holds).length;
    const foiled = ids.filter((id) => foils.has(id)).length;
    return { foils: foiled, gilded: Boolean(foilRules) && ids.length > 0 && foiled === ids.length, owned: have, total: ids.length, complete: have === ids.length };
  };
  const paid = (rewards) => ({ rewards, completionReward: rewards.find((reward) => reward.kind === "unlock-character") ?? null });
  const open = boosters.map((pack) => ({
    id: pack.id, name: pack.name, edition: pack.edition ?? "first-printing", ...standing(packIds(pack), (id) => owned.has(id)),
    unlockLevel: seriesLevel.get(pack.id) ?? null, unlocked: unlockEverything || (seriesLevel.has(pack.id) && level >= seriesLevel.get(pack.id)),
    ...paid(seriesRewards(pack)), cardsPerPack: pack.boosterRules?.cardsPerPack ?? cardsPerPack, look: pack.look ?? null,
  }));
  const opened = new Set(state.opened ?? []);
  const closed = retired.map((entry) => ({
    id: entry.id, name: entry.name, edition: "first-printing", retired: true, successor: entry.successor, ...standing(entry.ids, (id) => opened.has(id)),
    unlockLevel: null, unlocked: false, ...paid(seriesRewards(packById.get(entry.successor))), cardsPerPack, look: null,
  }));
  return [...closed, ...open];
}

export function unlockedRoster(e, state, owned = e.ownedCards(state)) {
  const { bosses, cards, characters, levelOf, rosterSource, seriesStatus, unlockEverything } = e;
  const all = (deck) => cards.filter((card) => card.deck === deck).map((card) => card.catalogId);
  if (unlockEverything) return { characters: new Set(all(characters.deck)), bosses: new Set(all(bosses.deck)) };
  const level = levelOf(state);
  // A claimed series was completed once: when its list later grows (the retired kits' cards joined three series in
  // M12), the fighter it unlocked stays unlocked while the career collects the new cards.
  const completed = new Set([...seriesStatus(state, owned).filter((series) => series.complete).map((series) => series.id), ...(state.claimedSeries ?? [])]);
  // Fighters and Bosses a career held under an earlier track stay unlocked (a retuned table never takes one away).
  const kept = new Set(state.keptRoster ?? []);
  const unlocked = (catalogId) => {
    const source = rosterSource.get(catalogId);
    return kept.has(catalogId) || source?.kind === "starting" || (source?.kind === "level" && level >= source.level) || (source?.kind === "series" && source.anyOf.some((id) => completed.has(id)));
  };
  return { characters: new Set(all(characters.deck).filter(unlocked)), bosses: new Set(all(bosses.deck).filter(unlocked)) };
}

/** The Clearance Level that clears a printing for play, or null when it needs no clearing. */
export function editionUnlockLevel(e, edition) {
  const { editionLevel } = e;
  return editionLevel.get(edition) ?? null;
}

/** Whether this profile has cleared a printing for play. Derived from Merit, so a career past the level has it at once. */
export function editionUnlocked(e, state, edition) {
  const { editionLevel, levelOf, unlockEverything } = e;
  if (unlockEverything || !editionLevel.has(edition)) return true;
  return levelOf(state) >= editionLevel.get(edition);
}

/**
 * The Forge Five slots this profile has opened: one for each "forge-slot" reward at or below its Clearance Level
 * (every one when everything is unlocked). Derived from Merit, like a cleared printing. No profile (null): Level 1's.
 */
export function forgeSlotsOpen(e, state) {
  const { forgeSlotLevels, levelOf, unlockEverything } = e;
  if (unlockEverything) return forgeSlotLevels.length;
  const level = levelOf(state);
  return forgeSlotLevels.filter((opensAt) => opensAt <= level).length;
}

/** How a card, Character or Boss is obtained, for sealed envelopes and the Dossier. */
export function unlockSource(e, catalogId) {
  const { packById, packOfCard, rosterSource, seriesLevel } = e;
  const roster = rosterSource.get(catalogId);
  if (roster?.kind === "series") { const { anyOf: _either, ...source } = roster; return { ...source, seriesName: packById.get(roster.series)?.name ?? roster.series }; }
  if (roster) return roster;
  const pack = packOfCard.get(catalogId);
  if (!pack) return { kind: "standard" };
  if (pack.kind === "booster") return { kind: "booster", series: pack.id, seriesName: pack.name, level: seriesLevel.get(pack.id) ?? null };
  return { kind: pack.grant === "every-profile" ? "every-profile" : "starter-kit", pack: pack.id, packName: pack.name };
}

export function collectionComplete(e, state) {
  const { boosterIds, ownedCards } = e;
  const owned = ownedCards(state);
  return boosterIds.every((id) => owned.has(id));
}

// ---- Foils ----------------------------------------------------------------------------------
/** Cards this profile holds in foil (a foil copy is owned on top of the plain one). */
export function ownedFoils(state) {
  return new Set(state.foils ?? []);
}

/** Every booster card is held in foil (always true when the packs have no foil rules). */
export function foilsComplete(e, state) {
  const { boosterIds, foilRules } = e;
  if (!foilRules) return true;
  const foils = ownedFoils(state);
  return boosterIds.every((id) => foils.has(id));
}

/** Done collecting: every booster card owned. Tickets then turn into Merit (foils come from Foil Sheets, not tickets). */
export function nothingLeftToCollect(e, state) {
  const { collectionComplete } = e;
  return collectionComplete(state);
}

/**
 * Pay the one-time part of every completed series' rewards (wallet kinds such as Foil Sheets) and record the series in
 * `claimedSeries`, so a reload, an import or a merge never pays it again. Fighters, Gold Stars and titles are derived
 * from completion itself and need no claim.
 */
export function claimSeries(e, state) {
  const { seriesStatus } = e;
  const claimed = new Set(state.claimedSeries ?? []);
  const fresh = seriesStatus(state).filter((series) => series.complete && !claimed.has(series.id));
  if (!fresh.length) return { state, claimed: [] };
  // Each series' rewards go to that series' own source, so two copies that finish it merge to it once (wallet.mjs).
  let next = bookWallet(state);
  for (const series of fresh) {
    let wallet = next.wallet;
    for (const reward of series.rewards) if (WALLET_REWARDS.has(reward.kind)) wallet = addWallet(wallet, reward.kind, reward.count ?? 1);
    next = bookWallet({ ...next, wallet, claimedSeries: sortedUnique([...(next.claimedSeries ?? []), series.id]) }, milestoneSource(`series:${series.id}`));
  }
  return { state: next, claimed: fresh.map((series) => ({ series: series.id, rewards: series.rewards })) };
}

// ---- Boosters -----------------------------------------------------------------------------
/** The Rng for pack number `serial` of a profile: same seed and serial, same pack. */
export function packRng(seed, serial) {
  const rng = new Rng(((Number(seed) >>> 0) ^ Math.imul(serial + 1, 0x9e3779b1)) >>> 0 || 1);
  for (let warm = 0; warm < 4; warm += 1) rng.next();
  return rng;
}

/** Why a series cannot be opened right now, or null when it can. */
export function boosterBlocker(e, state, seriesId) {
  const { seriesStatus } = e;
  const series = seriesStatus(state).find((entry) => entry.id === seriesId);
  if (!series) return "unknown-series";
  if (!series.unlocked) return "locked";
  if (series.complete) return "complete";
  if ((state.wallet[TICKET] ?? 0) < 1) return "no-ticket";
  return null;
}

/**
 * A pack's (or foil draw's) own receipt id: the career's seed, the pack's kind, series and serial, and the cards it
 * holds. Two offline copies of one career roll the same pack from (seed, serial), so they book its ticket (or sheet)
 * under the same receipt source and a merge charges it once (SP-1). Anything else is a different pack with its own
 * charge: another career's pack at the same serial, or a copy that rolled other cards because it owned other cards.
 */
export const packReceiptId = (state, entry) => `pack:${state.rngSeed}:${entry.kind ?? "booster"}:${entry.series}:${entry.serial}:${entry.cards.join(",")}`;

/** `after` is `before` with one pack opened: the pack's wallet spend booked to the pack's own receipt source. */
const bookPackSpend = (before, after, entry) => bookReceipt(before, after, packReceiptId(before, entry), entry.at);

/**
 * Spend one Booster Ticket on a series. The pack holds only cards the profile does not own,
 * at most cardsPerPack of them (a series' last pack holds what is left), rolled from
 * (profile seed, pack serial), and is saved into the state before anyone sees it. With a `grantId` (the first pack's)
 * the opening is once per career: the id joins `claimedGrants`, which every device's copy merges.
 */
export function openBooster(e, state, seriesId, at = null, { grantId = null } = {}) {
  const { boosterBlocker, cardsPerPack, foilRules, ownedCards, packById, packIds, settle } = e;
  if (grantId && alreadyPaid(state, grantId)) return { state, cards: [], error: "claimed" };
  const blocker = boosterBlocker(state, seriesId);
  if (blocker) return { state, cards: [], error: blocker };
  const owned = ownedCards(state);
  const series = packIds(packById.get(seriesId));
  const sealed = series.filter((id) => !owned.has(id));
  const rng = packRng(state.rngSeed, state.packSerial);
  // A series' own boosterRules (content/editions/second-printing/series.json) override packs.json's for its packs.
  const own = packById.get(seriesId).boosterRules ?? {};
  const drawn = new Set(rng.shuffle([...sealed]).slice(0, own.cardsPerPack ?? cardsPerPack));
  const pack = series.filter((id) => drawn.has(id));
  // Foil rolls come after the shuffle from the same pack seed, so a pack's cards never depend on foils.
  const foilChance = own.foil?.chance ?? foilRules?.chance;
  // Every card is rolled, so the draws stay the same; a card already held in foil is not filed or shown again.
  const held = ownedFoils(state);
  const foils = foilRules ? pack.filter(() => rng.next() < foilChance).filter((id) => !held.has(id)) : [];
  const serial = state.packSerial + 1;
  const entry = { serial, series: seriesId, cards: pack, ...(foils.length ? { foils } : {}), at };
  const opened = { ...state, packSerial: serial, opened: [...state.opened, ...pack], ...(foils.length ? { foils: [...(state.foils ?? []), ...foils] } : {}), wallet: addWallet(state.wallet, TICKET, -1), packHistory: [...state.packHistory, entry], ...(grantId ? { claimedGrants: withGrants(state, [grantId]) } : {}) };
  const settled = settle(bookPackSpend(state, opened, entry));
  return { state: settled.state, cards: pack, foils, error: null, report: settled.report };
}

// ---- Foil Sheets: one sheet draws one foil (content/packs.json boosterRules.foil.draw) ---------
// On one collection (cut-over M11) a card is foiled as its Second Printing twin, so a key that has one is not drawn.
export function hasTwin(e, key) {
  const { cardsById, keyPrefix } = e;
  return !key.startsWith(keyPrefix) && cardsById.has(`${keyPrefix}${key}`);
}

/** Every collectible card of both printings this career does not hold in foil yet: the one pool foils are drawn from. */
export function foilPool(e, state) {
  const { collectibleIds, hasTwin } = e;
  const foils = ownedFoils(state);
  return collectibleIds.filter((key) => !foils.has(key) && !(state.collectionMigration && hasTwin(key)));
}

/** How likely each card is to be drawn: more for cards the career owns, more again for cards it has played. */
export function foilWeight(e, state, owned, key) {
  const { foilDraw } = e;
  const weights = foilDraw?.weights ?? {};
  return (weights.base ?? 1) + (owned.has(key) ? weights.owned ?? 0 : 0) + ((state.usage?.[key]?.plays ?? 0) > 0 ? weights.played ?? 0 : 0);
}

/** Why a foil cannot be drawn right now, or null when it can. */
export function foilDrawBlocker(e, state) {
  const { foilCurrency, foilDraw, foilPool } = e;
  if (!foilDraw) return "no-foils";
  if ((state.wallet[foilCurrency] ?? 0) < (foilDraw.cost ?? 1)) return "no-sheet";
  if (!foilPool(state).length) return "all-foil";
  return null;
}

/**
 * Spend a Foil Sheet on one foil: a card from the whole catalog not yet held in foil, weighted toward the cards the
 * career owns or has played, rolled from (profile seed, pack serial) so it is never a repeat and the same save always
 * draws the same card. Recorded in the pack history so merges keep it.
 */
export function drawFoil(e, state, at = null) {
  const { foilCurrency, foilDraw, foilDrawBlocker, foilPool, foilWeight, ownedCards, packOfCard, settle } = e;
  const blocker = foilDrawBlocker(state);
  if (blocker) return { state, cards: [], foils: [], error: blocker };
  const owned = ownedCards(state);
  const pool = foilPool(state);
  const weights = pool.map((key) => foilWeight(state, owned, key));
  let roll = packRng(state.rngSeed, state.packSerial).next() * weights.reduce((sum, weight) => sum + weight, 0);
  // The clamp covers a roll no weight spends (every weight 0, or float rounding at the top): the pool's first card.
  const key = pool[Math.max(0, weights.findIndex((weight) => (roll -= weight) < 0))];
  const serial = state.packSerial + 1;
  const entry = { serial, series: packOfCard.get(key)?.id ?? "catalog", cards: [key], foils: [key], kind: "foil-draw", at };
  const next = { ...state, packSerial: serial, foils: [...(state.foils ?? []), key], wallet: addWallet(state.wallet, foilCurrency, -(foilDraw.cost ?? 1)), packHistory: [...state.packHistory, entry] };
  const settled = settle(bookPackSpend(state, next, entry));
  return { state: settled.state, cards: [key], foils: [key], error: null, report: settled.report };
}

/**
 * The first pack (packs.json boosterRules.firstPack): a career that has never opened a pack may open one with a ticket
 * it already holds, before the Pack Counter opens. Returns the series to open and the grant id that makes it once per
 * career, or null (switched off, Open Dojo on, already claimed, a pack already opened, or nothing it can open).
 */
export function firstPackOffer(e, state) {
  const { boosterBlocker, firstPackRules, seriesStatus } = e;
  if (!firstPackRules?.enabled || !state || state.openDojo || state.packHistory.length || alreadyPaid(state, firstPackRules.grantId)) return null;
  const series = seriesStatus(state).find((entry) => entry.unlocked && !entry.complete);
  return series && !boosterBlocker(state, series.id) ? { seriesId: series.id, grantId: firstPackRules.grantId } : null;
}

/** What a Booster Ticket does now: open a pack, wait for the next series, or file as Merit. */
export function ticketUse(e, state) {
  const { nothingLeftToCollect, seriesStatus } = e;
  if (nothingLeftToCollect(state)) return "merit";
  return seriesStatus(state).some((entry) => entry.unlocked && !entry.complete) ? "packs" : "wait";
}

/** Foils held against every booster card, and how many of the series still collected are gilded. */
export function foilTally(e, state) {
  const { boosterIds, seriesStatus } = e;
  const series = seriesStatus(state).filter((entry) => !entry.retired);
  return { held: boosterIds.filter((id) => ownedFoils(state).has(id)).length, total: boosterIds.length, gilded: series.filter((entry) => entry.gilded).length, series: series.length };
}

/**
 * File one card outside a booster (the Card of the Day, Lost & Found): any collectible card the profile does not
 * own yet. No ticket is spent; the card joins the collection like an opened one and may complete a series. With a
 * `grantId` (Lost & Found's `lost-and-found:<day>`) the claim is once per career: the id joins `claimedGrants`, which
 * every device's copy merges, so a second install or a cleared device record cannot claim it again.
 */
export function claimCard(e, state, catalogId, { grantId = null } = {}) {
  const { collectibleSet, ownedCards, settle } = e;
  if (grantId && alreadyPaid(state, grantId)) return { state, cards: [], error: "claimed" };
  if (!collectibleSet.has(catalogId)) return { state, cards: [], error: "not-collectible" };
  if (ownedCards(state).has(catalogId)) return { state, cards: [], error: "owned" };
  const opened = { ...state, opened: [...state.opened, catalogId] };
  const settled = settle(grantId ? { ...opened, claimedGrants: withGrants(state, [grantId]) } : opened);
  return { state: settled.state, cards: [catalogId], error: null, report: settled.report };
}

// ---- The reveal (packs.json boosterRules.reveal) ----------------------------------------------
export function subtypeOf(e, key) {
  const { cardsById } = e;
  return cardsById.get(key)?.subtype ?? null;
}

/**
 * How an opened pack is revealed: every card face down, plain cards first and teased cards last (ties in the pack's
 * catalog order), at most `maxTeased` teased by the rules' order. Pure: the same state and pack always reveal the same
 * way. `state` is the career after the pack was filed; `pack` is { series, cards, foils }.
 */
export function revealPlan(e, state, pack) {
  const { ownedCards, revealRules, seriesStatus, subtypeOf } = e;
  const cards = pack.cards ?? [];
  const owned = ownedCards(state);
  const context = {
    cards, subtypeOf, foils: new Set(pack.foils ?? []), lastKey: cards[cards.length - 1],
    before: new Set([...owned].filter((key) => !cards.includes(key))),
    completesSeries: Boolean(pack.series) && seriesStatus(state, owned).find((series) => series.id === pack.series)?.complete === true,
  };
  const teaserFor = (key) => revealRules.teasers.find((teaser) => TEASER_TESTS[teaser.when]?.(key, context)) ?? null;
  const rank = (teaser) => revealRules.teasers.indexOf(teaser);
  const candidates = cards.map((key, index) => ({ key, index, teaser: teaserFor(key) }));
  const chosen = new Set(candidates.filter((entry) => entry.teaser).sort((left, right) => rank(left.teaser) - rank(right.teaser) || left.index - right.index).slice(0, revealRules.maxTeased).map((entry) => entry.key));
  const order = candidates.map((entry) => ({ key: entry.key, index: entry.index, teaser: chosen.has(entry.key) ? entry.teaser : null }))
    .sort((left, right) => Number(Boolean(left.teaser)) - Number(Boolean(right.teaser)) || left.index - right.index)
    .map(({ key, teaser }) => ({ key, teaser }));
  return { order, completesSeries: context.completesSeries, flipMs: revealRules.flipMs ?? {} };
}

// ---- The collection score (packs.json collectionScore) ---------------------------------------
/** One personal number from data: points per card, foil, completed and gilded series, and fighter cleared for duty. */
export function collectionScore(e, state) {
  const { ownedCards, packs, seriesStatus, unlockedRoster } = e;
  const weights = packs.collectionScore ?? {};
  const series = seriesStatus(state);
  const parts = {
    card: ownedCards(state).size,
    foil: ownedFoils(state).size,
    seriesComplete: series.filter((entry) => entry.complete).length,
    seriesGilded: series.filter((entry) => entry.gilded).length,
    fighter: unlockedRoster(state).characters.size,
  };
  const total = Object.entries(parts).reduce((sum, [part, count]) => sum + count * (weights[part] ?? 0), 0);
  return { total, parts };
}

// ---- Tables -------------------------------------------------------------------------------
/** What one profile brings to a table: its owned collectible cards and unlocked Boss Profiles. */
export function manifest(e, state) {
  const { ownedCards, unlockedRoster } = e;
  const owned = ownedCards(state);
  return { cards: [...owned].sort(), bosses: [...unlockedRoster(state, owned).bosses].sort() };
}

/**
 * True when a set of cards meets packs.json minimumStarterPool (every subtype, every zone). A card's subtype is its
 * `subtype`, or its `designType` (a collectible card's family, collectible.json).
 */
export function poolIsPlayable(e, catalogIds) {
  const { cardsById, packs } = e;
  const minimum = packs.collection.minimumStarterPool;
  const pool = catalogIds.map((id) => cardsById.get(id)).filter(Boolean);
  const familyOf = (card) => card.subtype ?? card.designType;
  const count = (subtype) => pool.filter((card) => familyOf(card) === subtype).length;
  const zones = (subtype) => new Set(pool.filter((card) => familyOf(card) === subtype).flatMap(cardZones));
  return Object.entries(minimum.subtypes).every(([subtype, needed]) => count(subtype) >= needed)
    && minimum.attackZones.every((zone) => zones("Attack").has(zone))
    && minimum.defenseZones.every((zone) => zones("Defense").has(zone));
}

/**
 * The shared card pool for a table: the union of every seated human's manifest, sorted, so the
 * order players arrive in never matters. A pool too thin to play gets the every-profile packs
 * and the starting Bosses added, so every table can fill its Market, Combo and Location decks
 * and its Boss ladder. Null means the full catalog (Open Dojo, or unlockEverything).
 */
export function resolveMatchPool(e, manifests) {
  const { bosses, everyProfile, packIds, poolIsPlayable, unlockEverything } = e;
  if (unlockEverything || !manifests.length) return null;
  let pool = sortedUnique(manifests.flatMap((entry) => [...entry.cards, ...entry.bosses]));
  if (!poolIsPlayable(pool)) pool = sortedUnique([...pool, ...everyProfile.flatMap(packIds)]);
  return sortedUnique([...pool, ...bosses.starting.map((entry) => entry.catalogId)]);
}

/** The functions here that read the economy context, for createEconomy to bind. */
export const packsOps = { ownedCards, seriesStatus, unlockedRoster, editionUnlockLevel, editionUnlocked, forgeSlotsOpen, unlockSource, collectionComplete, foilsComplete, nothingLeftToCollect, claimSeries, boosterBlocker, openBooster, firstPackOffer, hasTwin, foilPool, foilWeight, foilDrawBlocker, drawFoil, ticketUse, foilTally, claimCard, subtypeOf, revealPlan, collectionScore, manifest, poolIsPlayable, resolveMatchPool };
