// Card collection read model (presentation only).
//
// The single place the website asks "where does this card come from?" and "does this player own it?".
// Cards are unlocked by playing, never bought. There are two kinds of unlock source:
//   - packs: the every-profile starter pack (content/packs.json) and the themed booster series
//     (content/editions/second-printing/series.json) whose packs only ever hold cards you do not own yet;
//   - rosters: every Character and every Boss Profile, which unlock with Clearance Levels and series.
// Ownership comes from the career store (app/career/career.ts) through one of two views:
//   - "career" (My Collection): the player's own cards. Without a working career (storage blocked, or a
//     record from a newer version) it becomes a free preview of a brand-new profile, never saved.
//   - "open-dojo": the full catalog is on loan. Everything is owned and matches earn nothing.
// Pages call readCollection() and never learn where ownership came from.
import packsJson from "../../content/packs.json" with { type: "json" };
import { FIGHTER_CARDS } from "../cards/card-index.ts";
import { SECOND_PRINTING_RUNTIME_CARDS } from "../cards/runtime-card-index.ts";
import { economyCards } from "../../engine/economy/collection.mjs";
import { economy, type CareerSnapshot, type CareerState, type SeriesStatus, type SeriesLook } from "../career/career.ts";

type UnlockSourceKind = "starter" | "booster" | "roster";
export type UnlockSource = {
  id: string;
  kind: UnlockSourceKind;
  name: string;
  tagline: string;
  /** "every-profile" sources are issued on day one. */
  grant?: string;
  /** Clearance Level at which a booster series opens, from the level track. */
  unlockLevel?: number;
  catalogIds: string[];
  /** A Second Printing series' bag colours and stamp (series.json `look`). */
  look?: SeriesLook | null;
};
type CollectionView = "career" | "open-dojo";
/**
 * How a card looks in the Collection and the Card Library (never in a match, a preview or the dossier's large face):
 * "filed" (you own it: full colour and a FILED stamp), "unfiled" (not yet: muted art, a dashed outline and a tab),
 * "issued" (everyone owns it from day one: no mark) or "loan" (Open Dojo: no mark).
 */
export type OwnershipLook = "filed" | "unfiled" | "issued" | "loan";
/** "career": a saved collection. "preview": a new recruit's collection, nothing saved. "open-dojo": everything. */
type CollectionMode = "career" | "preview" | "open-dojo";
type CollectionSnapshot = {
  view: CollectionView;
  mode: CollectionMode;
  label: string;
  summary: string;
  owns: (catalogId: string) => boolean;
  /** Held in foil (career collections only). */
  foil: (catalogId: string) => boolean;
  /** The ownership look for any collection key (First Printing IDs and Second Printing "SP:" keys). */
  look: (key: string) => OwnershipLook;
  /** The career behind the view (a throwaway recruit in preview, null in Open Dojo). */
  career: CareerState | null;
  /** Per-series state for the career or preview profile. */
  series: Map<string, SeriesStatus>;
};


type RawRoster = { deck: string; starting: { catalogId: string }[] };
type RawPacks = {
  status: string;
  unlockables: { characters: RawRoster; bosses: RawRoster };
  boosterRules: { cardsPerPack: number };
  levelTrack: { levels: { level: number; rewards: { kind: string; pack?: string }[] }[] };
  packs: { id: string; kind: "starter" | "booster"; name: string; tagline: string; grant?: string; cards: { catalogId: string }[] }[];
};
type RawCard = { catalogId: string; deck: string };

const raw = packsJson as unknown as RawPacks;
// The roster cards, as the economy files them (engine/economy/collection.mjs economyCards): the fighters in packs.json's
// Character deck, and the Second Printing's Boss Profiles in its Boss Profile deck, each in its own catalog order.
const cards = economyCards(packsJson, { fighters: FIGHTER_CARDS, printed: SECOND_PRINTING_RUNTIME_CARDS }) as RawCard[];

const unlockLevelByPack = new Map<string, number>();
raw.levelTrack.levels.forEach(({ level, rewards }) => rewards.forEach((reward) => {
  if (reward.kind === "unlock-booster" && reward.pack && !unlockLevelByPack.has(reward.pack)) unlockLevelByPack.set(reward.pack, level);
}));

const rosterIds = (deck: string) => cards.filter((card) => card.deck === deck).map((card) => card.catalogId);

const { characters, bosses } = raw.unlockables;
const ROSTERS: UnlockSource[] = [
  { id: "roster-fighters", kind: "roster", name: "Fighter roster", tagline: "More fighters report for duty as you play.", catalogIds: rosterIds(characters.deck) },
  { id: "roster-bosses", kind: "roster", name: "Boss profiles", tagline: "Oversized problems, cleared for your table as you play.", catalogIds: rosterIds(bosses.deck) },
];

const UNLOCK_SOURCES: UnlockSource[] = [
  // packs.json holds the every-profile pack (its cards by collection key); the booster series are the economy's.
  ...raw.packs.map((pack) => ({
    id: pack.id,
    kind: pack.kind,
    name: pack.name,
    tagline: pack.tagline,
    grant: pack.grant,
    unlockLevel: unlockLevelByPack.get(pack.id),
    catalogIds: pack.cards.map((card) => card.catalogId),
  })),
  ...ROSTERS,
];

const SOURCE_BY_CARD = new Map<string, UnlockSource>();
UNLOCK_SOURCES.forEach((source) => source.catalogIds.forEach((catalogId) => SOURCE_BY_CARD.set(catalogId, source)));

/** Where a card is unlocked from. Undefined means standard issue: the Starter Deck and Boss decks. */
export const sourceFor = (catalogId: string): UnlockSource | undefined => SOURCE_BY_CARD.get(catalogId);

/** A brand-new profile, for the preview view: built by the same economy, never saved. */
const RECRUIT = economy.newCareer({ profileId: "preview", createdAt: "", rngSeed: 1 });

function ownership(state: CareerState) {
  const owned = economy.ownedCards(state);
  const roster = economy.unlockedRoster(state);
  return (catalogId: string) => !SOURCE_BY_CARD.has(catalogId) || owned.has(catalogId) || roster.characters.has(catalogId) || roster.bosses.has(catalogId);
}

const ISSUED_SOURCES = new Set(["starting", "standard", "every-profile"]);
function looksOf(state: CareerState) {
  const owned = economy.ownedCards(state);
  const roster = economy.unlockedRoster(state);
  return (key: string): OwnershipLook => {
    if (ISSUED_SOURCES.has(economy.unlockSource(key).kind)) return "issued";
    return owned.has(key) || roster.characters.has(key) || roster.bosses.has(key) ? "filed" : "unfiled";
  };
}

const foilsOf = (state: CareerState) => { const foils = economy.ownedFoils(state); return (catalogId: string) => foils.has(catalogId); };
const seriesMap = (state: CareerState) => new Map(economy.seriesStatus(state).map((series) => [series.id, series]));

const OPEN_DOJO: CollectionSnapshot = {
  view: "open-dojo",
  mode: "open-dojo",
  label: "Open Dojo",
  summary: "The full catalog is on loan: every card, fighter and Boss. Matches played in Open Dojo use everything and earn nothing.",
  owns: () => true,
  foil: () => false,
  look: () => "loan",
  career: null,
  series: new Map(),
};

const careerCache = new WeakMap<CareerState, CollectionSnapshot>();

/** The view for a career snapshot. Open Dojo ignores the career; My Collection reads it (or previews). */
export function readCollection(view: CollectionView, career: CareerSnapshot): CollectionSnapshot {
  if (view === "open-dojo" || career.status === "everything") return OPEN_DOJO;
  if (career.status === "career" && career.state) {
    const cached = careerCache.get(career.state);
    if (cached) return cached;
    const snapshot: CollectionSnapshot = {
      view: "career",
      mode: "career",
      label: "My Collection",
      summary: "Every card is playable in every match. Your collection, kept in this browser, is the record of the cards you have filed from packs, the stamps each card earns as you play it, and your foils. Matches pay Merit and Booster Tickets; rip packs to file cards you have not collected yet.",
      owns: ownership(career.state),
      foil: foilsOf(career.state),
      look: looksOf(career.state),
      career: career.state,
      series: seriesMap(career.state),
    };
    careerCache.set(career.state, snapshot);
    return snapshot;
  }
  const state = career.status === "read-only" && career.state ? career.state : RECRUIT;
  return {
    view: "career",
    mode: "preview",
    label: career.status === "read-only" ? "My Collection · read only" : "New recruit preview",
    summary: career.status === "read-only"
      ? "This record was saved by a newer version of Dojo Deckbuilder, so it is shown read-only and never overwritten. Export it from Settings. Packs opened here are a free preview."
      : `This browser is not keeping records, so this is a preview of a brand-new profile: the Starter Deck, the Orientation Kit, ${characters.starting.length} fighters and ${bosses.starting.length} Bosses. Packs opened here are free and nothing is saved.`,
    owns: ownership(state),
    foil: foilsOf(state),
    look: looksOf(state),
    career: state,
    series: seriesMap(state),
  };
}

/** How a locked card, Character or Boss is obtained, in one line for envelopes and the Dossier. */
export function unlockHint(catalogId: string, snapshot: CollectionSnapshot): string {
  const source = economy.unlockSource(catalogId);
  if (source.kind === "booster") {
    const series = snapshot.series.get(source.series);
    return series && !series.unlocked ? `${source.seriesName} series · opens at Clearance Level ${source.level}` : `${source.seriesName} series · Open a pack at the Pack Counter`;
  }
  if (source.kind === "level") return `Unlocks at Clearance Level ${source.level}`;
  if (source.kind === "series") return `Complete ${source.seriesName} to unlock`;
  if (source.kind === "every-profile") return `${source.packName} · issued on day one`;
  return "Standard issue";
}

