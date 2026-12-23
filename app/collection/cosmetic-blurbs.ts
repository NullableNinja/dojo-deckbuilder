// Each cosmetic's blurb, from the full catalog (content/cosmetics.json). The site's own copy of the catalog leaves the
// blurbs out (app/data/cosmetics-catalog.json, read at Home's first paint and by the mat); only the Wardrobe and the
// card face picker in Settings show them, and they load this with their pages.
import catalog from "../../content/cosmetics.json" with { type: "json" };

const BLURBS = new Map<string, string>([catalog.cardBacks, catalog.matFrames, catalog.boardTokens, catalog.titles, catalog.cardFaces].flat()
  .flatMap((item: { id: string; blurb?: string }) => (item.blurb ? [[item.id, item.blurb] as const] : [])));

/** The blurb the catalog gives the cosmetic `id`, or undefined when it has none. */
export const cosmeticBlurb = (id: string) => BLURBS.get(id);
