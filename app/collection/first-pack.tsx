// A new career's first pack (content/packs.json boosterRules.firstPack): offered on Orientation Day's result, opened
// with a Booster Ticket the career already holds, once per career, in the Pack Counter's own ceremony. The engine and
// app/collection/first-pack-offer.ts decide whether it is on offer; this only opens it and shows it.
import { useEffect, useState } from "react";
import { useCareer } from "../career/use-career";
import { softFailure } from "../platform/soft-failure";
import { loadCollectionFaces } from "./collection-shelf";
import { firstPackOfferFor } from "./first-pack-offer";
import { CareerPackCeremony, usePackOpening } from "./career-pack-opening";

/**
 * Whether the first pack is on offer here (`eligible`: the screen offers it), a way to open it, its ceremony, and how
 * many cards it filed once the ceremony has closed (null before), for the screen to announce.
 */
export function useFirstPack(eligible: boolean, returnFocus: () => HTMLElement | null) {
  const career = useCareer();
  const offer = eligible ? firstPackOfferFor(career) : null;
  const { opened, open, close } = usePackOpening();
  const [filed, setFiled] = useState<number | null>(null);
  // The faces load while the player reads the offer, so a quick tear never shows plain illustrations first.
  useEffect(() => { if (offer) loadCollectionFaces().catch((error) => softFailure("first-pack-faces-preload", error)); }, [Boolean(offer)]); // eslint-disable-line react-hooks/exhaustive-deps
  const done = () => { setFiled(opened?.keys.length ?? 0); close(); };
  return {
    offered: Boolean(offer),
    filed,
    open: () => { if (offer) open(offer.seriesId, { grantId: offer.grantId }); },
    ceremony: opened ? <CareerPackCeremony opened={opened} onDone={done} returnFocus={returnFocus} /> : null,
  };
}
