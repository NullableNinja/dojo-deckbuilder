// The Story page: the Paper-Fu world backstory (owner decision 157), read from content/world-story.json.
// Chapters are addressed by their stable section IDs, never by paragraph position. One chapter per page, read left to
// right (app/ui/page-tabs.tsx): the contents card picks a chapter, and swipes, the trackpad, the ‹ › counter or "Next
// chapter" turn the page. The chapter being read is remembered for the visit.
import type { KeyboardEvent } from "react";
import worldStory from "../../content/world-story.json" with { type: "json" };
import { keyedTab } from "../ui/pager-swipe";
import { PagerSteps, usePageTab, usePager, type PageTab } from "../ui/page-tabs";
import { paperScrollBehavior } from "../ui/paper-toast-context";
import { SectionHeader } from "../ui/section-header";
import "./backstory-page.css";

type StorySection = { id: string; title: string; paragraphs: string[] };
const CHAPTERS: StorySection[] = worldStory.sections;
const CHAPTER_TABS: PageTab<string>[] = CHAPTERS.map((chapter) => ({ id: chapter.id, label: chapter.title }));
const CHAPTER_TITLES = CHAPTERS.map((chapter) => chapter.title);
const CHAPTER_WORDS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const PANEL_ID = "story-chapter-panel";
const tabId = (chapter: StorySection) => `story-tab-${chapter.id}`;

function chapterNumber(index: number) {
  return String(index + 1).padStart(2, "0");
}

/** On a phone the chapter sits below the contents: bring it up when it starts in the lower half of the screen. */
function revealChapter() {
  window.requestAnimationFrame(() => {
    const panel = document.getElementById(PANEL_ID);
    if (panel && panel.getBoundingClientRect().top > window.innerHeight / 2) panel.scrollIntoView({ behavior: paperScrollBehavior(), block: "start" });
  });
}

/** The contents card, which is also the chapter tabs: arrow keys, Home and End move along them. */
function StoryContents({ at, onChoose }: { at: number; onChoose: (index: number, fromKeyboard: boolean) => void }) {
  const move = (event: KeyboardEvent<HTMLButtonElement>) => {
    const next = keyedTab(event.key, at, CHAPTERS.length);
    if (next < 0) return;
    event.preventDefault();
    onChoose(next, true);
    document.getElementById(tabId(CHAPTERS[next]))?.focus();
  };
  return <div className="story-contents paper-stack">
    <i className="fastener tape-strip story-tape" aria-hidden="true" />
    <div className="story-contents-head">
      <span className="eyebrow">The case file · {CHAPTERS.length} chapters</span>
      <h2>The earliest Paper&#8209;Fu schools disagreed about almost everything.</h2>
    </div>
    <div className="story-contents-tabs" role="tablist" aria-label="Chapters">{CHAPTERS.map((chapter, index) => <button key={chapter.id} type="button" role="tab" id={tabId(chapter)} aria-selected={index === at} aria-controls={PANEL_ID} tabIndex={index === at ? 0 : -1} className={index === at ? "is-on" : ""} onClick={() => onChoose(index, false)} onKeyDown={move}>
      <span aria-hidden="true">{chapterNumber(index)}</span>{chapter.title}
    </button>)}</div>
  </div>;
}

function StoryChapter({ chapter, index }: { chapter: StorySection; index: number }) {
  return <article className={`story-chapter paper-stack${index === 0 ? " is-opening" : ""}${index % 2 ? " is-tilted" : ""}`} aria-labelledby={`${chapter.id}-title`}>
    <header>
      <span className="story-chapter-number" aria-hidden="true">{chapterNumber(index)}</span>
      <span className="eyebrow">Chapter {CHAPTER_WORDS[index] ?? index + 1}</span>
      <h2 id={`${chapter.id}-title`}>{chapter.title}</h2>
    </header>
    <div className="story-chapter-text">{chapter.paragraphs.map((paragraph) => <p key={paragraph.slice(0, 48)}>{paragraph}</p>)}</div>
  </article>;
}

export function StoryPage({ art, goldenRule, onPlay }: { art: string; goldenRule: string; onPlay: () => void }) {
  const [chapterId, setChapterId] = usePageTab(CHAPTER_TABS, "dojo-backstory-chapter");
  const at = Math.max(0, CHAPTERS.findIndex((chapter) => chapter.id === chapterId));
  const pager = usePager({ labels: CHAPTER_TITLES, at, onTurn: (index) => setChapterId(CHAPTERS[index].id) });
  const choose = (index: number, fromKeyboard: boolean) => {
    pager.turnTo(index, false);
    if (!fromKeyboard) revealChapter();
  };
  const chapter = CHAPTERS[at];
  const next = CHAPTERS[at + 1];
  return <main className="page-shell shell story-page">
    <SectionHeader eyebrow="The Backstory" title="The field test was approved. The filing cabinet was not." intro="How a dozen self-certified schools became a registered art, a Dojo with a leaky roof and a copier with opinions." art={art} />
    <StoryContents at={at} onChoose={choose} />
    <div className="story-pager">
      <PagerSteps labels={CHAPTER_TITLES} at={at} onStep={(index) => pager.turnTo(index, true)} />
      <div {...pager.panelProps} key={chapter.id} className={`story-chapter-page${pager.slideClass}`} role="tabpanel" id={PANEL_ID} aria-labelledby={tabId(chapter)} tabIndex={-1}>
        <StoryChapter chapter={chapter} index={at} />
        {next && <button type="button" className="button ghost story-next" onClick={() => pager.turnTo(at + 1, true)}>Next chapter: {next.title} <span aria-hidden="true">→</span></button>}
      </div>
      {pager.announcement}
    </div>
    <section className="golden-rule-card paper-stack"><div><span className="eyebrow">The Golden Rule</span><h2>The card wins.</h2></div><p>{goldenRule}</p><span className="golden-stamp" aria-hidden="true">!</span></section>
    <section className="story-cta paper-stack"><div><span className="eyebrow">Enough lore?</span><h2>Go make the Department regret funding this.</h2></div><button className="button primary" onClick={onPlay}>Set up the first fight →</button></section>
  </main>;
}
