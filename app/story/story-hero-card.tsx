// Story's first-visit hero card (content/hero-cards.json, Overhaul v2), loaded lazily by the chapter picker
// (app/story/story-home.tsx) so the copy stays out of the Story board's chunk.
import heroCards from "../../content/hero-cards.json";
import { useFirstVisit } from "../ui/first-visit";
import "../ui/hero-card.css";

/** The introductory note leaves chapter launch to the picker’s action dock. */
export default function StoryHeroCard({ fresh }: { fresh: boolean }) {
  const [firstVisit, dismiss] = useFirstVisit("story-hero");
  if (!firstVisit || !fresh) return null;
  const copy = heroCards.storyFirstVisit;
  return <section className="hero-card" aria-labelledby="story-hero-title">
    <h2 id="story-hero-title">{copy.title}</h2><p>{copy.body}</p>
    <button type="button" className="button ghost" onClick={dismiss}>Dismiss introduction</button>
  </section>;
}
