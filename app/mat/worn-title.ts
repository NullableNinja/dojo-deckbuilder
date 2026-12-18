// The title the player wears on the mat (the HUD's kicker under their agent name), from the outfit they equipped.
import { useMemo } from "react";
import { careerStore, economy } from "../career/career";
import { titleName, useEquipped } from "../collection/cosmetics";

/**
 * The worn title. It reads the career's level and the kata record from storage; the mat re-renders on every tap and
 * a tap changes neither, so it is worked out again only when the career or the outfit does.
 */
export function useWornTitle(): string {
  const cosmetics = useEquipped();
  const careerState = careerStore.get().state;
  return useMemo(() => titleName(cosmetics, economy.trackPosition(careerState)), [cosmetics, careerState]);
}
