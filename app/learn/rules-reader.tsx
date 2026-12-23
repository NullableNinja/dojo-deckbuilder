// Full Rules reader: chapter index with Certified Reader stamps, paragraph-level search, glossary
// hovercards, Department Notice callouts, Official Example exhibits and pocket reference cards.
// Presentation only: every word comes from app/data/rules.json through canonical-presentation.ts.
// The parts live beside it: rule-blocks.tsx (a passage), rules-glossary.tsx (hovercards), rules-search.ts,
// rules-certified.ts, pocket-reference.tsx and rules-paging.ts (one section per view on phones, owner call LP-5).
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { chapterNumber, blockText, RULE_CHAPTERS, type RuleChapter, type RuleSection } from "./rule-chapters";
import { paperScrollBehavior, prefersReducedMotion, usePaperToast } from "../ui/paper-toast-context";
import { navigate, serializeRoute, type SiteRoute } from "../shell/routing";
import { SectionHeader } from "../ui/section-header";
import { useMediaQuery } from "../ui/use-media-query";
import { RichRuleBlocks } from "./rule-blocks";
import { HovercardContext } from "./rules-glossary";
import { MAX_SEARCH_RESULTS, searchRules, type SearchHit } from "./rules-search";
import { useCertifiedChapters } from "./rules-certified";
import { PocketReference } from "./pocket-reference";
import { ReturnToMatch } from "./reference-links";
import { introParts, PAGED_MEDIA, partOf, sectionView } from "./rules-paging";
import "./rules-reader.css";
import { softFailure } from "../platform/soft-failure.ts";
import { pageScroll } from "../ui/page-scroll";
import { PfScreen } from "../ui/pf-screen";

const INTRO_KEY = "intro";

const chapterBlocks = (chapter: RuleChapter) => [...chapter.intro, ...chapter.sections.flatMap((section) => section.content)];
const readingMinutes = (chapter: RuleChapter) => Math.max(1, Math.round(chapterBlocks(chapter).map(blockText).join(" ").split(/\s+/).length / 200));

type Highlight = { term: string; scope: string; blockIndex: number };
type Part = { chapterId: string; at: number };

/** A section-less chapter's intro, cut into phone-sized parts. */
const chapterIntroParts = (chapter: RuleChapter) => chapter.sections.length ? [[0, chapter.intro.length] as [number, number]]
  : introParts(chapter.intro.map((block) => ({ words: blockText(block).split(/\s+/).length, bullet: block.kind === "bullet" })));
type Certified = ReturnType<typeof useCertifiedChapters>;

// ---- Effects -------------------------------------------------------------------------------------

/** Wide screens follow the reader's scroll to light the section index; phones page, so the active section is chosen. */
function useSectionTracking(selected: RuleChapter, initialSectionId: string, paged: boolean, setActiveSectionId: (update: (current: string) => string) => void) {
  useEffect(() => {
    const sectionIds = selected.sections.map((section) => section.id);
    if (!sectionIds.length) { setActiveSectionId(() => ""); return; }
    setActiveSectionId((current) => initialSectionId && sectionIds.includes(initialSectionId) ? initialSectionId : sectionIds.includes(current) ? current : sectionIds[0]);
    const sections = sectionIds.map((id) => document.getElementById(id)).filter((node): node is HTMLElement => node instanceof HTMLElement);
    if (paged || !sections.length || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (visible[0]) setActiveSectionId(() => visible[0].target.id);
    }, { rootMargin: "-18% 0px -68% 0px", threshold: 0 });
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [initialSectionId, selected.id, paged]);
}

/** Deep links land on their section; a search hit lands on its paragraph and flashes it. */
function useLandOnTarget(initialSectionId: string, query: string, selectedId: string, mark: Highlight | null) {
  useEffect(() => {
    if (query) return;
    const frame = window.requestAnimationFrame(() => {
      const target = mark ? document.querySelector<HTMLElement>(`[data-block="${mark.scope}:${mark.blockIndex}"]`) : initialSectionId ? document.getElementById(initialSectionId) : null;
      if (!target) return;
      target.scrollIntoView({ behavior: paperScrollBehavior(), block: mark ? "center" : "start" });
      if (mark) {
        target.classList.remove("is-flashing");
        void target.offsetWidth;
        target.classList.add("is-flashing");
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [initialSectionId, query, selectedId, mark]);
}

/**
 * Reaching the end of a chapter after spending a fair share of its reading time certifies it,
 * so jumping straight to a footer from search does not count as reading.
 */
function useChapterCertification(selected: RuleChapter, { certified, certify }: Certified, onLastPage: boolean, footerRef: RefObject<HTMLElement | null>, onFresh: (id: string) => void) {
  const pushToast = usePaperToast();
  const chapterOpenedAt = useRef({ id: "", at: 0 });
  useEffect(() => {
    // The reading time counts from opening the chapter, not from reaching its last section page on a phone.
    if (chapterOpenedAt.current.id !== selected.id) chapterOpenedAt.current = { id: selected.id, at: Date.now() };
    const footer = footerRef.current;
    if (!footer || !("IntersectionObserver" in window) || certified.has(selected.id)) return;
    const openedAt = chapterOpenedAt.current.at;
    const minimumMs = Math.min(45_000, Math.max(8_000, readingMinutes(selected) * 15_000));
    let footerVisible = false;
    let timer: number | undefined;
    const tryCertify = () => {
      if (!footerVisible) return;
      const wait = minimumMs - (Date.now() - openedAt);
      if (wait > 0) { window.clearTimeout(timer); timer = window.setTimeout(tryCertify, wait); return; }
      observer.disconnect();
      certify(selected.id);
      onFresh(selected.id);
      const total = new Set(certified).add(selected.id).size;
      pushToast(total === RULE_CHAPTERS.length
        ? { kind: "critical", eyebrow: "All chapters certified", title: "Licensed Rules Lawyer", message: "Every chapter read. The Department regrets to inform your table that you are now correct.", duration: 5200 }
        : { kind: "stamp", eyebrow: `Chapter ${chapterNumber(selected)} certified`, title: "Certified reader", message: `${total} of ${RULE_CHAPTERS.length} chapters on file.`, duration: 2800 });
    };
    const observer = new IntersectionObserver((entries) => {
      footerVisible = entries.some((entry) => entry.isIntersecting) && pageScroll().top > 240;
      tryCertify();
    }, { threshold: .6 });
    observer.observe(footer);
    return () => { observer.disconnect(); window.clearTimeout(timer); };
  }, [selected.id, certified, onLastPage]);
}

async function copySectionLink(chapterId: string, section: RuleSection, pushToast: ReturnType<typeof usePaperToast>) {
  const route: SiteRoute = { page: "rules", chapterId, sectionId: section.id };
  const url = `${window.location.origin}${window.location.pathname}${serializeRoute(route)}`;
  try {
    await navigator.clipboard.writeText(url);
    pushToast({ kind: "success", eyebrow: "Permalink filed", title: "Link copied", message: section.title, duration: 2400 });
  } catch (error) {
    softFailure("rules-copy-link", error);
    pushToast({ kind: "note", eyebrow: "Copy this link", title: section.title, message: url, duration: 6000 });
  }
}

// ---- Parts of the page ---------------------------------------------------------------------------

function RulesTools({ query, onQuery, selected, certified, onChapter }: { query: string; onQuery: (query: string) => void; selected: RuleChapter; certified: Set<string>; onChapter: (id: string) => void }) {
  const certifiedCount = RULE_CHAPTERS.filter((chapter) => certified.has(chapter.id)).length;
  return <div className="reference-tools rules-tools">
    <div className="rules-toolbar"><label className="search-box large"><span aria-hidden="true">⌕</span><input type="search" value={query} onChange={(event) => onQuery(event.target.value)} placeholder="Search rules" aria-label="Search all rules" />{query && <button type="button" onClick={() => onQuery("")} aria-label="Clear rules search">×</button>}</label><span className="source-badge">{RULE_CHAPTERS.length} chapters</span></div>
    <ReturnToMatch />
    {!query && <label className="mobile-chapter-picker"><span>Jump to a chapter · {certifiedCount} of {RULE_CHAPTERS.length} read</span><select value={selected.id} onChange={(event) => onChapter(event.target.value)}>{RULE_CHAPTERS.map((chapter) => <option value={chapter.id} key={chapter.id}>{chapterNumber(chapter)} · {chapter.title}{certified.has(chapter.id) ? " ✓" : ""}</option>)}</select><small>Read through a chapter to file it as certified.</small></label>}
  </div>;
}

function SearchResults({ query, hits, onHit }: { query: string; hits: SearchHit[]; onHit: (hit: SearchHit) => void }) {
  return <section className="rule-search-results" aria-live="polite">
    <h2>{query.trim().length < 2 ? "Keep typing…" : `${hits.length}${hits.length === MAX_SEARCH_RESULTS ? "+" : ""} matching passage${hits.length === 1 ? "" : "s"}`}</h2>
    {hits.length ? hits.map((hit) => <button type="button" key={`${hit.chapter.id}-${hit.section?.id ?? INTRO_KEY}-${hit.blockIndex}`} onClick={() => onHit(hit)}>
      <span>Chapter {chapterNumber(hit.chapter)} · {hit.chapter.title}</span>
      <h3>{hit.section?.title ?? "Chapter overview"}</h3>
      <p>{hit.before}<mark>{hit.hit}</mark>{hit.after}</p>
    </button>) : query.trim().length >= 2 && <div className="empty-state"><strong>No rule found.</strong><p>Try a shorter term or look in the cards and Field Manual.</p><button type="button" className="button ghost" onClick={() => navigate({ page: "search", query: query.trim() })}>Search the dojo</button></div>}
  </section>;
}

function SectionButtons({ selected, activeSectionId, onSection }: { selected: RuleChapter; activeSectionId: string; onSection: (id: string) => void }) {
  return <>{selected.sections.map((section) => <button type="button" aria-current={activeSectionId === section.id ? "location" : undefined} className={activeSectionId === section.id ? "active" : ""} onClick={() => onSection(section.id)} key={section.id}>{section.title}</button>)}</>;
}

function ChapterIndex({ selected, activeSectionId, certifiedState, onChapter, onSection }: { selected: RuleChapter; activeSectionId: string; certifiedState: Certified; onChapter: (id: string) => void; onSection: (id: string) => void }) {
  const { certified, reset } = certifiedState;
  const certifiedCount = RULE_CHAPTERS.filter((chapter) => certified.has(chapter.id)).length;
  return <aside className="chapter-nav" aria-label="Rule chapters">
    <div className="reader-progress">
      <span>Reading record</span>
      <b>{certifiedCount}<small> / {RULE_CHAPTERS.length} certified</small></b>
      <span className="reader-progress-meter" aria-hidden="true"><i style={{ width: `${(certifiedCount / RULE_CHAPTERS.length) * 100}%` }} /></span>
      {certifiedCount > 0 && <button type="button" className="reader-progress-reset" onClick={reset}>Shred the record</button>}
    </div>
    {RULE_CHAPTERS.map((chapter) => <button type="button" aria-current={chapter.id === selected.id ? "page" : undefined} className={`${chapter.id === selected.id ? "active" : ""}${certified.has(chapter.id) ? " is-certified" : ""}`} onClick={() => onChapter(chapter.id)} key={chapter.id}><b>{chapterNumber(chapter)}</b><span>{chapter.title}{certified.has(chapter.id) && <span className="sr-only"> (certified)</span>}</span>{certified.has(chapter.id) && <i className="chapter-seal" aria-hidden="true">✓</i>}</button>)}
    {selected.sections.length > 0 && <nav className="chapter-subsection-nav" aria-label={`${selected.title} sections`}><span>In this chapter</span><SectionButtons selected={selected} activeSectionId={activeSectionId} onSection={onSection} /></nav>}
  </aside>;
}

/** On a phone: where you are in the chapter, the page before, and Next to the page after. */
function SectionPager({ noun, at, count, nextTitle, onStep }: { noun: string; at: number; count: number; nextTitle?: string; onStep: (at: number) => void }) {
  return <nav className="rule-section-pager" aria-label={`${noun}s in this chapter`}>
    <span className="rule-section-count">{noun} {at + 1} of {count}</span>
    <div>
      {at > 0 && <button type="button" className="button ghost" onClick={() => onStep(at - 1)}><span aria-hidden="true">←</span> Back</button>}
      {at < count - 1 && <button type="button" className="button primary is-next" onClick={() => onStep(at + 1)}>Next{nextTitle ? `: ${nextTitle}` : ""} <span aria-hidden="true">→</span></button>}
    </div>
  </nav>;
}

function RuleSectionView({ chapter, section, mark, onCopyLink }: { chapter: RuleChapter; section: RuleSection; mark: string; onCopyLink: (section: RuleSection) => void }) {
  const exhibit = /example/i.test(section.title);
  return <section id={section.id} className={exhibit ? "rule-exhibit" : undefined}>
    {exhibit && <span className="rule-exhibit-label" aria-hidden="true">Official example · Exhibit {chapterNumber(chapter)}-A</span>}
    <div className="rule-section-head"><h2 tabIndex={-1}>{section.title}</h2><button type="button" className="section-permalink" onClick={() => onCopyLink(section)} aria-label={`Copy link to ${section.title}`} title="Copy link to this section">¶</button></div>
    <RichRuleBlocks blocks={section.content} scope={section.id} mark={mark} />
  </section>;
}

function ChapterFooter({ selected, isCertified, fresh, footerRef, onChapter }: { selected: RuleChapter; isCertified: boolean; fresh: boolean; footerRef: RefObject<HTMLElement | null>; onChapter: (id: string) => void }) {
  const previous = RULE_CHAPTERS[RULE_CHAPTERS.indexOf(selected) - 1];
  const next = RULE_CHAPTERS[RULE_CHAPTERS.indexOf(selected) + 1];
  return <footer className="chapter-footer" ref={footerRef}>
    <div className={`chapter-stamp${isCertified ? " is-certified" : ""}${fresh && !prefersReducedMotion() ? " is-fresh" : ""}`} aria-live="polite">
      {isCertified ? <><b>Certified reader</b><small>Chapter {chapterNumber(selected)} · on file</small></> : <><b>End of chapter {chapterNumber(selected)}</b><small>Read to here to certify it</small></>}
    </div>
    <div className="chapter-footer-links">
      {previous && <button type="button" onClick={() => onChapter(previous.id)}><span aria-hidden="true">←</span> {previous.title}</button>}
      {next && <button type="button" className="is-next" onClick={() => onChapter(next.id)}>Next: {next.title} <span aria-hidden="true">→</span></button>}
    </div>
  </footer>;
}

// ---- Reader --------------------------------------------------------------------------------------

const validChapter = (id: string) => RULE_CHAPTERS.some((chapter) => chapter.id === id) ? id : RULE_CHAPTERS[0]?.id ?? "";

/** The reader's state: the chapter, the section being read, the search and the highlighted hit. */
function useRulesState(initialChapterId: string, initialSectionId: string) {
  const [selectedId, setSelectedId] = useState(() => validChapter(initialChapterId));
  const [query, setQuery] = useState("");
  const [activeSectionId, setActiveSectionId] = useState(initialSectionId);
  const [mark, setMark] = useState<Highlight | null>(null);
  const [openKey, setOpenKey] = useState("");
  const [part, setPart] = useState<Part>({ chapterId: "", at: 0 });
  useEffect(() => { setSelectedId(validChapter(initialChapterId)); }, [initialChapterId]);
  const selected = RULE_CHAPTERS.find((chapter) => chapter.id === selectedId) ?? RULE_CHAPTERS[0];
  const hovercards = useMemo(() => ({ openKey, setOpenKey }), [openKey]);
  // The intro part being read; another chapter always opens on its first part.
  const partAt = part.chapterId === selected.id ? part.at : 0;
  return { selectedId, setSelectedId, selected, query, setQuery, activeSectionId, setActiveSectionId, mark, setMark, setOpenKey, hovercards, partAt, setPart };
}

/** Moving around the rules: a chapter, a section, a search hit or a pocket card. Every move updates the address. */
function useRulesNavigation(state: ReturnType<typeof useRulesState>, paged: boolean) {
  const { selected, query, setSelectedId, setQuery, setActiveSectionId, setMark, setOpenKey, setPart } = state;
  const chooseChapter = (id: string) => {
    setSelectedId(id); setQuery(""); setMark(null); setOpenKey("");
    navigate({ page: "rules", chapterId: id });
    window.requestAnimationFrame(() => document.getElementById("rule-reader")?.scrollIntoView({ behavior: paperScrollBehavior(), block: "start" }));
  };
  const chooseSection = (id: string) => {
    setActiveSectionId(id); setMark(null);
    navigate({ page: "rules", chapterId: selected.id, sectionId: id });
    window.requestAnimationFrame(() => {
      const section = document.getElementById(id);
      section?.scrollIntoView({ behavior: paperScrollBehavior(), block: "start" });
      // Paged on a phone, the old section is gone: reading carries on from the new section's heading.
      if (paged) section?.querySelector<HTMLElement>(".rule-section-head h2")?.focus({ preventScroll: true });
    });
  };
  const choosePart = (at: number) => {
    setPart({ chapterId: selected.id, at }); setMark(null);
    window.requestAnimationFrame(() => {
      document.getElementById("rule-reader")?.scrollIntoView({ behavior: paperScrollBehavior(), block: "start" });
      document.querySelector<HTMLElement>(".rule-article-title")?.focus({ preventScroll: true });
    });
  };
  const chooseHit = (hit: SearchHit) => {
    if (!hit.section) setPart({ chapterId: hit.chapter.id, at: partOf(chapterIntroParts(hit.chapter), hit.blockIndex) });
    setMark({ term: query.trim(), scope: hit.section?.id ?? INTRO_KEY, blockIndex: hit.blockIndex });
    setQuery(""); setSelectedId(hit.chapter.id);
    navigate({ page: "rules", chapterId: hit.chapter.id, sectionId: hit.section?.id });
  };
  const openPocket = (number: number, sectionId?: string) => {
    const chapter = RULE_CHAPTERS.find((entry) => entry.number === number);
    if (!chapter) return;
    if (!sectionId) return chooseChapter(chapter.id);
    setSelectedId(chapter.id); setMark(null);
    navigate({ page: "rules", chapterId: chapter.id, sectionId });
  };
  return { chooseChapter, chooseSection, choosePart, chooseHit, openPocket };
}

export function RulesReader({ initialChapterId = "", initialSectionId = "", headerArt }: { initialChapterId?: string; initialSectionId?: string; headerArt: string }) {
  const state = useRulesState(initialChapterId, initialSectionId);
  const { selected, query, setQuery, activeSectionId, mark } = state;
  const certifiedState = useCertifiedChapters();
  const [freshStamp, setFreshStamp] = useState("");
  const pushToast = usePaperToast();
  const footerRef = useRef<HTMLElement>(null);
  // Phones read a chapter one section at a time, with Next, so no view runs past a few screens (owner call LP-5,
  // mobile audit reference-5). Wider screens keep the whole chapter on one scroll with its section index.
  const paged = useMediaQuery(PAGED_MEDIA);
  const view = sectionView(selected.sections, activeSectionId, paged, mark?.scope === INTRO_KEY);
  const parts = paged ? chapterIntroParts(selected) : [[0, selected.intro.length] as [number, number]];
  const [introFrom, introTo] = parts[state.partAt] ?? parts[0] ?? [0, 0];
  const onLastPage = view.onLastPage && state.partAt >= parts.length - 1;
  const hits = useMemo(() => searchRules(query), [query]);
  const { chooseChapter, chooseSection, choosePart, chooseHit, openPocket } = useRulesNavigation(state, paged);
  useSectionTracking(selected, initialSectionId, paged, state.setActiveSectionId);
  useLandOnTarget(initialSectionId, query, selected.id, mark);
  useChapterCertification(selected, certifiedState, onLastPage, footerRef, setFreshStamp);
  const markFor = (scope: string) => mark && mark.scope === scope ? mark.term : "";

  // On a phone held upright the page is one screen (app/ui/pf-screen.tsx), its search strip pinned at the body's top. A
  // chapter or section is its own history entry on this mounted page: a fresh screen, so Back finds each entry's scroll.
  return <HovercardContext.Provider value={state.hovercards}><main className="rules-page shell page-shell"><PfScreen key={`${initialChapterId}/${initialSectionId}`}>
    <SectionHeader eyebrow="Official game guide" title="Full rules." intro="Find a chapter, search a term, and get back to the table." art={headerArt} />
    <RulesTools query={query} onQuery={setQuery} selected={selected} certified={certifiedState.certified} onChapter={chooseChapter} />
    {!query && <PocketReference onOpen={openPocket} folded={paged} />}
    {query ? <SearchResults query={query} hits={hits} onHit={chooseHit} /> :
      <div className="rules-layout" id="rule-reader">
        <ChapterIndex selected={selected} activeSectionId={activeSectionId} certifiedState={certifiedState} onChapter={chooseChapter} onSection={chooseSection} />
        <article className="rule-article paper-stack">
          <header>
            <span>Chapter {chapterNumber(selected)} · about {readingMinutes(selected)} min read</span>
            {/* The page heading is "Full rules." above; a chapter is the next level down. */}
            <h2 className="rule-article-title" tabIndex={-1}>{selected.title}</h2>
            {certifiedState.certified.has(selected.id) && <span className="chapter-certified-tab">Certified reader</span>}
          </header>
          {selected.sections.length > 0 && <details className="rule-section-picker"><summary>Sections in this chapter</summary><nav className="rule-section-nav" aria-label={`${selected.title} sections`}><SectionButtons selected={selected} activeSectionId={activeSectionId} onSection={chooseSection} /></nav></details>}
          {view.showIntro && <RichRuleBlocks blocks={selected.intro.slice(introFrom, introTo)} from={introFrom} scope={INTRO_KEY} mark={markFor(INTRO_KEY)} />}
          {view.shown.map((section) => <RuleSectionView key={section.id} chapter={selected} section={section} mark={markFor(section.id)} onCopyLink={(target) => void copySectionLink(selected.id, target, pushToast)} />)}
          {view.pageSection && <SectionPager noun="Section" at={view.at} count={selected.sections.length} nextTitle={selected.sections[view.at + 1]?.title} onStep={(at) => chooseSection(selected.sections[at].id)} />}
          {parts.length > 1 && <SectionPager noun="Part" at={state.partAt} count={parts.length} onStep={choosePart} />}
          {onLastPage && <ChapterFooter selected={selected} isCertified={certifiedState.certified.has(selected.id)} fresh={freshStamp === selected.id} footerRef={footerRef} onChapter={chooseChapter} />}
        </article>
      </div>}
  </PfScreen></main></HovercardContext.Provider>;
}
