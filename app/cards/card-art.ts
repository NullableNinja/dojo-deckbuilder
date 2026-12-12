// Card and fighter artwork lookup (presentation only). Shared by every table and the card pages. Fighter portraits live in
// app/mat/fighter-art.ts (re-exported here), so Home can show fighters without this module's map of every card picture.
import { presentationSlug, type ArtCard } from "../mat/fighter-art";
export { facingProps, fighterIllustrationUrl, fighterPortraitUrl, presentationSlug, type ArtCard } from "../mat/fighter-art";

// Every card's printed art is the Second Printing's, by catalog ID (the First Printing's own card art is retired; a card
// from older data with the same catalog ID shows the same picture).
const editionArtModules = import.meta.glob<string>("../assets/editions/second-printing/*.webp", { eager: true, query: "?url", import: "default" });
const SECOND_PRINTING_ART = new Map(Object.entries(editionArtModules).map(([path, url]) => [path.split("/").at(-1)!.replace(".webp", "").toUpperCase(), url]));

export function artistUrl(card: ArtCard): string | undefined {
  return SECOND_PRINTING_ART.get(card.catalogId);
}


// Location backdrops (app/assets/locations/backdrops/README.md): a dedicated picture of the place, by catalog ID or name.
const backdropModules = import.meta.glob<string>("../assets/locations/backdrops/*.{webp,jpg,jpeg,png}", { eager: true, query: "?url", import: "default" });
const BACKDROPS = new Map(Object.entries(backdropModules).map(([path, url]) => [path.split("/").at(-1)!.replace(/\.[a-z]+$/i, "").toLowerCase(), url]));

/** The fight's backdrop for a Location: its dedicated backdrop when there is one, else the Location card's art. */
/**
 * The backdrop keys a Location may use: its catalog ID, then its name. A Second Printing Location reuses a First
 * Printing catalog ID for a different place, so it is looked up by its own name only.
 */
const backdropKeys = (card: ArtCard) => card.edition === "second-printing" ? [presentationSlug(card.name)] : [card.catalogId.toLowerCase(), presentationSlug(card.name)];
const backdropOf = (card: ArtCard) => backdropKeys(card).map((key) => BACKDROPS.get(key)).find(Boolean);

/**
 * A Location's backdrop. `variantOf` gives the look a Story Mode World Change put on a place (app/story/world-state.ts): its
 * backdrop `<key>--<variant>.webp` is used when drawn, else the place's own.
 */
export function locationBackdropUrl(card: ArtCard | null | undefined, variantOf?: (key: string) => string | null): string | undefined {
  if (!card) return undefined;
  const varied = variantOf ? backdropKeys(card).map((key) => { const variant = variantOf(key); return variant ? BACKDROPS.get(`${key}--${variant}`) : undefined; }).find(Boolean) : undefined;
  return varied ?? backdropOf(card) ?? artistUrl(card);
}

/** The World Change variant on a Location, if any (its first backdrop key that has one). */
export const locationVariant = (card: ArtCard | null | undefined, variantOf: (key: string) => string | null) => (card ? backdropKeys(card).map(variantOf).find(Boolean) ?? null : null);
export const hasLocationBackdrop = (card: ArtCard | null | undefined) => Boolean(card && backdropOf(card));

/** Colour family for a Location's stage lighting. */
export function locationTheme(card: { name: string } | null | undefined) {
  const name = card?.name.toLocaleLowerCase() ?? "";
  if (/rink|rain|river/.test(name)) return "cool";
  if (/garage|stairwell|bus/.test(name)) return "concrete";
  if (/library|school|studio/.test(name)) return "civic";
  if (/strip-mall/.test(name)) return "retail";
  return "dojo";
}
