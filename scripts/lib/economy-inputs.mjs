// The career economy's inputs, read from the repository's files, for scripts and tests (the browser imports the same
// files itself: app/career/career.ts). Only the shared fighters come from the First Printing's card file; the collectible
// cards, the Boss Profiles, the booster series and the one-collection migration's lists are the Second Printing's.
import { readFileSync } from "node:fs";
import { createEconomy, economyCards } from "../../engine/economy/collection.mjs";

const ROOT = new URL("../../", import.meta.url);
const read = (path) => JSON.parse(readFileSync(new URL(path, ROOT), "utf8"));
const EDITION = "content/editions/second-printing/";

/** { packs, cards, stamps, options }: createEconomy(packs, cards, stamps, options) builds the economy the app runs. */
export function loadEconomyInputs() {
  const packs = read("content/packs.json");
  const cards = economyCards(packs, {
    fighters: read("app/data/cards.json").cards,
    printed: read(`${EDITION}runtime.json`).cards,
    collectible: read(`${EDITION}collectible.json`).cards,
  });
  const options = { secondPrintingSeries: read(`${EDITION}series.json`), migration: read(`${EDITION}migration.json`), reprints: read(`${EDITION}reprints.json`) };
  return { packs, cards, stamps: read("content/card-stamps.json"), options };
}

/** The economy from the repository's files; `packs` and `stamps` may be replaced (a retuned track, no stamps). */
export function loadEconomy({ packs, stamps } = {}) {
  const inputs = loadEconomyInputs();
  return createEconomy(packs ?? inputs.packs, inputs.cards, stamps === undefined ? inputs.stamps : stamps, inputs.options);
}
