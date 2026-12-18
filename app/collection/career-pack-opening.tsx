// Opening a career's pack, shared by the Pack Counter (app/collection/pack-counter.tsx) and the
// first pack a new career opens from Orientation Day's result (content/packs.json boosterRules.firstPack). The pack is
// filed before the ceremony plays (app/career/career.ts), so the ceremony can never lose it; a refusal is a toast.
// The ceremony itself (app/collection/career-pack-ceremony.tsx) is a module of its own: it needs every card's face,
// so a screen that only might open a pack (the match result) loads it once a pack is open, never before.
import { useState } from "react";
import { careerStore, type CareerState, type PackRecord } from "../career/career";
import { noteOpening, openedFromPack, revealOfOpening, type OpenedPack } from "./pack-seen";
import { usePaperToast } from "../ui/paper-toast-context";

export type { OpenedPack };

/** Open a pack of a series (a `grantId` makes it once per career), then hold it for its ceremony until closed. */
export function usePackOpening() {
  const [opened, setOpened] = useState<OpenedPack | null>(null);
  const toast = usePaperToast();

  function open(seriesId: string, options: { grantId?: string | null } = {}) {
    const claimedBefore = careerStore.get().state?.claimedSeries ?? [];
    const result = careerStore.openBooster(seriesId, options);
    const after = careerStore.get().state;
    if (result.error || !after) {
      toast({ kind: "warning", eyebrow: "Pack Counter", title: "The pack stays sealed", message: result.error === "no-ticket" ? "You need a Booster Ticket." : "Try again in a moment.", duration: 3600 });
      return false;
    }
    noteOpening(after.profileId, after.packSerial);
    setOpened(revealOfOpening(after, seriesId, result.cards, result.foils, claimedBefore));
    return true;
  }

  /** The last pack's reveal again, from the career's record: nothing is filed. */
  const replay = (state: CareerState, pack: PackRecord) => setOpened(openedFromPack(state, pack));
  return { opened, open, replay, close: () => setOpened(null) };
}
