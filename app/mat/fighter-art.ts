// Fighter portraits (presentation only): each fighter's illustration by name, the Fundamentals' examiners by their actor
// pack, and which portraits face left. Split from app/cards/card-art.ts so Home and the shell show fighters without the map of
// every card picture (docs/performance-audit.md); card-art.ts re-exports all of it.
import facing from "../assets/fighters/facing.json";
import { EXAMINER_ACTORS } from "./examiner-actors";

export type ArtCard = { name: string; catalogId: string; image?: string | null; cardType?: string; edition?: string };

// The roster's portraits, and those of fighters dropped in content/additions/fighters/<slug>/ (docs/content/README.md).
const fighterIllustrationModules = import.meta.glob<string>(["../assets/fighters/*/portrait.webp", "../../content/additions/fighters/*/portrait.webp"], { eager: true, query: "?url", import: "default" });
const FIGHTER_ILLUSTRATION_BY_SLUG = Object.fromEntries(
  Object.entries(fighterIllustrationModules).map(([path, url]) => [path.split("/").at(-2), url]),
);

// Fighter art drawn facing left (app/assets/fighters/facing.json), by image URL.
const FACES_LEFT = new Set(facing.portraits.map((slug) => FIGHTER_ILLUSTRATION_BY_SLUG[slug]).filter(Boolean));

/**
 * Spread onto a fighter's <img> wherever two fighters face each other: art drawn facing left is marked, and
 * app/ui/globals.css turns it to face right before the page's own mirroring of the right-hand fighter.
 */
export function facingProps(url: string | undefined): { "data-faces"?: "left" } {
  return url && FACES_LEFT.has(url) ? { "data-faces": "left" } : {};
}

/** A fighter's portrait by its folder name in app/assets/fighters (the Desk's tiles). */
export const fighterPortraitUrl = (slug: string): string | undefined => FIGHTER_ILLUSTRATION_BY_SLUG[slug];

export function presentationSlug(value: string) {
  return value.toLocaleLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

// The Fundamentals' examiners are drawn with the Forge actor packs: their ready pose is their portrait.
const actorReadyModules = import.meta.glob<string>("../assets/forge/actors-runtime/*/ready.webp", { eager: true, query: "?url", import: "default" });
const ACTOR_READY = Object.fromEntries(Object.entries(actorReadyModules).map(([path, url]) => [path.split("/").at(-2)!, url]));
const EXAMINER_PORTRAITS: Record<string, string> = Object.fromEntries(EXAMINER_ACTORS.flatMap(([slug, actor]) => ACTOR_READY[actor] ? [[slug, ACTOR_READY[actor]]] : []));

export function fighterIllustrationUrl(card: ArtCard): string | undefined {
  const slug = presentationSlug(card.name);
  return FIGHTER_ILLUSTRATION_BY_SLUG[slug] ?? EXAMINER_PORTRAITS[slug];
}
