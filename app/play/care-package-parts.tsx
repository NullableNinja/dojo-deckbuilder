// The Care Package's pieces on screen (app/play/care-package.ts): the parcel stamp a match wears, the parcel mark a pack
// card wears in hand, the result note, the skippable reveal that opens the pack with the pack-opening ceremony, and
// Story Mode's one-tap offer.
// Presentation only; colours come from the Paper-Fu tokens in both themes.
import type { EngineCard } from "../mat/clash-engine";
import type { EngineGame } from "../mat/engine-session";
import type { CardEntry } from "../shell/search";
import type { UnlockSource } from "../collection/collection";
import { CARE_PACKAGE_USED, carePackageOf, isCarePackageCard } from "./care-package";
import { CardPicture, isDigitalCard } from "../mat/mat-parts";
import { collectionKey } from "../collection/pack-reading";
import { PackCeremony } from "../collection/pack-ceremony";
import "./care-package.css";

const STAMP_HINT = "Assist: Care Package. Five Common cards were shuffled into your deck for this bout only.";

/** The manila parcel stamp a Care Package match wears by its round counter and in its summary. */
export function CarePackageStamp({ size = "md" }: { size?: "sm" | "md" }) {
  return <span className="care-package-stamp" data-size={size} role="note" aria-label={STAMP_HINT} title={STAMP_HINT}>Care Package</span>;
}

/**
 * The parcel mark a Care Package card wears in its corner, in hand on either mat: a little tied box on manila, so it
 * reads by shape, not colour alone. Decoration only: the card's own label says "Care Package card" (carePackageCardWords).
 */
export function CarePackageMark({ card }: { card: object }) {
  if (!isCarePackageCard(card)) return null;
  return <span className="care-package-mark" aria-hidden="true">
    <svg viewBox="0 0 20 20" focusable="false"><path d="M3.5 8h13v9h-13zM2.5 5h15v3h-15zM10 5v12M10 5C8 2 5 2.5 6.5 5M10 5c2-3 5-2.5 3.5 0" /></svg>
  </span>;
}

/** The result's line: the match used an assist, so it paid as usual but its win is never a clean one. */
export function CarePackageNote({ won }: { won: boolean }) {
  return <p className="result-house-rule care-package-note"><CarePackageStamp /><span><b>{CARE_PACKAGE_USED}.</b> {won ? "The win pays as usual, but it never counts as clean or flawless." : "It pays as usual."}</span></p>;
}

type PackEntry = ReturnType<typeof carePackageOf>[number];
const listed = (words: string[]) => words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : words.join("");

/** The pack's line, from what was opened: its slots, and its rarity when every card shares one (a slot may fall back). */
function taglineOf(pack: PackEntry[]) {
  const rarities = [...new Set(pack.map((entry) => entry.rarity))];
  return `One ${listed(pack.map((entry) => entry.slot))}${rarities.length === 1 ? `, all ${rarities[0]}` : ""}.`;
}

/** What the reveal calls the pack, by the ceremony's booster shape (its cards are the seat's, not a series'). */
const sourceOf = (pack: PackEntry[], cards: EngineCard[]): UnlockSource => ({ id: "care-package", kind: "booster", name: "Care Package", tagline: taglineOf(pack), catalogIds: cards.map((card) => card.catalogId) });

/** The seat's Care Package cards, in the order the pack lists them (at the start of a bout they are all in deck or hand). */
function packCards(game: EngineGame, seat: number): EngineCard[] {
  const player = game.players[seat];
  const loaned = [...player.hand, ...player.deck].filter((card) => (card as EngineCard & { openingPack?: boolean }).openingPack);
  return carePackageOf(game, seat).flatMap(({ catalogId }) => {
    const card = loaned.find((entry) => entry.catalogId === catalogId);
    if (card) loaned.splice(loaned.indexOf(card), 1);
    return card ? [card] : [];
  });
}

/**
 * The reveal before the first bell: the pack-opening ceremony on loan. Tear it open or skip it; with reduced motion
 * (the device's, or the match's Combat motion set to Reduced or Off: `still`) the five cards show at once. The cards are
 * already shuffled into the deck either way.
 */
export function CarePackageReveal({ game, seat, still, onDone }: { game: EngineGame; seat: number; still: boolean; onDone: () => void }) {
  const cards = packCards(game, seat);
  if (!cards.length) return null;
  const entries = cards.map((card) => ({ id: card.instanceId ?? card.catalogId, catalogId: card.catalogId, name: card.name }) as unknown as CardEntry);
  const byEntry = new Map(entries.map((entry, index) => [entry.id, cards[index]]));
  return <PackCeremony source={sourceOf(carePackageOf(game, seat), cards)} cards={entries} packNumber={1} remaining={0} mode="loan" still={still} imageUrlFor={() => ""}
    faceFor={(entry) => { const card = byEntry.get(entry.id); return card ? <CardPicture card={card} lazy={false} /> : null; }}
    cardKeyOf={(entry) => { const card = byEntry.get(entry.id); return collectionKey(entry.catalogId, card && isDigitalCard(card) ? "second-printing" : "first-printing"); }}
    onKeepGoing={onDone} onDone={onDone} />;
}

