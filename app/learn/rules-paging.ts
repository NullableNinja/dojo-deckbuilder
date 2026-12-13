// What a Rules chapter shows at once. Phones read one section per view, with Next (owner call LP-5); wider screens
// show the whole chapter on one scroll. Pure, so the paging rule is tested without a browser
// (tests/learn/rules-paging.test.mjs).

/** The media query under which a chapter is read one section at a time. */
export const PAGED_MEDIA = "(max-width: 760px), (max-height: 500px) and (orientation: landscape)";

export type SectionView<Section> = {
  /** Index of the section being read (the first one when the id is unknown). */
  at: number;
  /** The one section on screen when paged; undefined when the whole chapter shows. */
  pageSection?: Section;
  /** The sections rendered in this view. */
  shown: Section[];
  /** The chapter intro shows on the first page, or anywhere when a search hit is in it. */
  showIntro: boolean;
  /** The chapter footer (and its certification) waits for the last page. */
  onLastPage: boolean;
};

export function sectionView<Section extends { id: string }>(sections: Section[], activeId: string, paged: boolean, introMarked = false): SectionView<Section> {
  const at = Math.max(0, sections.findIndex((section) => section.id === activeId));
  const pageSection = paged ? sections[at] : undefined;
  return {
    at,
    pageSection,
    shown: pageSection ? [pageSection] : sections,
    showIntro: !pageSection || at === 0 || introMarked,
    onLastPage: !pageSection || at === sections.length - 1,
  };
}

/** About how many words of a section-less chapter's intro fit one phone view. */
export const INTRO_PART_WORDS = 160;

/**
 * A chapter with no sections (the Welcome chapter) is read in parts on a phone. Its intro is cut only between
 * blocks, never inside a run of bullets, into parts of about `maxWords` words. Returns each part's [start, end) block range.
 */
export function introParts(blocks: { words: number; bullet: boolean }[], maxWords = INTRO_PART_WORDS): [number, number][] {
  const parts: [number, number][] = [];
  let start = 0;
  let words = 0;
  blocks.forEach((block, index) => {
    const insideBullets = block.bullet && blocks[index - 1]?.bullet;
    if (index > start && words + block.words > maxWords && !insideBullets) {
      parts.push([start, index]);
      start = index;
      words = 0;
    }
    words += block.words;
  });
  if (blocks.length) parts.push([start, blocks.length]);
  return parts;
}

/** The part holding a block (a search hit lands on its part). */
export const partOf = (parts: [number, number][], blockIndex: number) => Math.max(0, parts.findIndex(([start, end]) => blockIndex >= start && blockIndex < end));
