// Search over the Second Printing list (cut-over M10: one collection, one search): every collectible Second Printing
// card by its catalog ID, name, family, zone, rules text, tags and flavour, and the booster series by name. Framework-free,
// so Node tests run it.
import secondPrintingSeries from "../../content/editions/second-printing/series.json" with { type: "json" };
import secondPrintingCollectible from "../../content/editions/second-printing/collectible.json" with { type: "json" };

type SecondPrintingEntry = { sourceCatalogId: string; name: string; designType: string; rulesText?: string; tags?: string[]; zone?: string | null; flavorText?: string };
export const SECOND_PRINTING_CARDS = (secondPrintingCollectible as unknown as { cards: SecondPrintingEntry[] }).cards;

const normalize = (value: string) => value.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase();

/** Everything a card is found by, normalised once. */
const TEXT = new Map(SECOND_PRINTING_CARDS.map((card) => [card, normalize([card.sourceCatalogId, card.name, card.designType, card.zone ?? "", card.rulesText ?? "", ...(card.tags ?? []), card.flavorText ?? ""].join(" "))]));

/** The cards whose ID, name, family, zone, rules text, tags or flavour hold the (already normalized) search term. */
export const searchSecondPrinting = (term: string) => SECOND_PRINTING_CARDS.filter((card) => TEXT.get(card)!.includes(term));

// The Second Printing booster series (content/editions/second-printing/series.json): a search finds a series by its
// name, tagline or description, and each card result names the series it is collected from.

type SecondPrintingSeriesEntry = { id: string; name: string; tagline: string; description: string; cards: { catalogId: string }[] };
const SERIES = (secondPrintingSeries as unknown as { series: SecondPrintingSeriesEntry[] }).series;
/** A series' name without the printing suffix ("Fine Print · Second Printing" is "Fine Print"). */
export const seriesShortName = (name: string) => name.replace(/ · Second Printing$/, "");
const SERIES_BY_SOURCE = new Map(SERIES.flatMap((entry) => entry.cards.map((card) => [card.catalogId.replace(/^SP:/, ""), seriesShortName(entry.name)] as const)));

/** The series a Second Printing card is collected from, by its First Printing catalog ID, or undefined. */
export const secondPrintingSeriesOf = (sourceCatalogId: string) => SERIES_BY_SOURCE.get(sourceCatalogId);

/** The series whose name, tagline or description hold the (already normalized) search term. */
export const searchSecondPrintingSeries = (term: string) =>
  SERIES.filter((entry) => normalize(`${seriesShortName(entry.name)} ${entry.tagline} ${entry.description}`).includes(term));
