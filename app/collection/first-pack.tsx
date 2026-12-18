// A new career's first pack (content/packs.json boosterRules.firstPack): offered on Orientation Day's result, opened
// with a Booster Ticket the career already holds, once per career, in the Pack Counter's own ceremony; and on Home's pack
// chip, which loads FirstPackOpener only when tapped, so Home's first paint carries none of the ceremony. The engine and
// app/collection/first-pack-offer.ts decide whether it is on offer; this only opens it and shows it.
import { useEffect, useRef, useState } from "react";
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
  const offer = eligible ? firstPackOfferFor(career, { oriented: true }) : null;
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

/**
 * Opens the first pack as soon as it mounts and shows its ceremony until Done (Home's pack chip lazy-loads it on tap).
 * `onClosed` runs when the ceremony closes, or at once when there is nothing to open (the offer was used elsewhere).
 */
export function FirstPackOpener({ returnFocus, onClosed }: { returnFocus: () => HTMLElement | null; onClosed: () => void }) {
  const career = useCareer();
  const { opened, open, close } = usePackOpening();
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    loadCollectionFaces().catch((error) => softFailure("first-pack-faces-preload", error));
    const offer = firstPackOfferFor(career, { oriented: true });
    if (!offer || !open(offer.seriesId, { grantId: offer.grantId })) onClosed();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return opened ? <CareerPackCeremony opened={opened} onDone={() => { close(); onClosed(); }} returnFocus={returnFocus} /> : null;
}
