// A fighter's rank title where the player's fighter appears in a match (the mat's fighter panel, the Face-off):
// docs/design/fighter-ranks-study.md, "Where a rank title shows". Only the player's seat wears one (the seat upgrades
// play for, app/forge/workshop-table.ts), and only once the fighter holds a rank; read from the Workshop record and the
// career, never from an ID.
import { useMemo } from "react";
import { useCareer } from "../career/use-career";
import { paidUpgrades, rankAt } from "./workshop";
import { useWorkshop } from "./workshop-store";

/** The seat a player's own matches seat them in, as the Workshop's fairness rule names it. */
const PLAYER_SEAT = 0;

/** The rank title the fighter on `seat` wears, or null (another seat, or no rank yet). Counts only paid levels. */
export function useFighterRank(seat: number, fighterId: string | undefined): string | null {
  const workshop = useWorkshop();
  const { state } = useCareer();
  // Paid upgrades walk the whole career; the mat re-renders on every tap, the workshop and career rarely change.
  const level = useMemo(() => paidUpgrades(workshop, state).tracks[fighterId ?? ""]?.level ?? 0, [workshop, state, fighterId]);
  return seat === PLAYER_SEAT && fighterId && rankAt(level).id !== "unranked" ? rankAt(level).title : null;
}
