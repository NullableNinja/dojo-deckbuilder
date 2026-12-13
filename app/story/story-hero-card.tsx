// Story's first-visit hero card (content/hero-cards.json, Overhaul v2), loaded lazily by the chapter picker
// (app/story/story-home.tsx) so the copy stays out of the Story board's chunk.
import heroCards from "../../content/hero-cards.json";
import { HeroCard } from "../ui/hero-card";
import { useFirstVisit } from "../ui/first-visit";
import type { RunEnv } from "./story-view.ts";

/** Story's first-visit hero card (content/hero-cards.json): "Begin: The Dish" opens the first arc's first chapter. */
export default function StoryHeroCard({ env, fresh, onPlay }: { env: RunEnv; fresh: boolean; onPlay: (arcId: string, chapterId: string) => void }) {
  const [firstVisit, dismiss] = useFirstVisit("story-hero");
  const arc = [...env.pkg.arcs.values()].find((entry) => !entry.opensAfter) as { id: string; chapters: string[] } | undefined;
  if (!firstVisit || !fresh || !arc?.chapters.length) return null;
  const copy = heroCards.storyFirstVisit;
  return <HeroCard id="story-hero" title={copy.title} body={copy.body} action={copy.button} onAction={() => { dismiss(); onPlay(arc.id, arc.chapters[0]); }} onDismiss={dismiss} />;
}
