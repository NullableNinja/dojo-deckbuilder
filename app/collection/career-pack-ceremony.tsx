// An opened career pack's ceremony (app/collection/career-pack-opening.tsx opens and files the pack first). It reads
// every card's face and name from the collection shelf, so screens that only might open a pack load it lazily.
import { careerStore, economy, TICKET } from "../career/career";
import { collectionSeriesName, entryFor, imageFor, useCollectionFaces, CollectionCardArt } from "./collection-shelf";
import type { OpenedPack } from "./career-pack-opening";
import { PackCeremony } from "./pack-ceremony";

type CeremonyProps = { opened: OpenedPack; onKeepGoing?: () => void; onDone: () => void; returnFocus: () => HTMLElement | null };

/** The opened pack's ceremony, read from the career as it is now (the series' new count, the tickets left). */
export function CareerPackCeremony({ opened, onKeepGoing, onDone, returnFocus }: CeremonyProps) {
  const faces = useCollectionFaces();
  const state = careerStore.get().state;
  const live = state ? economy.seriesStatus(state).find((entry) => entry.id === opened.seriesId) : null;
  const source = economy.boosters.find((pack) => pack.id === opened.seriesId);
  if (!live || !source) return null;
  return <PackCeremony key={opened.serial}
    source={{ id: source.id, kind: "booster", name: collectionSeriesName(source.name), tagline: source.tagline, catalogIds: source.cards.map((card) => card.catalogId), look: live.look }}
    cards={opened.keys.map(entryFor)} packNumber={opened.serial} mode="career"
    remaining={live.total - live.owned} progress={{ owned: live.owned, total: live.total }}
    tickets={state?.wallet[TICKET] ?? 0} foils={opened.foils} plan={opened.plan} completion={opened.completion}
    imageUrlFor={(card) => imageFor(card.catalogId)}
    artFor={(card) => imageFor(card.catalogId)}
    faceFor={(card) => faces ? <CollectionCardArt cardKey={card.catalogId} faces={faces} size="md" /> : null}
    onKeepGoing={onKeepGoing} onDone={onDone} returnFocus={returnFocus} />;
}

export default CareerPackCeremony;
