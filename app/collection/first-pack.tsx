// A new career's first pack (content/packs.json boosterRules.firstPack): offered on Orientation Day's result, opened
// with a Booster Ticket the career already holds, once per career, in the Pack Counter's own ceremony. The engine
// decides whether it is on offer (economy.firstPackOffer); this only opens it and shows it.
import { economy } from "../career/career";
import { useCareer } from "../career/use-career";
import { CareerPackCeremony, usePackOpening } from "./career-pack-opening";

/** Whether the first pack is on offer here (`eligible`: the screen offers it), a way to open it, and its ceremony. */
export function useFirstPack(eligible: boolean, returnFocus: () => HTMLElement | null) {
  const career = useCareer();
  const offer = eligible ? economy.firstPackOffer(career.state) : null;
  const { opened, open, close } = usePackOpening();
  return {
    offered: Boolean(offer),
    open: () => { if (offer) open(offer.seriesId, { grantId: offer.grantId }); },
    ceremony: opened ? <CareerPackCeremony opened={opened} onDone={close} returnFocus={returnFocus} /> : null,
  };
}
