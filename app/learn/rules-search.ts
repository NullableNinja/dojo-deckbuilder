// Search to the paragraph: every chapter intro and section block that holds the query, with a snippet around it.
import { normalizeSearchQuery } from "../shell/search";
import { blockText, RULE_CHAPTERS, type RuleBlock, type RuleChapter, type RuleSection } from "./rule-chapters";

export const MAX_SEARCH_RESULTS = 60;

export type SearchHit = { chapter: RuleChapter; section?: RuleSection; blockIndex: number; before: string; hit: string; after: string };

export function searchRules(query: string): SearchHit[] {
  const term = normalizeSearchQuery(query);
  if (term.length < 2) return [];
  const hits: SearchHit[] = [];
  const consider = (chapter: RuleChapter, section: RuleSection | undefined, blocks: RuleBlock[]) => blocks.forEach((block, blockIndex) => {
    const text = blockText(block).replace(/\s+/g, " ");
    const at = text.toLocaleLowerCase().indexOf(term);
    if (at < 0) return;
    const start = Math.max(0, at - 70);
    const end = Math.min(text.length, at + term.length + 90);
    hits.push({ chapter, section, blockIndex, before: `${start > 0 ? "…" : ""}${text.slice(start, at)}`, hit: text.slice(at, at + term.length), after: `${text.slice(at + term.length, end)}${end < text.length ? "…" : ""}` });
  });
  RULE_CHAPTERS.forEach((chapter) => {
    consider(chapter, undefined, chapter.intro);
    chapter.sections.forEach((section) => consider(chapter, section, section.content));
  });
  const rank = (hit: SearchHit) => {
    const heading = normalizeSearchQuery(hit.section?.title ?? hit.chapter.title);
    return heading === term ? 0 : heading.includes(term) ? 1 : 2;
  };
  return hits.sort((left, right) => rank(left) - rank(right)).slice(0, MAX_SEARCH_RESULTS);
}
