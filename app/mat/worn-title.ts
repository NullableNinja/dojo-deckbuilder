// The player's worn title on the mat's HUD (app/collection/cosmetics.ts). Reading it walks the career's level and kata
// record in storage, and a tap changes neither, so it is worked out again only when the career or the outfit changes.
import { useMemo } from "react";
import { titleName, useEquipped } from "../collection/cosmetics";
import { careerStore, economy } from "../career/career";

export function useWornTitle() {
  const cosmetics = useEquipped();
  const careerState = careerStore.get().state;
  return useMemo(() => titleName(cosmetics, economy.trackPosition(careerState)), [cosmetics, careerState]);
}
