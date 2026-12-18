// Story Mode v2 art lookup (framework §2.6): fighters' names and sprites, scene backdrops and chapter title art, each with
// a placeholder when the art is missing, so every screen works with no story art at all. Presentation only.
// Cards are the Second Printing's, the printing Story Mode deals (app/story/story-package.ts sagaCatalog): it reuses catalog
// IDs for different cards, so a card is always looked up in that printing's game data, never in app/data/cards.json.
// Fighters are the same in both.
import { useSyncExternalStore } from "react";
import sagaCardIndex from "virtual:saga-cards";
import { artistUrl, fighterIllustrationUrl, presentationSlug, type ArtCard } from "../cards/card-art";
import { resolveSprite, type PoseId, type ResolvedSprite } from "../mat/fighter-sprites";
import type { Names } from "./story-view.ts";
import landmarkLabels from "../assets/story/boards/landmark-labels.json" with { type: "json" };
import { softFailure } from "../platform/soft-failure.ts";

type CatalogCard = ArtCard & { cardType?: string; subtype?: string | null; fpCost?: number | null; focusValue?: number | null; zone?: string | null; timing?: string | null; rulesText?: string | null; flavorText?: string | null; stats?: Record<string, unknown> | null };
/** Story Mode's cards by catalog ID: the faces of the Second Printing game data its bouts are dealt from (fighters
 * included), built at build time (vite.config.ts) so the board does not download the rules runtime. */
let byId: Map<string, CatalogCard> | null = null;
const cards = () => (byId ??= new Map((sagaCardIndex.cards as CatalogCard[]).map((card) => [card.catalogId, { ...card, ...cardText?.[card.catalogId] }])));

// The cards' printed words (rules text, flavour) are half the index, and the board paints without them: they load as
// their own file as soon as this module runs, so they are in long before a player opens a card. Until then a card
// shows its face without its words; a screen that prints them re-renders when they arrive (useSagaCardText).
type CardText = Record<string, { rulesText?: string | null; flavorText?: string | null }>;
let cardText: CardText | null = null;
let textLoad: Promise<void> | null = null;
const textListeners = new Set<() => void>();
function loadCardText() {
  textLoad ??= import("virtual:saga-card-text").then(
    (module) => { cardText = module.default; byId = null; for (const listener of textListeners) listener(); },
    (error) => { textLoad = null; softFailure("story-card-text", error); },
  );
  return textLoad;
}
loadCardText();
function watchCardText(listener: () => void) {
  textListeners.add(listener);
  if (!cardText) void loadCardText(); // a failed load (offline, a stale build) is tried again by the next screen that needs it
  return () => { textListeners.delete(listener); };
}
/** Whether the cards' words have loaded. A screen that prints a card's rules or flavour calls it to re-render when they do. */
export const useSagaCardText = () => useSyncExternalStore(watchCardText, () => cardText !== null, () => false);
const BACKDROPS = import.meta.glob<string>("../assets/locations/backdrops/*.webp", { eager: true, query: "?url&no-inline", import: "default" });
// Every Story picture by its path under app/assets/story (docs/content/README.md, the Story art drop-in folders):
// chapter title art (campaigns/NNN/…), covers, boards, event art, vignettes, stamps, pegs and story backdrops. Only
// URLs are bundled; the pictures load when a screen shows them.
const CHAPTER_ART = import.meta.glob<string>("../assets/story/**/*.webp", { eager: true, query: "?url&no-inline", import: "default" });

/**
 * `VITE_STORY_NO_ART=1` (the no-art audit, npm run audit:story -- --no-art) draws every screen as if no story art
 * existed: no sprites, portraits, backdrops, chapter art or card pictures, only the placeholders (SM2-112). A production
 * build never sets it, so the check is compiled away.
 */
const NO_ART = import.meta.env.VITE_STORY_NO_ART === "1";

/** A catalog card by id (a fighter, or a card an option offers). */
export const sagaCard = (id: string | null | undefined): CatalogCard | null => (id ? cards().get(id) ?? null : null);

/** Printed names for the screens; an id with no card (a supporting-cast speaker) reads as itself, tidied. */
export const sagaNames: Names = {
  fighter: (id) => sagaCard(id)?.name ?? tidy(id),
  card: (id) => sagaCard(id)?.name ?? tidy(id),
};
function tidy(id: string) {
  return id.replace(/^(?:STORY|NPC)-/, "").replace(/^DDB-[A-Z]+-[A-Z]+-/, "").toLowerCase().replace(/(^|[-_ ])(\w)/g, (_, gap: string, letter: string) => `${gap ? " " : ""}${letter.toUpperCase()}`);
}

/** A fighter's sprite in a pose: the drawn pose, its stand-in, the portrait, or nothing (the screen draws a silhouette). */
export function sagaSprite(id: string | null | undefined, pose: PoseId = "ready-stance"): ResolvedSprite & { name: string } {
  const card = sagaCard(id);
  if (!card || NO_ART) return { url: undefined, source: "portrait", pose: null, name: id ? sagaNames.fighter(id) : "" };
  return { ...resolveSprite(card, pose), name: card.name };
}

/** A fighter's portrait for small places (the board's peg, the VS card). */
export const sagaPortrait = (id: string | null | undefined) => {
  const card = NO_ART ? null : sagaCard(id);
  return card ? fighterIllustrationUrl(card) ?? resolveSprite(card, "ready-stance").url : undefined;
};

/** A scene backdrop by its location id (app/assets/locations/backdrops), or undefined for the paper placeholder. The
 * portrait Story backdrops (app/assets/story/backdrops) are read with sagaStoryArt("backdrops", id). */
export const sagaBackdrop = (id: string | null | undefined) => (id && !NO_ART ? BACKDROPS[`../assets/locations/backdrops/${id}.webp`] : undefined);

/** The Story art folders a picture can be dropped in (app/assets/story/<kind>/<id>.webp). */
export type StoryArtKind = "covers" | "boards" | "events" | "vignettes" | "stamps" | "pegs" | "pieces" | "backdrops" | "acting";
/** A Story picture by kind and id (an arc's cover by arc id, a board by chapter or board id, an event's art by event
 * id…), or undefined for the screen's placeholder. */
export const sagaStoryArt = (kind: StoryArtKind, id: string | null | undefined) => (id && !NO_ART ? CHAPTER_ART[`../assets/story/${kind}/${id}.webp`] : undefined);

/** A chapter's title art by its path under app/assets/story ("campaigns/001/001-chapter-1", "covers/arc-parry"), or
 * undefined for the placeholder. */
export const sagaChapterArt = (id: string | null | undefined) => (id && !NO_ART ? CHAPTER_ART[`../assets/story/${id}.webp`] : undefined);

type BoardLandmark = [label: string, x: number, y: number, width: number];
const boardLandmarks = landmarkLabels as unknown as Record<string, BoardLandmark[]>;

export function sagaBoardArt(chapter: string, path: string | undefined) {
  const image = sagaChapterArt(path);
  const compact = path ? sagaChapterArt(`${path}-540`) : undefined;
  return { image, compact, landmarks: image ? boardLandmarks[chapter] ?? [] : [] };
}

export function sagaPeg(protagonist: string) {
  const fighter = sagaCard(protagonist);
  return (fighter && sagaStoryArt("pegs", presentationSlug(fighter.name))) || sagaStoryArt("pegs", "neutral");
}

/** A location id as words, for a placeholder or a caption ("first-aid-classroom" → "First aid classroom"). */
export const sagaPlaceName = (id: string) => id.replace(/-/g, " ").replace(/^./, (letter) => letter.toUpperCase());

/** A card's printed picture (the Second Printing card's art; a fighter's portrait), or undefined for the paper stand-in. */
export const sagaCardArt = (id: string): string | undefined => {
  const card = NO_ART ? null : sagaCard(id);
  return card ? artistUrl(card) : undefined;
};

export type SagaCardFacts = { id: string; name: string; typeLine: string; stats: { label: string; value: string }[]; rules: string | null; flavor: string | null };

/** What a card says, as text: its type line, cost, Focus, zone and timing, rules text and flavour (from the catalog). */
export function sagaCardFacts(id: string): SagaCardFacts {
  const card = sagaCard(id);
  if (!card) return { id, name: sagaNames.card(id), typeLine: "Card", stats: [], rules: null, flavor: null };
  const given = (value: unknown) => value != null && value !== "" && value !== "—";
  const fighter = card.cardType === "Character" && card.stats ? Object.entries(card.stats).filter(([, value]) => given(value)).map(([label, value]) => ({ label: label.replace(/^Starting /, ""), value: String(value) })) : [];
  const stats = [
    ...fighter,
    given(card.fpCost) ? { label: "Cost", value: `${card.fpCost} FP` } : null,
    given(card.focusValue) ? { label: "Focus", value: String(card.focusValue) } : null,
    given(card.zone) ? { label: "Zone", value: String(card.zone) } : null,
    given(card.timing) && !fighter.length ? { label: "Timing", value: String(card.timing) } : null,
  ].filter(Boolean) as { label: string; value: string }[];
  const typeLine = [card.cardType, card.subtype && card.subtype !== card.cardType ? card.subtype : null].filter(Boolean).join(" · ") || "Card";
  return { id, name: card.name, typeLine, stats, rules: card.rulesText?.trim() || null, flavor: card.flavorText?.trim() || null };
}
