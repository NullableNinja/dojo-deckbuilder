// The Story page: the Paper-Fu world backstory (owner decision 157), read from content/world-story.json.
// Chapters are addressed by their stable section IDs, never by paragraph position. One chapter per page, read left to
// right (app/ui/page-tabs.tsx): swipes, the trackpad, the ‹ › counter or "Next chapter" turn the page, and the Chapters
// sheet jumps to any chapter (design study W2-22). The chapter being read is remembered for the visit, and the page
// opens on it.
import { useEffect, useState } from "react";
import worldStory from "../../content/world-story.json" with { type: "json" };
import { FileSheet } from "../ui/file-sheet";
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
const READER_ID = "story-reader";

function chapterNumber(index: number) {
  return String(index + 1).padStart(2, "0");
}

/** Bring the chapter, with its bar and counter, to the top: at once when the page opens on it, gently when it is chosen. */
function showChapter(behavior: ScrollBehavior) {
  window.requestAnimationFrame(() => document.getElementById(READER_ID)?.scrollIntoView({ behavior, block: "start" }));
}

/** Every chapter, numbered, the one being read marked: a tap turns to it and closes the sheet. */
function ChapterSheet({ at, picking, setPicking, onChoose }: { at: number; picking: boolean; setPicking: (open: boolean) => void; onChoose: (index: number) => void }) {
  return <FileSheet open={picking} onClose={() => setPicking(false)} eyebrow={`The case file · ${CHAPTERS.length} chapters`} title="Chapters" className="story-chapter-sheet">
    <ol className="story-chapter-list">{CHAPTERS.map((chapter, index) => <li key={chapter.id}>
      <button type="button" aria-current={index === at ? "true" : undefined} onClick={() => { setPicking(false); onChoose(index); }}>
        <span aria-hidden="true">{chapterNumber(index)}</span>{chapter.title}{index === at && <small>Reading</small>}
      </button>
    </li>)}</ol>
  </FileSheet>;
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

export function StoryPage({ art, onPlay }: { art: string; onPlay: () => void }) {
  const [chapterId, setChapterId] = usePageTab(CHAPTER_TABS, "dojo-backstory-chapter");
  const [picking, setPicking] = useState(false);
  const at = Math.max(0, CHAPTERS.findIndex((chapter) => chapter.id === chapterId));
  const pager = usePager({ labels: CHAPTER_TITLES, at, onTurn: (index) => setChapterId(CHAPTERS[index].id) });
  // A returning reader lands on their chapter, not on the header above it.
  useEffect(() => { if (at > 0) showChapter("instant"); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const choose = (index: number) => {
    pager.turnTo(index, false);
    showChapter(paperScrollBehavior());
  };
  const chapter = CHAPTERS[at];
  const next = CHAPTERS[at + 1];
  return <main className="page-shell shell story-page">
    <SectionHeader page="Backstory" eyebrow="The Backstory" title="Approved. Not filed." intro="How a dozen self-certified schools became a registered art, a Dojo with a leaky roof and a copier with opinions." art={art} />
    <div className="story-pager" id={READER_ID}>
      <div className="story-chapter-bar">
        <span className="eyebrow">The case file · {CHAPTERS.length} chapters</span>
        <button type="button" className="button ghost story-chapters-button" aria-haspopup="dialog" onClick={() => setPicking(true)}>Chapters</button>
      </div>
      <PagerSteps labels={CHAPTER_TITLES} at={at} onStep={(index) => pager.turnTo(index, true)} />
      <div {...pager.panelProps} key={chapter.id} className={`story-chapter-page${pager.slideClass}`} role="region" id={PANEL_ID} aria-labelledby={`${chapter.id}-title`} tabIndex={-1}>
        <StoryChapter chapter={chapter} index={at} />
        {next && <button type="button" className="button ghost story-next" onClick={() => pager.turnTo(at + 1, true)}>Next chapter: {next.title} <span aria-hidden="true">→</span></button>}
      </div>
      {pager.announcement}
    </div>
    <ChapterSheet at={at} picking={picking} setPicking={setPicking} onChoose={choose} />
    <section className="story-cta paper-stack"><div><span className="eyebrow">Enough lore?</span><h2>Go make the Department regret funding this.</h2></div><button className="button primary" onClick={onPlay}>Set up the first fight →</button></section>
  </main>;
}
