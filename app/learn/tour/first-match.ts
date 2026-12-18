// The first match's table, read from the tour file (content/tours/first-match.json, its match block): Sensei Ducktape
// against the Orientation model of the Crash Test Dummy on a seeded table whose draws a position stacks. The engine plays
// all of it; nothing here decides an outcome. Orientation Day (app/learn/orientation.ts) launches exactly this match.
import type { EngineCard } from "../../mat/clash-engine.ts";
import type { SessionSetup, TableOptions } from "../../mat/engine-session.ts";
import type { Edition } from "../../play/editions.ts";
import { plainFighterCard } from "../../mat/plain-fighter.ts";
import { FIRST_MATCH_TOUR } from "./tours.ts";
import type { Tour } from "./tour-script.ts";

export type FirstMatch = {
  edition: Edition;
  fighterId: string;
  seed: number;
  difficulty: string;
  table: TableOptions & { houseRules: string[] };
  /** `cutout` names the opponent's picture folder in app/assets/fighters/, for screens that show who Orientation fights (Home's lead). */
  opponent: { catalogId: string; name: string; cutout: string; flavor: string; hp: number; stats: Record<string, string> };
  position: NonNullable<SessionSetup["position"]>;
  /** The numbers the tour's copy promises; tests/learn/first-match-tour.test.mjs plays the match and checks each one. */
  expect: { firstHit: number; wildSwing: number; firstAscendFocus: number; takeTheHit: number; blocked: number };
};

/** A first-match tour's table (each printing's tour file carries its own). */
export const matchOf = (tour: Tour): FirstMatch => tour.extra.match as FirstMatch;

/** The first match in force: the printing the edition policy deals Orientation Day (app/learn/tour/tours.ts). */
export const FIRST_MATCH = matchOf(FIRST_MATCH_TOUR);

/** The Orientation Dummy: plain stats, no powers, never in the catalog. */
export const orientationDummy = (match: FirstMatch = FIRST_MATCH): EngineCard => plainFighterCard({ ...match.opponent, lineage: "Orientation Day" });

/** The opponent's HP is the Dummy's own, set on the position so the HUD shows it from the first bell. */
export function firstMatchPosition(match: FirstMatch = FIRST_MATCH): NonNullable<SessionSetup["position"]> {
  const [mine = {}, theirs = {}] = match.position.seats ?? [];
  return { ...match.position, seats: [mine, { ...theirs, maxHp: match.opponent.hp, hp: match.opponent.hp }] };
}
