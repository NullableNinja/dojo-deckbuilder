// Shared pieces of the Collection page: the collected series, the cards of a series as faces or images, and the
// recently filed strip. The Pack Counter (app/collection/pack-counter.tsx) and the series binder (app/collection/series-binder.tsx) use them.
// One collection (cut-over M12): a card is filed under its collection key ("SP:" + catalog ID); keys of the retired
// cards an older career still holds are never shown.
import { useEffect, useState } from "react";
import { artistUrl } from "../cards/card-art";
import { CardFace, type FaceCard } from "../cards/card-face";
import type { Refined } from "../cards/card-face-model.ts";
import { economy, type SeriesStatus } from "../career/career";
import type { Edition } from "../play/editions";
import { serializeRoute, type SiteRoute } from "../shell/routing";
import type { CardEntry } from "../shell/search";
import secondPrintingCollectible from "../../content/editions/second-printing/collectible.json";
import placeholderArt from "../assets/art/card-placeholder-v2.webp";
import { softFailure } from "../platform/soft-failure.ts";

export const collectionSeriesName = (name: string) => name.replace(economy.packs.secondPrinting.nameSuffix, "");

/** The printing every series is collected in now (a series' `edition`); the retired boosters stay out of every screen. */
const COLLECTED: Edition = secondPrintingCollectible.edition as Edition;
const CARDS = new Map(secondPrintingCollectible.cards.map((card) => [card.catalogId, card]));
const BOOSTERS = new Map(economy.boosters.map((pack) => [pack.id, pack]));
const KEY_PREFIX = secondPrintingCollectible.keyPrefix;

/** The series the Collection shows: the ones collected now, never a retired booster. */
export const collectedSeries = (series: SeriesStatus[]) => series.filter((entry) => entry.edition === COLLECTED);

/** A collection key's catalog ID, name and picture. */
export const cardId = (key: string) => key.startsWith(KEY_PREFIX) ? key.slice(KEY_PREFIX.length) : key;
export const cardName = (key: string) => CARDS.get(key)?.name ?? key;
export const imageFor = (key: string) => artistUrl({ catalogId: cardId(key), edition: COLLECTED, name: cardName(key) }) ?? placeholderArt;
/** A card by collection key, in the shape the pack opening takes. */
export const entryFor = (key: string): CardEntry => ({ id: key, catalogId: key, name: cardName(key) } as CardEntry);
/** The keys of a booster series, in catalog order. */
export const seriesKeys = (seriesId: string) => BOOSTERS.get(seriesId)?.cards.map((entry) => entry.catalogId) ?? [];
/** Where a collection key opens in the Card Library. */
export const libraryRoute = (key: string): SiteRoute => ({ page: "cards", cardId: cardId(key) });

let facesLoad: Promise<Map<string, FaceCard>> | null = null;
/** Start (once) loading the cards' digital faces; a screen about to open a pack calls it early (the first pack's offer). */
export function loadCollectionFaces() {
  facesLoad ??= import("../../content/editions/second-printing/cards.json").then(({ default: catalog }) => new Map((catalog.cards as FaceCard[]).map((card) => [card.catalogId, card])));
  return facesLoad;
}

/** The cards' digital faces, loaded once the page needs them. */
export function useCollectionFaces() {
  const [faces, setFaces] = useState<Map<string, FaceCard>>();
  useEffect(() => {
    if (faces) return;
    let live = true;
    loadCollectionFaces().then((loaded) => { if (live) setFaces(loaded); })
      .catch((error) => { facesLoad = null; softFailure("collection-shelf-faces-load", error); /* The card's available illustration still identifies it. */ });
    return () => { live = false; };
  }, [faces]);
  return faces;
}

/**
 * A card's face for the pack opening and the binder: its digital face, or its illustration while the faces load.
 * `refined`: the Gold Star refinement the player's copies carry (the face raises its number and wears the mark).
 */
export function CollectionCardArt({ cardKey, faces, size = "sm", refined }: { cardKey: string; faces?: Map<string, FaceCard>; size?: "sm" | "md"; refined?: Refined }) {
  const face = faces?.get(cardId(cardKey));
  return face ? <CardFace card={refined ? { ...face, refined } : face} size={size} stampKey={cardKey} tile /> : <img className="collection-binder-art" src={imageFor(cardKey)} alt="" loading="lazy" decoding="async" />;
}

/** How many recently collected cards the shelf names: a whole pack's worth. */
const RECENT_CARDS = 5;

export function RecentCards({ opened, faces }: { opened: string[]; faces?: Map<string, FaceCard> }) {
  // `opened` is the order the career acquired cards in, including cards filed outside packs.
  const recent = [...new Set([...opened].reverse().filter((key) => CARDS.has(key)))].slice(0, RECENT_CARDS);
  return <section className="collection-recent" aria-labelledby="collection-recent-title">
    <h2 id="collection-recent-title">Recently collected</h2>
    {recent.length ? <ul>
      {recent.map((key) => <li key={key}><a href={serializeRoute(libraryRoute(key))}>
        <div className="collection-recent-card" aria-hidden="true"><CollectionCardArt cardKey={key} faces={faces} /></div>
        <b>{cardName(key)}</b>
      </a></li>)}
    </ul> : <p>Cards you file will appear here.</p>}
  </section>;
}
