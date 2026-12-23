// A Story bout's event and its chapter. The chapter is for the replay rule (content/packs.json earnRules.storyReplay): the receipt names the chapter,
// winning its boss finishes it, and `finishedBefore` says the Saga already has it won (a win from before the career
// counted finishes), `slot` which fight of the chapter it is (each pays in full once), and `act` the chapter's act (its pay
// scale, earnRules.storyActs). Tiny and dependency-free, so the board, the mat launch and the bout worker share it.
/** The event kind a Story Mode v2 bout files under (app/result/match-events.ts). */
export const SAGA_EVENT = "saga";

export const boutChapter = (bout: { kind?: string; chapterId?: string; chapterWon?: boolean; slot?: string; act?: string | null }): { chapter?: string; finishes?: boolean; finishedBefore?: number; slot?: string; act?: string } =>
  bout.chapterId ? { chapter: bout.chapterId, ...(bout.kind === "boss" ? { finishes: true } : {}), ...(bout.chapterWon ? { finishedBefore: 1 } : {}), ...(bout.slot ? { slot: bout.slot } : {}), ...(bout.act ? { act: bout.act } : {}) } : {};

/**
 * A Story bout's event, however it is played (the mat, Watch, Brief, Quick-file): its kind, its key, its chapter, and
 * `filesPersonnel`, since a Story bout is a whole fight of the player's fighter even though it starts from a position
 * (the run's HP carried in), so it counts toward that fighter's Personnel File and seals (app/career/personnel-filing.ts).
 */
export const storyBoutEvent = (bout: Parameters<typeof boutChapter>[0], id: string) => ({ kind: SAGA_EVENT, id, filesPersonnel: true as const, ...boutChapter(bout) });
