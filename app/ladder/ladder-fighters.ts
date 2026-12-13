// The Corporate Ladder page's shared lookups (app/ladder/ladder-page.tsx and its parts): the fighters by catalog ID,
// their portraits and short names, and the table every bout of a run is dealt on.
import cardsJson from "../data/cards.json";
import { artistUrl, fighterIllustrationUrl, type ArtCard } from "../cards/card-art";
import { fighterShortName } from "../play/fighter-roster";
import { matchTable } from "../result/match-edition";
import { runForgeFive, type FieldRun } from "./ladder-run";
import { gradeTable } from "../../engine/ladder/pay-grades.mjs";
import type { Reel } from "./ladder-bout";

export type LadderCard = { catalogId: string; name: string; cardType: string; stats?: Record<string, string> };
const CARDS = (cardsJson as unknown as { cards: LadderCard[] }).cards;
export const BY_ID = new Map(CARDS.map((card) => [card.catalogId, card]));
export const FIGHTERS = CARDS.filter((card) => card.cardType === "Character");

/** A bout's table: the run's own copy of the Forge Five joins its Market (app/forge/forge-five.ts). */
// Every bout is dealt in the printing the policy deals (the Second Printing, cut-over M12), a run started on the First
// Printing included. The printing is set before the Forge Five is added, so the Five sits out of the table (M7). A Pay
// Grade lays its house rules and table switches over it (engine/ladder/pay-grades.mjs).
export const TABLE = (run: FieldRun) => matchTable("field-test", gradeTable({ tempo: true, locations: false, balancedMarket: true, houseRules: [] as string[] }, run.payGrade), "quick-duel", runForgeFive(run));
export const portrait = (id: string) => { const card = BY_ID.get(id); return card ? fighterIllustrationUrl(card) ?? artistUrl(card) : undefined; };
export const shortName = fighterShortName;
export const reelFighter = (reel: Reel, side: 0 | 1) => ({ card: BY_ID.get(reel.ids[side]) as unknown as ArtCard, name: shortName(reel.ids[side]), maxHp: reel.maxHp[side] });
