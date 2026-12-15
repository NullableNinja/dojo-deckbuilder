// The Card Forge's practice match (app/forge/card-forge-page.tsx): your fighter (picked or random) against a random
// opponent on the shared mat, with the forged cards on the table and shuffled into your deck.
import cardsJson from "../data/cards.json";
import { specOf, type ForgeDesign } from "./card-forge";
import { matchTable } from "../result/match-edition";
import { newSeed } from "../mat/engine-session";
import { launch } from "../play/launch";
import { designRulesHash } from "./forge-ledger";

export const FIGHTERS = (cardsJson as unknown as { cards: { catalogId: string; name: string; cardType: string }[] }).cards.filter((card) => card.cardType === "Character");

/** The test bench's table: the Forge's printing with the forged cards on it. */
const forgeTestTable = (specs: ReturnType<typeof specOf>[]) => matchTable("forge", { tempo: true, locations: true, balancedMarket: true, houseRules: [] as string[], customCards: specs });

/** A practice match on the mat: your fighter (picked or random) against a random opponent, the forged cards shuffled in. */
export function launchForgeMatch(designs: ForgeDesign[], copies: number, fighterId: string) {
  const specs = designs.map((design, index) => specOf(design, index + 1));
  const opponents = FIGHTERS.filter((card) => card.catalogId !== fighterId);
  const opponentId = opponents[Math.floor(Math.random() * opponents.length)].catalogId;
  launch({
    mode: "quick-duel", fighterId, opponentId, seed: newSeed(), difficulty: "certified",
    // Dealt in the printing the edition policy names for the Forge (the Second Printing) with the forged cards on the
    // table, each played as its effect program (engine/custom-cards.mjs); they go into your deck and the opening hand is
    // redealt.
    table: forgeTestTable(specs),
    position: { seats: [{ deck: specs.flatMap((spec) => Array.from({ length: copies }, () => spec.catalogId)), redeal: true }] },
    event: { kind: "forge", id: "test" },
  });
}

/** The same card rules and fighters give the same two-turn opening every time. */
export function launchForgeDraftTrial(design: ForgeDesign, fighterId: string) {
  const spec = specOf(design, 1);
  const deckCard = spec.catalogId;
  const opponentId = FIGHTERS.find((fighter) => fighter.catalogId !== fighterId)?.catalogId;
  if (!opponentId) return;
  launch({
    mode: "quick-duel", fighterId, opponentId, seed: Number.parseInt(designRulesHash(design), 36) || 1, difficulty: "certified",
    table: forgeTestTable([spec]),
    position: { seats: [{ hand: [deckCard, deckCard] }] },
    auto: { offer: false },
    event: { kind: "forge-draft", id: "tryout", practice: true, context: { title: "Forge draft tryout", badge: "Practice only", facts: [{ label: "Try for two turns", value: design.name }] } },
  });
}
