// The worn title on the mat. The mat re-renders on every tap; the title reads the career's level and kata record
// from storage, and a tap changes neither, so it is worked out again only when the career or the outfit does.
import { useMemo } from "react";
import { careerStore, economy } from "../career/career";
import { titleName, useEquipped } from "../collection/cosmetics";

export function useWornTitle() {
  const cosmetics = useEquipped();
  const careerState = careerStore.get().state;
  return useMemo(() => titleName(cosmetics, economy.trackPosition(careerState)), [cosmetics, careerState]);
}
