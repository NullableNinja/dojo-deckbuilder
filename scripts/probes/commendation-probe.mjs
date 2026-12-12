// Field Commendation probe: how much does a small permanent fighter upgrade move the win rate? A measurement for
// docs/field-commendations-proposal.md, not a feature. Each seed is one Quick Duel between two fighters from the whole
// roster; one seat (alternating by seed, so the seat advantage cancels) is the "commended" fighter. Every seed is
// played once without an upgrade (the baseline) and once per upgrade, with the same bot in both seats, and the
// commended seat's win rate is compared with the baseline on the same seeds.
//   node scripts/probes/commendation-probe.mjs [matches=400] [printing=second] [difficulty=certified]
// Upgrades: +1 and +2 max HP; a signature card added to the starting deck (16 cards); the same card in place of one
// Bad Habit (15 cards); one starter Attack refined by +1 Attack Power (the first in the starter list); the Green Belt
// ability registered from the first turn (measured only on seeds whose commended fighter has one). The signature card
// is a seeded pick from the printing's Common Attacks, Defenses and Katas costing 3 or 4 Focus, the price band a
// "small" upgrade would print at. Nothing here names a card. 2,000 seeds take about 15 minutes per printing.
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
const SIGNATURE_STREAM = 0x5164a7;
const SIGNATURE_TYPES = new Set(["Attack", "Defense", "Kata"]);
const SIGNATURE_COSTS = new Set([3, 4]);

const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));

async function printingTable() {
  const base = await loadGameData();
  const pack = { cards: readJson("../../content/editions/second-printing/cards.json").cards, programs: readJson("../../content/editions/second-printing/effects.json").programs, statuses: readJson("../../content/editions/second-printing/statuses.json") };
  return { data: createSecondPrintingData(base, pack), GameClass: SecondPrintingGame };
}

/** The cards a signature card may be: Common (or unrated) Market Attacks, Defenses and Katas costing 3 or 4. */
function signaturePool(data) {
  const marketDecks = data.definition.economy.market.decks;
  return data.cards.filter((card) => marketDecks.includes(card.deck) && SIGNATURE_TYPES.has(card.subtype) && SIGNATURE_COSTS.has(Number(card.fpCost)) && (card.rarity ?? "Common") === "Common");
}

/** The starter deck with one copy of `catalogId` added, or swapped in for one copy of the deck's most numerous card. */
function starterWith(starterDeck, catalogId, replace) {
  const deck = starterDeck.map((entry) => ({ ...entry }));
  if (replace) deck.reduce((most, entry) => (entry.copies > most.copies ? entry : most)).copies -= 1;
  return [...deck.filter((entry) => entry.copies > 0), { catalogId, copies: 1 }];
}

/** Adds `amount` to `stat` on the player's copy of the first starter card that prints that stat. */
function refineStarter(game, player, { stat, amount }) {
  const starter = game.definition.starterDeck.map((entry) => game.data.byId.get(entry.catalogId)).find((card) => card?.stats?.[stat] !== undefined);
  const copy = [...player.hand, ...player.deck].find((card) => card.catalogId === starter?.catalogId);
  if (copy) copy.stats = { ...copy.stats, [stat]: String(Number(copy.stats[stat]) + amount) };
}

/** A game class whose `seat` gets the upgrade when its player is made; the other seat plays the printed fighter. */
function commendedGame(Base, seat, upgrade) {
  return class extends Base {
    characterAbilityUnlocked(player, resolver) {
      return (upgrade.greenFromStart && player.id === seat) || super.characterAbilityUnlocked(player, resolver);
    }

    makePlayer(id, character, strategy) {
      if (id !== seat) return super.makePlayer(id, character, strategy);
      const printed = this.definition;
      if (upgrade.card) this.definition = { ...printed, starterDeck: starterWith(printed.starterDeck, upgrade.card, upgrade.replace) };
      try {
        const player = super.makePlayer(id, character, strategy);
        player.hp += upgrade.hp ?? 0;
        player.maxHp += upgrade.hp ?? 0;
        if (upgrade.refine) refineStarter(this, player, upgrade.refine);
        return player;
      } finally {
        this.definition = printed;
      }
    }
  };
}

/** Whether the fighter in `seat` has a Belt-gated (Green) ability that the printed rules hold back. */
function hasGreenAbility(GameClass, data, config, seat) {
  const game = new GameClass(data, config);
  const namespace = game.definition.progression.greenAbility?.resolverNamespace;
  return Boolean(namespace) && [...game.characterEffectGroups(game.players[seat]).keys()].some((resolver) => resolver.startsWith(namespace));
}

const EVERY_FIGHTER = () => true;
const UPGRADES = [
  { id: "plus-1-hp", label: "+1 max HP", make: () => ({ hp: 1 }), applies: EVERY_FIGHTER },
  { id: "plus-2-hp", label: "+2 max HP (for scale)", make: () => ({ hp: 2 }), applies: EVERY_FIGHTER },
  { id: "signature-added", label: "Signature card added (16-card deck)", make: (card) => ({ card }), applies: EVERY_FIGHTER },
  { id: "signature-for-bad-habit", label: "Signature card in place of a Bad Habit", make: (card) => ({ card, replace: true }), applies: EVERY_FIGHTER },
  { id: "refined-starter", label: "One starter Attack refined, +1 Attack Power", make: () => ({ refine: { stat: "Attack Power", amount: 1 } }), applies: EVERY_FIGHTER },
  { id: "green-from-start", label: "Green Belt ability from the first turn", make: () => ({ greenFromStart: true }), applies: hasGreenAbility },
];

/** The winning seat, or null when the match did not finish. */
function play(GameClass, data, config) {
  try {
    const result = new GameClass(data, config).run({ policy, maxSteps: MAX_STEPS });
    return result.winner === 0 || result.winner === 1 ? result.winner : null;
  } catch {
    return null;
  }
}

/** Win rate of the commended seat and the paired change against the baseline, with a 95% interval on the change. */
function summarise(label, outcomes) {
  const both = outcomes.filter(({ base, variant }) => base !== null && variant !== null);
  const rate = (key) => both.filter((outcome) => outcome[key] === outcome.seat).length / both.length;
  const deltas = both.map(({ base, variant, seat }) => (variant === seat ? 1 : 0) - (base === seat ? 1 : 0));
  const mean = deltas.reduce((sum, value) => sum + value, 0) / deltas.length;
  const variance = deltas.reduce((sum, value) => sum + (value - mean) ** 2, 0) / Math.max(1, deltas.length - 1);
  const margin = 1.96 * Math.sqrt(variance / deltas.length);
  return { upgrade: label, matches: both.length, baselineWinRate: rate("base"), upgradedWinRate: rate("variant"), change: mean, margin95: margin, flippedToWin: deltas.filter((d) => d > 0).length, flippedToLoss: deltas.filter((d) => d < 0).length };
}

async function probe(printing) {
  const { data, GameClass } = await printingTable();
  const fighters = data.cards.filter((card) => card.cardType === "Character");
  const pool = signaturePool(data);
  const outcomes = Object.fromEntries(UPGRADES.map((upgrade) => [upgrade.id, []]));
  for (let seed = 1; seed <= matches; seed += 1) {
    const config = { seed, mode: "quick-duel", characters: [fighters[seed % fighters.length], fighters[(seed * 7 + 3) % fighters.length]] };
    const seat = seed % 2;
    const signature = new Rng((seed ^ SIGNATURE_STREAM) >>> 0 || 1).pick(pool).catalogId;
    const base = play(GameClass, data, config);
    for (const upgrade of UPGRADES) {
      if (upgrade.applies(GameClass, data, config, seat)) outcomes[upgrade.id].push({ seat, base, variant: play(commendedGame(GameClass, seat, upgrade.make(signature)), data, config) });
    }
  }
  return { printing, signaturePool: pool.length, results: UPGRADES.map((upgrade) => summarise(upgrade.label, outcomes[upgrade.id])) };
}

const percent = (value) => `${(value * 100).toFixed(1)}%`;
const signed = (value) => `${value >= 0 ? "+" : "−"}${Math.abs(value * 100).toFixed(1)}`;
for (const printing of printings) {
  const started = Date.now();
  const report = await probe(printing);
  console.log(`\n${printing} printing: ${matches} seeds, signature pool ${report.signaturePool} cards, ${Math.round((Date.now() - started) / 1000)} s`);
  console.log("| Upgrade | Matches | Baseline | Upgraded | Change (points) | ±95% | Flipped to win / to loss |");
  console.log("|---|---|---|---|---|---|---|");
  for (const row of report.results) console.log(`| ${row.upgrade} | ${row.matches} | ${percent(row.baselineWinRate)} | ${percent(row.upgradedWinRate)} | ${signed(row.change)} | ${(row.margin95 * 100).toFixed(1)} | ${row.flippedToWin} / ${row.flippedToLoss} |`);
}
