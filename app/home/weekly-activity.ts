// This week's Weekly Incident as Home and Today show it: the Bulletin's incident (app/home/bulletin.ts) with its two
// fighters drawn from the illustrated roster, the same for every player in the same week.
import { bulletinFor } from "./bulletin.ts";
import { utcDay } from "../today/daily-bout.ts";
import { FIGHTER_CARDS } from "../cards/card-index.ts";
import { fighterIllustrationUrl } from "../mat/fighter-art.ts";
import { careerStore, matchIdFor } from "../career/career.ts";
import { finishedBout } from "../result/finished-bouts.ts";

const fighters = FIGHTER_CARDS.filter((card) => fighterIllustrationUrl(card));
export const poolRoster = fighters.map((fighter) => fighter.catalogId);

export function weeklyActivity(day = utcDay(), extras = { problems: 0, rivalries: 0 }) {
  const board = bulletinFor(day, { fighters: fighters.length, ...extras });
  return { board, fighters, you: fighters[board.fighterIndex], them: fighters[board.opponentIndex], id: `${board.incident.id}-${board.week}` };
}

export function filedIncident({ board, id, you, them }: ReturnType<typeof weeklyActivity>) {
  const bout = finishedBout("incident", id);
  if (bout) return { won: bout.winner === bout.human, merit: bout.pay?.merit };
  const matchId = matchIdFor({ mode: "quick-duel", seed: board.seed, fighters: [you.catalogId, them.catalogId] });
  const receipt = careerStore.get().state?.receipts.find((entry) => entry.matchId === matchId);
  return receipt ? { won: receipt.result === "win", merit: receipt.merit } : null;
}
