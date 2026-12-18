// What each Desk drawer shows (docs/design/nav-shell/plan.md, M4; the owner, Dec 12), kept pure so Node tests it. A
// drawer shows only what the player can open: its open modes as tiles, then its reference rows (never sealed). A
// locked mode is never shown while the player browses ("discouraging", the owner said); when it opens it arrives with
// a reveal (app/play/mode-reveal.ts) and takes its place here. A drawer with nothing open yet is left out.
import { DESK_DRAWERS, PLACES, drawerPlaces, type DeskDrawer, type Place } from "./site-navigation.ts";

/** A place's seal for this player: null when it is open (or never sealed). */
type PlaceSeal = { level: number } | null;
export type SealOf = (place: Place) => PlaceSeal;

export type DrawerContent = { open: Place[]; reference: Place[] };

export function drawerContent(drawer: DeskDrawer, sealOf: SealOf): DrawerContent {
  const places = drawerPlaces(drawer);
  return {
    open: places.filter((place) => !place.reference && !sealOf(place)),
    reference: places.filter((place) => place.reference),
  };
}

/** The drawers with something in them, in Desk order. */
export const visibleDrawers = (sealOf: SealOf) => DESK_DRAWERS.filter((drawer) => { const content = drawerContent(drawer.id, sealOf); return content.open.length + content.reference.length > 0; });

/** Drawers that hold pages rather than modes say what kind of pages instead of a count. */
const FIXED_HINTS: Partial<Record<DeskDrawer, string>> = { learn: "Rules & exams", office: "Notices" };

/** The short line under a drawer's tab: how many modes it holds. Never a level or a promise of what is coming. */
export function drawerHint(drawer: DeskDrawer, content: DrawerContent): string {
  return FIXED_HINTS[drawer] ?? `${content.open.length} open`;
}

/** Just what sealedResult reads of a search result (app/shell/search.ts SearchResult). */
type ResultLike = { type: string; title: string; route: { page: string } };

/** Whether a search result is a place the player cannot open yet: search never lists one (the Desk and the page). */
export function sealedResult(result: ResultLike, sealOf: SealOf): boolean {
  if (result.type !== "place") return false;
  const place = PLACES.find((entry) => entry.label === result.title && !entry.reference) ?? PLACES.find((entry) => entry.page === result.route.page && !entry.reference);
  return Boolean(place && sealOf(place));
}
