// The Care Package (content/rules.json, owner decision 222): an assist house rule for players who are stuck. Before
// the bout the player alone opens five Common Market cards, which the engine shuffles into their deck for this bout
// only (engine/economy/opening-pack.mjs). This module names its facts for the app: whether a match used it, which matches may
// have an assist at all, the cards that were opened and the label every record of the match carries.
// Presentation and bookkeeping only: the engine decides what is dealt.
import { eventIsShared } from "../result/match-events.ts";

/** The house rule's id in content/rules.json and in a table's `houseRules`. */
export const CARE_PACKAGE = "care-package";
/** What the match summary, the replay and the Incident Report say about a match that used it. */
export const CARE_PACKAGE_USED = "Care Package used";

type TableLike = { houseRules?: string[] };
type SetupLike = { humanSeats: number[]; table?: TableLike; event?: { kind?: string } };

/** Whether a match was played with the Care Package. */
export const carePackageUsed = (setup: { table?: TableLike }) => Boolean(setup.table?.houseRules?.includes(CARE_PACKAGE));

/**
 * Whether a match may have an assist: one player against the computer, in a match that is not played alike by
 * everyone (the Daily Bout, the Weekly Incident, the Quarterly Review, Kata Problems, Case Files). A friend match
 * (pass-and-play, postcards, later online) seats two players, so it never may. `packSeats` are the seats the engine
 * deals a pack to (definition.openingPack.seats): every one must be the player's, so a computer never opens one.
 */
export const assistsAllowed = (setup: SetupLike, packSeats: readonly number[] = []) =>
  setup.humanSeats.length === 1 && packSeats.every((seat) => setup.humanSeats.includes(seat)) && !eventIsShared(setup.event?.kind);

/** The setup with its assist house rules (`assists`, by id) taken out when the match may not have one. */
export function withAllowedAssists<T extends SetupLike>(setup: T, assists: readonly string[], packSeats: readonly number[] = []): T {
  const houseRules = setup.table?.houseRules;
  if (!houseRules || assistsAllowed(setup, packSeats) || !houseRules.some((id) => assists.includes(id))) return setup;
  return { ...setup, table: { ...setup.table, houseRules: houseRules.filter((id) => !assists.includes(id)) } };
}

/** The seats a game definition's opening pack is dealt to (definition.openingPack.seats). */
export const openingPackSeats = (definition: unknown): readonly number[] => (definition as { openingPack?: { seats?: number[] } } | null)?.openingPack?.seats ?? [];

/** Whether a game's rules deal the Care Package (its variant enables `openingPack` in the game definition). */
export const carePackageOn = (definition: unknown) => Boolean((definition as { openingPack?: { enabled?: boolean } } | null)?.openingPack?.enabled);

/** A win counts as clean or flawless (a stamp, a clean Kata solve) only when no Care Package was opened. */
export const countsAsClean = (setup: { table?: TableLike }) => !carePackageUsed(setup);

/** What a screen reader hears for a card that came out of the pack, wherever the card's own label is read. */
export const CARE_PACKAGE_CARD = "Care Package card";

/** Whether a card instance came out of the Care Package (the engine marks those `openingPack`). */
export const isCarePackageCard = (card: object) => Boolean((card as { openingPack?: boolean }).openingPack);

/** The words a card's label adds when it came out of the pack: ", Care Package card", or nothing. */
export const carePackageCardWords = (card: object) => isCarePackageCard(card) ? `, ${CARE_PACKAGE_CARD}` : "";

type PackRecord = { seat: number; cards: { slot: string; catalogId: string; rarity: string }[] };
type GameLike = { setup?: { openingPacks?: PackRecord[] } };

/** The cards a seat opened, slot by slot, from the game's recorded setup (empty without a Care Package). */
export const carePackageOf = (game: unknown, seat: number) => ((game as GameLike).setup?.openingPacks ?? []).find((pack) => pack.seat === seat)?.cards ?? [];

type ZonedSeat = Partial<Record<"deck" | "hand" | "discard" | "destroyed" | "box" | "played" | "equipment", { instanceId?: string; openingPack?: boolean }[]>>;
const ZONES = ["deck", "hand", "discard", "destroyed", "box", "played", "equipment"] as const;

/** The instance ids of a seat's Care Package cards wherever they are now (the engine marks them `openingPack`). */
export function loanedInstanceIds(seat: unknown): Set<string> {
  const zoned = (seat ?? {}) as ZonedSeat;
  return new Set(ZONES.flatMap((zone) => zoned[zone] ?? []).filter((card) => card.openingPack && card.instanceId).map((card) => card.instanceId!));
}
