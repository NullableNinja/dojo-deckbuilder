// How a chapter is named on Story's screens: "Ch 2 · The Equipment Tag" inside an arc of several chapters, and the title
// alone for a case (an arc told on one board, docs/story/rebuild-2026-12.md), where "Ch 1" says nothing and costs a
// phone's header a second line.

/** The chapter's label, given its arc's chapter ids (in order), its id and its title. */
export function chapterLabel(arcChapters: readonly string[], chapterId: string, title: string): string {
  if (arcChapters.length <= 1) return title;
  return `Ch ${arcChapters.indexOf(chapterId) + 1} · ${title}`;
}
