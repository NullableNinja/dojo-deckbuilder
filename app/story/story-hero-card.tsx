// Story's first-visit hero card (content/hero-cards.json, Overhaul v2, W1-14), loaded lazily by the chapter picker
// (app/story/story-arc.tsx) so the copy stays out of the Story board's chunk. It carries the page's one Play button
// while it is up: the picker hides its dock until the card is played or put away.
import heroCards from "../../content/hero-cards.json";
import { HeroCard } from "../ui/hero-card";
import "../ui/hero-card.css";

export default function StoryHeroCard({ onPlay, onDismiss }: { onPlay: () => void; onDismiss: () => void }) {
  const copy = heroCards.storyFirstVisit;
  return <HeroCard id="story-hero" title={copy.title} body={copy.body} action={copy.button} onAction={onPlay} onDismiss={onDismiss} />;
}
