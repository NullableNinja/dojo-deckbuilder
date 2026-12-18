// Site search: one ranked list of places, booster series, cards and fighters, rulebook sections and Field Manual
// entries for a query, each result carrying the route it opens.
import { FIGHTER_CARDS as FIGHTERS } from "../cards/card-index.ts";
import { SUPPORT_URL } from "../platform/support";
import { searchSecondPrinting, searchSecondPrintingSeries, secondPrintingSeriesOf, seriesShortName } from "./search-cards.ts";
// The rulebook itself, not app/cards/canonical-presentation.ts (which also reads the card database for its starter examples).
import CANONICAL_RULES from "../data/rules.json";
import type { SiteRoute } from "./routing";
import { PLACES as SITE_PLACES, placeRoute } from "./site-navigation";
import { isStamped, MANUAL_TABS, searchManual } from "../learn/field-manual";
import { normalizeSearchQuery, SEARCH_GROUP_ORDER, type SearchResult } from "./search-text";

// The light half (normalising a query, result groups) lives in app/shell/search-text.ts, so the shell can use it without
// this module's card and rule data.
export { groupSearchResults, normalizeSearchQuery, SEARCH_GROUP_LABELS, SEARCH_GROUP_NOTES, SEARCH_GROUP_ORDER, type SearchResult, type SearchResultType } from "./search-text";

export type CardEntry = {
  id: string;
  name: string;
  cardType: string;
  subtype: string;
  category?: string | null;
  catalogId: string;
  catalogOrder: number;
  deck: string;
  rulesVersion: string;
  lineage?: string | null;
  availability?: string;
  v2Status?: string;
  fpCost?: string | number | null;
  chiCost?: string | number | null;
  focusValue?: string | number | null;
  zone?: string | null;
  timing?: string | null;
  rulesText?: string | null;
  flavorText?: string | null;
  tags: string[];
  buildPaths: string[];
  stats: Record<string, string | number>;
  image?: string | null;
  sourceSheet: string;
  sourceRulesVersion?: string | null;
  searchText?: string;
  details: Record<string, string | number>;
};

type RuleBlock =
  | { kind: "paragraph"; text: string }
  | { kind: "bullet"; text: string }
  | { kind: "table"; rows: (string | number)[][] };
type RuleSection = { id: string; title: string; content: RuleBlock[] };
type RuleChapter = { id: string; number: number; title: string; fullTitle?: string; intro: RuleBlock[]; sections: RuleSection[] };
type OfficialRuling = { id: string; filed: string; tag: string; title: string; ruling: string };
type GlossaryEntry = { term: string; meaning: string };
type HouseRule = { id?: string; name: string; rule: string; category?: string; summary?: string; notes?: string };

type SearchRulesData = {
  chapters: RuleChapter[];
  officialRulings: OfficialRuling[];
  glossary: GlossaryEntry[];
  houseRules: HouseRule[];
};

const rulesData = CANONICAL_RULES as unknown as SearchRulesData;
// The sixteen numbered chapters, as the rulebook pages show them (app/learn/rule-chapters.ts); House Rules and the
// Glossary (chapters 17 and 18) are found as Field Manual entries instead.
const ruleChapters = rulesData.chapters.filter((chapter) => chapter.number >= 1 && chapter.number <= 16);

export const ALL_GLOSSARY_ENTRIES = Array.from(
  new Map(rulesData.glossary.map((entry) => [normalizeSearchQuery(entry.term), entry])).values(),
).sort((a, b) => a.term.localeCompare(b.term));


const ruleBlockText = (blocks: RuleBlock[]) => blocks.flatMap((block) => block.kind === "table" ? block.rows.flat().map(String) : [block.text]).join(" ");
const displayRuleNumber = (chapter: RuleChapter) => String(ruleChapters.findIndex((entry) => entry.id === chapter.id) + 1).padStart(2, "0");

const resultRank = (result: SearchResult, normalizedTerm: string) => {
  const title = normalizeSearchQuery(result.title);
  const detail = normalizeSearchQuery(result.detail);
  const identifier = normalizeSearchQuery(result.identifier ?? "");
  const body = normalizeSearchQuery(result.body);

  if (title === normalizedTerm || identifier === normalizedTerm) return 0;
  if (title.startsWith(normalizedTerm)) return 1;
  if (title.includes(normalizedTerm)) return 2;
  if (identifier.startsWith(normalizedTerm) || identifier.includes(normalizedTerm)) return 3;
  if (detail.startsWith(normalizedTerm)) return 4;
  if (detail.includes(normalizedTerm)) return 5;
  return body.includes(normalizedTerm) ? 6 : 7;
};

const ruleResults = (term: string): SearchResult[] => ruleChapters.flatMap((chapter) => {
  const chapterIntro = ruleBlockText(chapter.intro);
  const chapterHaystack = normalizeSearchQuery(`${chapter.id} ${chapter.title} ${chapter.fullTitle ?? ""} ${chapterIntro}`);
  const matchingSections = chapter.sections.filter((section) => normalizeSearchQuery(`${section.id} ${section.title} ${ruleBlockText(section.content)}`).includes(term));
  const results: SearchResult[] = matchingSections.map((section) => ({
    type: "rule",
    title: section.title,
    detail: `Chapter ${displayRuleNumber(chapter)} · ${chapter.title}`,
    body: ruleBlockText(section.content),
    identifier: `${chapter.id}/${section.id}`,
    route: { page: "rules", chapterId: chapter.id, sectionId: section.id },
  }));
  if (results.length === 0 && chapterHaystack.includes(term)) {
    results.push({
      type: "rule",
      title: chapter.title,
      detail: `Chapter ${displayRuleNumber(chapter)} · overview`,
      body: chapterIntro,
      identifier: chapter.id,
      route: { page: "rules", chapterId: chapter.id },
    });
  }
  return results;
});

/** Places a search finds by what people call them: a room of the dojo and the words that lead to it. */
type Place = { title: string; detail: string; keywords: string[]; route: SiteRoute };
/* Every page in the Index (app/shell/site-navigation.ts) is a place, found by its name and these extra words, including the
   names players knew before a page was renamed or retired. Personal settings stay behind the Field Agent menu and the
   Design Lab is internal (AGENTS.md), so neither is ever a place. */
const PLACES: Place[] = [
  ...SITE_PLACES.filter((place) => place.page !== "home" && place.page !== "search").map((place) => ({
    title: place.label,
    detail: place.note,
    keywords: [place.label, ...(place.aliases ?? [])],
    route: placeRoute(place),
  })),
  { title: "The Arc Ledger", detail: "Story Mode · every arc's chapters, Gold Stars and best runs", keywords: ["arc ledger", "ledger", "best runs", "highlight binder"], route: { page: "campaigns", story: { view: "ledger" } } },
  // Supporting the game (app/platform/support.ts): found by the words players use, it opens the Field Manual's About note, which
  // carries the link. Only while a support page is set.
  ...(SUPPORT_URL ? [{ title: "Buy the dojo a coffee", detail: "Dojo Deckbuilder is free: support it on Buy Me a Coffee", keywords: ["coffee", "buy me a coffee", "support", "donate", "donation", "tip", "tip jar"], route: { page: "manual" } as SiteRoute }] : []),
];
const placeResults = (term: string): SearchResult[] => PLACES
  .filter((place) => normalizeSearchQuery(`${place.title} ${place.keywords.join(" ")}`).includes(term))
  .map((place) => ({ type: "place", title: place.title, detail: place.detail, body: place.keywords.join(" "), identifier: place.title, route: place.route }));


export function searchDojo(query: string): SearchResult[] {
  const term = normalizeSearchQuery(query);
  // A single character matches nearly every entry, so search starts at two.
  if (term.length < 2) return [];

  // The Card Library shows one set of cards (cut-over M12); fighters open their Personnel file.
  const libraryCards: SearchResult[] = searchSecondPrinting(term)
    .map((card) => ({
      type: "card",
      title: card.name,
      detail: `${card.sourceCatalogId} · ${card.designType}${secondPrintingSeriesOf(card.sourceCatalogId) ? ` · ${secondPrintingSeriesOf(card.sourceCatalogId)} series` : ""}`,
      body: card.rulesText || `${card.name} ${card.designType}`,
      identifier: card.sourceCatalogId,
      route: { page: "cards", cardId: card.sourceCatalogId },
    }));
  const fighters: SearchResult[] = FIGHTERS
    .filter((fighter) => normalizeSearchQuery(`${fighter.catalogId} ${fighter.name} ${fighter.flavorText ?? ""}`).includes(term))
    .map((fighter) => ({
      type: "card",
      title: fighter.name,
      detail: `${fighter.catalogId} · Fighter · Personnel file`,
      body: fighter.flavorText ?? fighter.name,
      identifier: fighter.catalogId,
      route: { page: "personnel", fighterId: fighter.catalogId },
    }));
  const cards = [...libraryCards, ...fighters];

  // The Field Manual (app/learn/field-manual.ts): every glossary term, ruling and house rule, and the words of the economy
  // and the mat, each opening its entry in the Manual.
  const manual: SearchResult[] = searchManual(query).map((entry) => ({
    type: "manual",
    title: entry.term,
    detail: `${MANUAL_TABS.find((tab) => tab.id === entry.tab)?.label} · ${entry.topic}${isStamped(entry) ? " · draft" : ""}`,
    body: entry.gist,
    identifier: entry.id,
    route: { page: "manual", tab: entry.tab, entry: entry.id },
  }));

  // Each Second Printing booster series is a place: the Pack Counter, where its packs are opened.
  const series: SearchResult[] = searchSecondPrintingSeries(term).map((entry) => ({
    type: "place",
    title: seriesShortName(entry.name),
    detail: `Booster series · ${entry.cards.length} cards · ${entry.tagline}`,
    body: entry.description,
    identifier: `series/${entry.id}`,
    route: { page: "collection", tab: "packs" },
  }));

  return [...placeResults(term), ...series, ...cards, ...ruleResults(term), ...manual]
    .sort((a, b) => resultRank(a, term) - resultRank(b, term)
      || SEARCH_GROUP_ORDER.indexOf(a.type) - SEARCH_GROUP_ORDER.indexOf(b.type)
      || a.title.localeCompare(b.title));
}


