// How a chapter is named on Story's screens: "Ch 2 · The Equipment Tag" inside an arc of several chapters, and the title
// alone for a case (an arc told on one board, docs/story/rebuild-2026-12.md), where "Ch 1" says nothing and costs a
// phone's header a second line; and an arc's progress in words, since ★ means Gold Stars alone (W1-14).

/** The chapter's label, given its arc's chapter ids (in order), its id and its title. */
export function chapterLabel(arcChapters: readonly string[], chapterId: string, title: string): string {
  if (arcChapters.length <= 1) return title;
  return `Ch ${arcChapters.indexOf(chapterId) + 1} · ${title}`;
}

/** A cover's progress: "1 of 4 chapters", or "Open" / "Won" for a one-chapter case, which a phone's cover fits on one line. */
export function arcProgressWords(arc: { won: number; chapters: readonly unknown[] }): string {
  if (arc.chapters.length === 1) return arc.won ? "Won" : "Open";
  return `${arc.won} of ${arc.chapters.length} chapters`;
}
