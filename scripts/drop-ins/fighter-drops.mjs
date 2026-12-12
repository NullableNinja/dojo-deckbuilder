// The dropped-in fighters and fighter errata the build lays over the base catalog (engine/content/fighter-import.mjs):
// read by npm run game:generate, game:check and the card-effect registry, so all three see the same roster.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { CHARACTER_ABILITIES } from "../../engine/effects/character-abilities.mjs";
import { dropInEntries } from "../../engine/content/drop-ins.mjs";
import { fighterAddedWeek, fighterIdOf, fighterPlayable } from "../../engine/content/fighter-import.mjs";
import { additionsDir, readKindFiles } from "./read.mjs";

/** The resolvers a fighter's ability may name: the ones the engine implements (engine/effects/character-abilities.mjs) and the
 * ones today's fighters already run on (content/card-effects/characters.json). */
const registry = JSON.parse(readFileSync(new URL("../../content/card-effects/characters.json", import.meta.url), "utf8"));
export const FIGHTER_RESOLVERS = new Set([...Object.keys(CHARACTER_ABILITIES), ...Object.values(registry.cards).flatMap((card) => card.effects.map((effect) => effect.resolver)).filter(Boolean)]);

/** The catalog IDs reserved for dropped-in fighters (content:check --assign writes it): fighter name ->
 * { catalogId, addedWeek }, the ISO week the ID was given (week-keyed draws deal the fighter from then on). */
export const fighterLedger = (dir = additionsDir()) => (existsSync(join(dir, "fighter-ids.json")) ? JSON.parse(readFileSync(join(dir, "fighter-ids.json"), "utf8")) : {});

/** { fighters: the playable dropped-in fighters with their IDs, errata: every errata entry }. */
export function fighterDrops(dir = additionsDir()) {
  const ledger = fighterLedger(dir);
  const fighters = dropInEntries(readKindFiles("fighters", dir).files)
    .map(({ path, entry }) => ({ path, fighter: entry, catalogId: fighterIdOf(entry, ledger), addedWeek: fighterAddedWeek(entry, ledger) }))
    .filter(({ fighter, catalogId }) => fighter?.card?.name && fighterPlayable(fighter, catalogId, FIGHTER_RESOLVERS));
  const errata = dropInEntries(readKindFiles("errata", dir).files).map(({ entry }) => entry).filter((entry) => typeof entry?.catalogId === "string" && entry.set && typeof entry.set === "object");
  return { fighters, errata };
}
