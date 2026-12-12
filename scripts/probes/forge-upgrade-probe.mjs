// Forge v5 upgrade probe: how much does each upgrade a Gold Star buys move the win rate? Each shipped upgrade
// is dealt exactly as the game deals it, as the `seatUpgrades` table option (engine/seat-upgrades.mjs) checked against
// content/fighter-upgrades.json; only the comparison rows that are not shipped (Second Wind healing 2, a cheaper card,
// placement without a refinement) use a game subclass. Same method as scripts/probes/commendation-probe.mjs: each seed is one
// Quick Duel between two fighters from the whole roster, the upgraded seat alternates by seed so the seat advantage
// cancels, every seed is played once without an upgrade and once per upgrade with the same bot in both seats, and the
// change is the paired difference on the same seeds with a 95% interval. Fast-tracked is measured only on seeds whose
// upgraded fighter has a Belt-gated ability. The results feed content/fighter-upgrades.json `measured`.
//   node scripts/probes/forge-upgrade-probe.mjs [matches=400] [printing=second] [difficulty=certified] [only=id,id]
// Nothing here names a card or a fighter: refined cards are seeded picks from each printing's Common Market Attacks
// and Defenses costing 3 or 4 Focus.
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData, SecondPrintingGame } from "../../engine/game.mjs";
import { difficultyPolicy } from "../../engine/bots/difficulty.mjs";
import { Rng } from "../../engine/rng.mjs";

const matches = Math.max(1, Number.parseInt(process.argv[2] ?? "400", 10) || 400);
// Only the Second Printing is measured.
if ((process.argv[3] ?? "second") !== "second") throw new Error(`Unknown printing ${process.argv[3]}: only "second" is measured`);
const printings = ["second"];
const policy = difficultyPolicy(process.argv[4] ?? "certified");
const MAX_STEPS = 60000;
const FAVOURITE_STREAM = 0x7e51ab;
const POWER = "Attack Power";
const GUARD = "Guard";
const only = process.argv[5] ? new Set(process.argv[5].split(",")) : null;
const SECOND_WIND_THRESHOLD = 0.5;

const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));

async function printingTable() {
  const base = await loadGameData();
  const pack = { cards: readJson("../../content/editions/second-printing/cards.json").cards, programs: readJson("../../content/editions/second-printing/effects.json").programs, statuses: readJson("../../content/editions/second-printing/statuses.json") };
  return { data: createSecondPrintingData(base, pack), GameClass: SecondPrintingGame };
}

/** Common Market cards of a kind costing 3 or 4 Focus that print the stat: the cards a player might refine. */
function favouritePool(data, subtype, stat) {
  const marketDecks = data.definition.economy.market.decks;
  return data.cards.filter((card) => marketDecks.includes(card.deck) && card.subtype === subtype && card.stats?.[stat] !== undefined && [3, 4].includes(Number(card.fpCost)) && (card.rarity ?? "Common") === "Common");
}

/** The commendation effect the rules file prints for an option (content/fighter-upgrades.json). */
const optionEffect = (rules, id) => rules.fighterCommendation.options.find((option) => option.id === id).effect;
const refinementOf = (rules, stat) => rules.cardRefinement.options.find((option) => option.stat === stat);

/**
 * The table option a seat's upgrade is delivered as (engine/seat-upgrades.mjs), so the probe measures exactly what the
 * game deals. Only the variants that are not shipped options (Second Wind healing 2, a cheaper card, placement without
 * a refinement) use a game subclass, for comparison.
 */
function upgradeTable(rules, seat, character, upgrade) {
  const commendations = upgrade.commendation ? [{ character: character.catalogId, effect: upgrade.commendation }] : [];
  const refinements = (upgrade.refinePower ?? []).map((catalogId) => ({ catalogId, stat: POWER, amount: refinementOf(rules, POWER).amount }))
    .concat((upgrade.refineGuard ?? []).map((catalogId) => ({ catalogId, stat: GUARD, amount: refinementOf(rules, GUARD).amount })));
  return commendations.length || refinements.length ? { seatUpgrades: [{ seat, commendations, refinements }] } : {};
}

/** A game class for the comparison variants that are not shipped options. */
function comparisonGame(Base, seat, upgrade) {
  const cheaper = new Set(upgrade.refinePrice ?? []);
  const placed = upgrade.placeOnly ?? [];
  return class extends Base {
    openingRowGuarantees() {
      return [...super.openingRowGuarantees(), ...placed.map((catalogId) => (card) => card.catalogId === catalogId)];
    }

    startTurn(player) {
      super.startTurn(player);
      if (!upgrade.secondWind || player.id !== seat || this.secondWindUsed || player.hp > player.maxHp * SECOND_WIND_THRESHOLD) return;
      this.secondWindUsed = true;
      player.hp = Math.min(player.maxHp, player.hp + upgrade.secondWind);
    }

    purchasePlan(player, card) {
      const plan = super.purchasePlan(player, card);
      return player.id === seat && cheaper.has(card?.catalogId) ? { ...plan, price: Math.max(0, plan.price - 1) } : plan;
    }
  };
}

const ALL_UPGRADES = [
  { id: "conditioning", label: "Conditioning: +1 max HP (shipped)", make: (rules) => ({ commendation: optionEffect(rules, "conditioning") }) },
  { id: "second-wind-2", label: "Second Wind as proposed: once per game, heal 2 at half HP or less (comparison)", make: () => ({ secondWind: 2 }) },
  { id: "second-wind", label: "Second Wind: once per game, heal 1 at half HP or less (shipped)", make: (rules) => ({ commendation: optionEffect(rules, "second-wind") }) },
  { id: "fast-tracked", label: "Fast-tracked: Green Belt ability from the first turn (shipped; fighters with one only)", needsBelt: true, make: (rules) => ({ commendation: optionEffect(rules, "fast-tracked") }) },
  { id: "refine-price", label: "One Market Attack 1 Focus cheaper for its owner, not placed (comparison)", make: (_rules, picks) => ({ refinePrice: picks.attacks.slice(0, 1) }) },
  { id: "placed-only", label: "One Market Attack placed in the opening row, not refined (control)", make: (_rules, picks) => ({ placeOnly: picks.attacks.slice(0, 1) }) },
  { id: "power", label: "One refined Market Attack (+1 Attack Power), placed in the opening row (shipped)", make: (_rules, picks) => ({ refinePower: picks.attacks.slice(0, 1) }) },
  { id: "guard", label: "One refined Market Defense (+1 Guard), placed in the opening row (shipped)", make: (_rules, picks) => ({ refineGuard: picks.defenses.slice(0, 1) }) },
  { id: "stacked", label: "Ceiling: Conditioning and the most refined Market Attacks one match carries (cardRefinement.maxPerMatch), placed", make: (rules, picks) => ({ commendation: optionEffect(rules, "conditioning"), refinePower: picks.attacks.slice(0, rules.cardRefinement.maxPerMatch) }) },
];
const UPGRADES = only ? ALL_UPGRADES.filter((upgrade) => only.has(upgrade.id)) : ALL_UPGRADES;

function play(GameClass, data, config) {
  try {
    const result = new GameClass(data, config).run({ policy, maxSteps: MAX_STEPS });
    return result.winner === 0 || result.winner === 1 ? result.winner : null;
  } catch {
    return null;
  }
}

function summarise(label, outcomes) {
  const both = outcomes.filter(({ base, variant }) => base !== null && variant !== null);
  const rate = (key) => both.filter((outcome) => outcome[key] === outcome.seat).length / both.length;
  const deltas = both.map(({ base, variant, seat }) => (variant === seat ? 1 : 0) - (base === seat ? 1 : 0));
  const mean = deltas.reduce((sum, value) => sum + value, 0) / deltas.length;
  const variance = deltas.reduce((sum, value) => sum + (value - mean) ** 2, 0) / Math.max(1, deltas.length - 1);
  return { upgrade: label, matches: both.length, baselineWinRate: rate("base"), upgradedWinRate: rate("variant"), change: mean, margin95: 1.96 * Math.sqrt(variance / deltas.length), flippedToWin: deltas.filter((d) => d > 0).length, flippedToLoss: deltas.filter((d) => d < 0).length };
}

/** Whether a fighter has a Belt-gated ability (an effect in the greenAbility resolver namespace), from its printed data. */
function hasBeltAbility(data, fighter) {
  const namespace = data.definition.progression.greenAbility?.resolverNamespace;
  const effects = data.cardEffectById.get(fighter.catalogId)?.effects ?? [];
  return Boolean(namespace) && effects.some((effect) => String(effect.resolver ?? "").startsWith(namespace));
}

async function probe(printing) {
  const { data, GameClass } = await printingTable();
  const rules = data.upgrades;
  const fighters = data.cards.filter((card) => card.cardType === "Character");
  const pools = { attacks: favouritePool(data, "Attack", POWER), defenses: favouritePool(data, "Defense", GUARD) };
  const outcomes = Object.fromEntries(UPGRADES.map((upgrade) => [upgrade.id, []]));
  for (let seed = 1; seed <= matches; seed += 1) {
    const characters = [fighters[seed % fighters.length], fighters[(seed * 7 + 3) % fighters.length]];
    const config = { seed, mode: "quick-duel", characters };
    const seat = seed % 2;
    const stream = new Rng((seed ^ FAVOURITE_STREAM) >>> 0 || 1);
    const picks = { attacks: stream.shuffle([...pools.attacks]).map((card) => card.catalogId), defenses: stream.shuffle([...pools.defenses]).map((card) => card.catalogId) };
    const base = play(GameClass, data, config);
    for (const upgrade of UPGRADES) {
      if (upgrade.needsBelt && !hasBeltAbility(data, characters[seat])) continue;
      const made = upgrade.make(rules, picks);
      const table = upgradeTable(rules, seat, characters[seat], made);
      const Variant = made.secondWind || made.refinePrice || made.placeOnly ? comparisonGame(GameClass, seat, made) : GameClass;
      outcomes[upgrade.id].push({ seat, base, variant: play(Variant, data, { ...config, table }) });
    }
  }
  return { printing, pool: `${pools.attacks.length} Attacks, ${pools.defenses.length} Defenses`, results: UPGRADES.map((upgrade) => summarise(upgrade.label, outcomes[upgrade.id])) };
}

const percent = (value) => `${(value * 100).toFixed(1)}%`;
const signed = (value) => `${value >= 0 ? "+" : "−"}${Math.abs(value * 100).toFixed(1)}`;
for (const printing of printings) {
  const started = Date.now();
  const report = await probe(printing);
  console.log(`\n${printing} printing: ${matches} seeds, refinable pool ${report.pool}, ${Math.round((Date.now() - started) / 1000)} s`);
  console.log("| Upgrade | Matches | Baseline | Upgraded | Change (points) | ±95% | Flipped to win / to loss |");
  console.log("|---|---|---|---|---|---|---|");
  for (const row of report.results) console.log(`| ${row.upgrade} | ${row.matches} | ${percent(row.baselineWinRate)} | ${percent(row.upgradedWinRate)} | ${signed(row.change)} | ${(row.margin95 * 100).toFixed(1)} | ${row.flippedToWin} / ${row.flippedToLoss} |`);
}
