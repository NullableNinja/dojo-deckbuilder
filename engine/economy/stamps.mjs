/**
 * Card stamps in the economy (content/card-stamps.json, engine/economy/card-stamps.mjs): what a paid match stamps, and
 * the foil-order progress a retuned track converts into Foil Sheets. Part of createEconomy (collection.mjs); every
 * function here reads the economy context `e`.
 */
import { recordPlays, stampsOf } from "./card-stamps.mjs";
import { ownedFoils } from "./packs.mjs";

/**
 * The cards played in a match that pays climb their ladders; a Gold Seal files that card's foil printing. A match played
 * without its player stamps nothing. Returns the career's usage after it (unchanged when nothing climbed), the rungs
 * earned, and the foils the Gold Seals file (none the career already holds).
 */
export function stampPlays(e, state, { played, won, unattended }) {
  const { ladder } = e;
  const stamped = ladder && played && !unattended ? recordPlays(state.usage ?? {}, played, won, ladder) : { usage: state.usage, earned: [] };
  const goldFoils = stamped.earned.filter((entry) => entry.unlocks === "foil").map((entry) => entry.key).filter((key) => !(state.foils ?? []).includes(key));
  return { usage: stamped.usage, earned: stamped.earned, goldFoils };
}

/**
 * Foil-order progress a retuned track converts (levelTrack.previousRevisions[].foilOrderConversion): cards stamped to the
 * cheap order price, in completed series, not yet foil, one Foil Sheet per `cardsPerSheet` of them. Every finished
 * series counts, a retired First Printing booster included (its cards by their plain IDs). Needs the stamp ladder.
 */
export function foilOrderSheets(e, state, conversion) {
  const { boosters, ladder, packIds, retired, seriesStatus } = e;
  const foils = ownedFoils(state);
  const complete = new Set(seriesStatus(state).filter((series) => series.complete).map((series) => series.id));
  const seriesIds = [...retired.map((entry) => [entry.id, entry.ids]), ...boosters.map((pack) => [pack.id, packIds(pack)])];
  const progressed = seriesIds.filter(([id]) => complete.has(id)).flatMap(([, ids]) => ids)
    .filter((key) => !foils.has(key) && stampsOf(state.usage?.[key], ladder).some((rung) => rung.id === conversion.stampedFrom)).length;
  return Math.ceil(progressed / Math.max(1, conversion.cardsPerSheet ?? 1));
}

/** The functions here that read the economy context, for createEconomy to bind. */
export const stampsOps = { stampPlays, foilOrderSheets };
