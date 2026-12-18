// Opening a career's pack and its ceremony, shared by the Pack Counter (app/collection/pack-counter.tsx) and the
// first pack a new career opens from Orientation Day's result (content/packs.json boosterRules.firstPack). The pack is
// filed before the ceremony plays (app/career/career.ts), so the ceremony can never lose it; a refusal is a toast.
import { useState } from "react";
import { careerStore, economy, TICKET, type CareerState, type PackRecord } from "../career/career";
import { collectionSeriesName, entryFor, imageFor, useCollectionFaces, CollectionCardArt } from "./collection-shelf";
import { PackCeremony } from "./pack-ceremony";
import { noteOpening, noteSeen, openedFromPack, revealOfOpening, type OpenedPack } from "./pack-seen";
import { usePaperToast } from "../ui/paper-toast-context";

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

type CeremonyProps = { opened: OpenedPack; onKeepGoing?: () => void; onDone: () => void; onSeen?: () => void; returnFocus: () => HTMLElement | null };

/**
 * The opened pack's ceremony, read from the career as it is now (the series' new count, the tickets left). A reveal that
 * reaches its summary marks the pack seen, whichever screen opened it, so the Pack Counter never offers it again.
 */
export function CareerPackCeremony({ opened, onKeepGoing, onDone, onSeen, returnFocus }: CeremonyProps) {
  const faces = useCollectionFaces();
  const state = careerStore.get().state;
  const live = state ? economy.seriesStatus(state).find((entry) => entry.id === opened.seriesId) : null;
  const source = economy.boosters.find((pack) => pack.id === opened.seriesId);
  if (!state || !live || !source) return null;
  const seen = () => { noteSeen(state.profileId, opened.serial); onSeen?.(); };
  return <PackCeremony key={opened.serial}
    source={{ id: source.id, kind: "booster", name: collectionSeriesName(source.name), tagline: source.tagline, catalogIds: source.cards.map((card) => card.catalogId), look: live.look }}
    cards={opened.keys.map(entryFor)} packNumber={opened.serial} mode="career"
    remaining={live.total - live.owned} progress={{ owned: live.owned, total: live.total }}
    tickets={state.wallet[TICKET] ?? 0} foils={opened.foils} plan={opened.plan} completion={opened.completion}
    imageUrlFor={(card) => imageFor(card.catalogId)}
    artFor={(card) => imageFor(card.catalogId)}
    faceFor={(card) => faces ? <CollectionCardArt cardKey={card.catalogId} faces={faces} size="md" /> : null}
    onKeepGoing={onKeepGoing} onDone={onDone} onSeen={seen} returnFocus={returnFocus} />;
}
