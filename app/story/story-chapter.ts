// A Story bout's chapter, for the replay rule (content/packs.json earnRules.storyReplay): the receipt names the chapter,
// winning its boss finishes it, and `finishedBefore` says the Saga already has it won (a win from before the career
// counted finishes). Tiny and dependency-free, so the board, the mat launch and the bout worker share it.
export const boutChapter = (bout: { kind?: string; chapterId?: string; chapterWon?: boolean }): { chapter?: string; finishes?: boolean; finishedBefore?: number } =>
  bout.chapterId ? { chapter: bout.chapterId, ...(bout.kind === "boss" ? { finishes: true } : {}), ...(bout.chapterWon ? { finishedBefore: 1 } : {}) } : {};
