// Scenes to read again (the Night Book's replays, folded into the Arc Ledger's Highlight Binder): every story scene a
// player has seen, by arc and chapter, in story order. A chapter's scenes are its story stops and its boss's face-off and
// win, named by its chapter.json (the outline: no script is loaded to list them). Seen means the Saga noted the scene
// (seen.scenes, the Classic boards' read scenes included), a saved run completed it, or the chapter is won. Pure.

/** What the shelf reads from a chapter's outline. */
type Outline = { id: string; title: string; storyStops?: { scene: string }[]; bouts?: { boss?: { scene?: string; onWin?: string } } };
type Pkg = { arcs: Map<string, { id: string; title: string; protagonistId: string; chapters: string[] }>; chapters: Map<string, Outline>; meta?: { saga?: { arcs?: string[] } } };
type SagaRead = { arcs: Record<string, { chapters?: Record<string, { won?: boolean }> }>; seen: { scenes: string[]; replayScenes?: string[] } };

export type SceneEntry = { sceneId: string; label: string };
export type SceneChapter = { arcId: string; chapterId: string; number: number; title: string; scenes: SceneEntry[] };
type SceneArc = { arcId: string; title: string; protagonistId: string; chapters: SceneChapter[] };

/** A scene's place in its chapter, from its id's last part ("parry-1.pre-boss" → "Before the boss"). */
const LABELS: Record<string, string> = { open: "Opening", mid: "Midway", "pre-boss": "Before the boss", vs: "Face-off", won: "Won" };

/** The scenes a chapter can replay, in the order they play. */
function chapterScenes(chapter: Outline): SceneEntry[] {
  const ids = [...(chapter.storyStops ?? []).map((stop) => stop.scene), chapter.bouts?.boss?.scene, chapter.bouts?.boss?.onWin].filter((id): id is string => Boolean(id));
  return [...new Set(ids)].map((sceneId, index) => ({ sceneId, label: LABELS[sceneId.split(".").at(-1) ?? ""] ?? `Scene ${index + 1}` }));
}

/** Every arc with a scene seen, each chapter with the scenes seen in it. */
export function sceneShelf(pkg: Pkg, saga: SagaRead, savedRunScenes: readonly string[] = []): SceneArc[] {
  const seen = new Set([...saga.seen.scenes, ...(saga.seen.replayScenes ?? []), ...savedRunScenes]);
  const order = pkg.meta?.saga?.arcs ?? [...pkg.arcs.keys()];
  return order.map((arcId) => pkg.arcs.get(arcId)).filter((arc): arc is NonNullable<typeof arc> => Boolean(arc)).map((arc) => ({
    arcId: arc.id, title: arc.title, protagonistId: arc.protagonistId,
    chapters: arc.chapters.map((chapterId, index) => {
      const chapter = pkg.chapters.get(chapterId);
      const won = Boolean(saga.arcs[arc.id]?.chapters?.[chapterId]?.won);
      const scenes = chapter ? chapterScenes(chapter).filter((entry) => won || seen.has(entry.sceneId)) : [];
      return { arcId: arc.id, chapterId, number: index + 1, title: chapter?.title ?? chapterId, scenes };
    }).filter((chapter) => chapter.scenes.length),
  })).filter((arc) => arc.chapters.length);
}

/** How many scenes the shelf holds. */
export const sceneCount = (shelf: SceneArc[]) => shelf.reduce((sum, arc) => sum + arc.chapters.reduce((total, chapter) => total + chapter.scenes.length, 0), 0);
