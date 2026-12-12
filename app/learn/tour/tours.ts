// Every guided tour, checked once when the module loads (app/learn/tour/tour-script.ts). Settings lists them from here, so a
// new tour (the Forge's, docs/spotlight-tutorial-plan.md Part 6) is one more file in content/tours and one line below
// (plus its starter in app/learn/tour/tour-starters.ts). A tour whose match deals one printing (the first match) has a file per
// printing under the same id, so a player's progress, its starter and its mode carry across the switch; the one in force
// is the printing the edition policy deals Orientation Day.
import firstMatchJson from "../../../content/tours/first-match.json" with { type: "json" };
import firstMatchSecondPrintingJson from "../../../content/tours/first-match-second-printing.json" with { type: "json" };
import forgeFirstCardJson from "../../../content/tours/forge-first-card.json" with { type: "json" };
import { EDITION_POLICY, editionFor, type EditionPolicy } from "../../play/edition-policy.ts";
import { parseTour, type Tour } from "./tour-script.ts";

/** Every tour file, in every printing. */
export const ALL_TOURS: readonly Tour[] = [
  parseTour(firstMatchJson),
  parseTour(firstMatchSecondPrintingJson),
  parseTour(forgeFirstCardJson),
];

/** The printing a tour's match deals, or null for a tour with no match of its own. */
const tourEdition = (tour: Tour): string | null => (tour.extra.match as { edition?: string } | undefined)?.edition ?? null;

/** The tours in force under a policy: a printing-bound tour only while the policy deals Orientation Day that printing. */
export const toursUnder = (policy: EditionPolicy): readonly Tour[] => ALL_TOURS.filter((tour) => tourEdition(tour) === null || tourEdition(tour) === editionFor("orientation", undefined, policy));

export const TOURS: readonly Tour[] = toursUnder(EDITION_POLICY);

export const tourById = (id: string): Tour | null => TOURS.find((tour) => tour.id === id) ?? null;

/** The first-match tour (Orientation Day) in force. */
export const FIRST_MATCH_TOUR = tourById("first-match")!;
