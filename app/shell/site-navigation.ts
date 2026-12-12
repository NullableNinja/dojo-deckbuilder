// The one place list (docs/design/nav-shell/plan.md, M2). Every destination in the game is listed here once, with
// one name. The bottom bar (or the desktop rail), the Desk, search and the page titles all read from it, so a new mode
// is added in one place and shows up everywhere it should.
//
//   owner   the bar tab the page belongs to: exactly one per page. The tab is "here" on that page and "inside" on
//           a deeper page it owns, so Play never lights up the Ladder (and the reverse).
//   drawer  the Desk drawer the place is filed in (Play, Today, Collect, Learn); places without one (Home, Settings)
//           are reached from the bar or the ID card instead.
//   mode    the mode id in content/modes.json, for places the Clearance Level can seal. The level itself is NOT here:
//           it lives on the level track (content/packs.json) and app/play/mode-unlocks.ts reads it, so nothing is copied.
//   reference  rules and reading: never sealed.
import { topLevelRoute, type SitePage, type SiteRoute } from "./routing.ts";
import { fieldTestSummary } from "../ladder/ladder-pitch.ts";

/** The width where the Thumb Tabs bar becomes the desktop rail (app/shell/shell.css). Below it (phones and tablets in
 *  portrait) the site footer is not drawn, and the Desk carries its lines (the colophon) instead. */
export const SHELL_RAIL_QUERY = "(min-width: 1100px)";
/** The site footer's words. The footer holds no links; on a phone the same lines close the Desk. */
export const COLOPHON = { motto: "Build your deck. Earn your belt. File the incident.", filing: "Filed with the Department. Probably correctly." } as const;

type ShellTab = "home" | "story" | "play" | "cards" | "desk";
export type PlaceOwner = ShellTab | "agent";
export type DeskDrawer = "play" | "today" | "collect" | "learn";
export type PlacePage = Exclude<SitePage, "lab">;

export type Place = {
  /** Unique; usually the page id. Two places can share a page (Quick Duel and Boss Blitz both start on Play). */
  id: string;
  page: PlacePage;
  label: string;
  /** One line under the name in the Desk and in search results. */
  note: string;
  owner: PlaceOwner;
  drawer?: DeskDrawer;
  mode?: string;
  reference?: boolean;
  /** Other words players use for it, for search. */
  aliases?: readonly string[];
  /** The fighter on its Desk tile (a folder in app/assets/fighters). */
  art?: string;
  /** Where it opens, when that is not the page's own top. */
  route?: SiteRoute;
};

export const PLACES: readonly Place[] = [
  { id: "home", page: "home", label: "Home", note: "Today's desk: your next fight and what is new.", owner: "home", aliases: ["dojo", "dojo desk", "start"] },
  { id: "playtest", page: "playtest", label: "Quick Duel", note: "You against the computer: one fight, the core game.", owner: "play", drawer: "play", mode: "quick-duel", aliases: ["play", "play the game", "fight the computer", "match", "fight"], art: "gramma-uppercut" },
  { id: "campaigns", page: "campaigns", label: "Story Mode", note: "Each fighter's story, one chapter board at a time.", owner: "story", drawer: "play", mode: "story-mode", aliases: ["story", "acts", "testimony", "board", "saga"], art: "paper-crane" },
  { id: "fieldtest", page: "fieldtest", label: "Corporate Ladder", note: fieldTestSummary, owner: "play", drawer: "play", mode: "corporate-ladder", aliases: ["the corporate ladder", "ladder", "run", "roguelike", "roguelite", "field test"], art: "sensei-ducktape" },
  { id: "boss-blitz", page: "playtest", label: "Boss Blitz", note: "Your three-fighter team climbs a Boss ladder: Rival, Mini-Boss, Final Boss.", owner: "play", drawer: "play", mode: "boss-blitz", aliases: ["boss fight", "bosses", "blitz"], art: "chairman-foldwell-supreme-director-of-seating" },
  { id: "cases", page: "cases", label: "Case Files", note: "A Boss Fight series: four cases, every Boss on file.", owner: "play", drawer: "play", mode: "case-files", aliases: ["cases", "boss cases", "boss series"], art: "lord-leasehold-parking-lot-dragon-and-commercial-landlord" },
  { id: "duel", page: "duel", label: "Fight a Friend", note: "Pass and play, or a postcard duel by link.", owner: "play", drawer: "play", mode: "friend-duels", aliases: ["friend", "friends", "friend duels", "pass and play", "postcard", "two player"], art: "coach-karen" },
  { id: "daily", page: "daily", label: "Daily Bout", note: "One seeded fight a day, the same for everyone.", owner: "home", drawer: "today", mode: "daily-bout", aliases: ["daily", "bout of the day", "streak"], art: "karatesaurus" },
  { id: "jobs", page: "jobs", label: "Job Board", note: "Three to five contracts a day, each ending in a fight with a fee.", owner: "home", drawer: "today", mode: "job-board", aliases: ["the job board", "contracts", "job", "jobs"], art: "custodian-kwon" },
  { id: "review", page: "review", label: "Quarterly Review", note: "The weekly boss: coach your agent from the corner.", owner: "home", drawer: "today", mode: "quarterly-review", aliases: ["the quarterly review", "weekly boss", "quarterly", "review"], art: "ronin-reroll" },
  { id: "cards", page: "cards", label: "Card Library", note: "Every card in the game; open your boosters here.", owner: "cards", drawer: "collect", mode: "card-library", aliases: ["library", "cards", "catalog", "boosters"], art: "librarian-lin" },
  { id: "collection", page: "collection", label: "Collection", note: "Your series, tickets, foils and the Clearance Level track.", owner: "cards", drawer: "collect", mode: "collection", aliases: ["my cards", "packs", "booster", "series", "foils"], art: "the-belt-collector" },
  // The Wardrobe is the Collection's folder tab, and a place of its own so the Desk and search find it (the owner,
  // Dec 12: "I don't know how to access the wardrobe ... search doesn't find it"). It opens with the Collection.
  { id: "wardrobe", page: "collection", label: "Wardrobe", note: "Card backs, mat frames, board tokens and titles: wear what you have earned.", owner: "cards", drawer: "collect", mode: "collection", route: { page: "collection", tab: "wardrobe" }, aliases: ["cosmetics", "card back", "card backs", "mat frame", "mat frames", "frame", "title", "titles", "board token", "board tokens", "outfit", "my look", "diplomas"], art: "glitterpunch" },
  { id: "forge", page: "forge", label: "Card Forge", note: "Make a card that plays in your matches.", owner: "cards", drawer: "collect", mode: "forge", aliases: ["forge", "custom card", "make a card", "create a card", "forge five", "binder", "forged cards", "recipes", "gold stars", "improve a card", "upgrade a fighter"], art: "janitor-joe" },
  { id: "personnel", page: "personnel", label: "Personnel Files", note: "Every fighter's record, seals and favourite cards.", owner: "story", drawer: "collect", mode: "personnel", aliases: ["fighters", "fighter files", "dossier", "roster", "personnel"], art: "auntie-parry" },
  { id: "replay", page: "replay", label: "Instant Replay", note: "Watch your recent matches again, or a shared one.", owner: "play", drawer: "collect", mode: "replays", aliases: ["replays", "your replays", "watch again"], art: "honorable-trash-panda" },
  { id: "fundamentals", page: "fundamentals", label: "The Fundamentals", note: "Four examiners, from the Dummy to Formless: learn by passing their exams.", owner: "play", drawer: "learn", mode: "fundamentals", aliases: ["fundamentals", "exam", "exams", "examiners", "tutorial", "training"], art: "crash-test-dummy" },
  { id: "kata", page: "kata", label: "Kata Problems", note: "Find the knockout: puzzles on the real engine.", owner: "play", drawer: "learn", mode: "kata", aliases: ["puzzle", "puzzles", "kata"], art: "master-mimen" },
  { id: "quickstart", page: "quickstart", label: "Quick Start", note: "Set up and play the first round.", owner: "desk", drawer: "learn", reference: true, aliases: ["setup", "first round", "learn to play"] },
  { id: "rules", page: "rules", label: "Full Rules", note: "Every official procedure.", owner: "desk", drawer: "learn", reference: true, aliases: ["rules", "rulebook"] },
  { id: "manual", page: "manual", label: "Field Manual", note: "Every word the game uses: terms, rewards, the mat, modes, house rules and rulings.", owner: "desk", drawer: "learn", reference: true, aliases: ["glossary", "terms", "rulings", "official rulings", "variants", "house rules", "manual", "field manual", "merit", "rewards"] },
  { id: "story", page: "story", label: "Backstory", note: "Why a filing cabinet became sacred.", owner: "story", drawer: "learn", reference: true, aliases: ["lore", "world", "history"] },
  { id: "search", page: "search", label: "Search", note: "Cards, rules, rulings and every place.", owner: "desk", reference: true },
  { id: "settings", page: "settings", label: "Settings", note: "Your name, look, play and saves.", owner: "agent", aliases: ["preferences", "lighting", "theme", "options"] },
  { id: "save", page: "save", label: "Your saves", note: "Save file, transfer code and cloud save.", owner: "agent", aliases: ["saves", "save file", "transfer", "backup", "load a save"] },
];

/** The five bar tabs in order. PLAY is the only ember control in the chrome. */
export const SHELL_TABS: readonly { id: ShellTab; label: string; page?: PlacePage }[] = [
  { id: "home", label: "Home", page: "home" },
  { id: "story", label: "Story", page: "campaigns" },
  { id: "play", label: "Play", page: "playtest" },
  { id: "cards", label: "Cards", page: "cards" },
  { id: "desk", label: "Desk" },
];

export const DESK_DRAWERS: readonly { id: DeskDrawer; label: string }[] = [
  { id: "play", label: "Play" },
  { id: "today", label: "Today" },
  { id: "collect", label: "Collect" },
  { id: "learn", label: "Learn" },
];

const BY_ID = new Map(PLACES.map((place) => [place.id, place]));
/** The page's own place: the first listed for it (Quick Duel for Play, not Boss Blitz). */
const BY_PAGE = new Map<SitePage, Place>();
for (const place of PLACES) if (!BY_PAGE.has(place.page)) BY_PAGE.set(place.page, place);

export const placeById = (id: string) => BY_ID.get(id) ?? null;
export const placeOfPage = (page: SitePage) => BY_PAGE.get(page) ?? null;
/** The bar tab (or the ID card) a page belongs to. The internal Design Lab belongs to Home. */
export const ownerOfPage = (page: SitePage): PlaceOwner => BY_PAGE.get(page)?.owner ?? "home";
/** The places filed in one Desk drawer, in list order. */
export const drawerPlaces = (drawer: DeskDrawer) => PLACES.filter((place) => place.drawer === drawer);
/** A page's one name: its place's label. */
export const pageLabel = (page: SitePage) => BY_PAGE.get(page)?.label ?? (page === "lab" ? "Design Lab" : "Home");
export const placeRoute = (place: Place): SiteRoute => place.route ?? topLevelRoute(place.page);

const tabOf = (route: SiteRoute) => ("tab" in route && typeof route.tab === "string" ? route.tab : undefined);
/** Whether the player is at a place now: its page (Quick Duel alone on Play), and for a place that is a page's folder
 *  tab (the Wardrobe), that tab; the page's own place is not "here" on a tab another place stands for. */
export function placeIsHere(place: Place, route: SiteRoute): boolean {
  if (place.page !== route.page) return false;
  if (place.page === "playtest") return place.id === "playtest";
  const tab = tabOf(placeRoute(place));
  const at = tabOf(route);
  if (tab) return at === tab;
  return !PLACES.some((other) => other !== place && other.page === place.page && at !== undefined && tabOf(placeRoute(other)) === at);
}

/**
 * A tab's aria-current on a route: "page" when the route is the tab's own page, "true" when the route is a deeper page
 * the tab owns, nothing otherwise. The Desk tab owns reference pages; it shows "true" there, never "page".
 */
export function tabCurrent(tab: ShellTab, route: SiteRoute): "page" | "true" | undefined {
  const own = SHELL_TABS.find((entry) => entry.id === tab)?.page;
  if (own && route.page === own) return "page";
  return ownerOfPage(route.page) === tab ? "true" : undefined;
}

/** A bar tab as drawn for this player: its own, or the stand-in that holds its place while its mode is still closed. */
type BarTab = { id: ShellTab; label: string; page?: PlacePage; icon: ShellTab | "learn" };
/** What holds a closed tab's place. At Level 1 the Card Library is closed, so the Cards slot reads Learn and opens
 *  The Fundamentals (open from the start); the bar keeps its five tabs and never looks broken. The tab's own mode
 *  then arrives with the unlock reveal (app/mode-reveal.tsx), which flies it into this slot. */
export const STAND_IN = { label: "Learn", page: "fundamentals" as PlacePage, icon: "learn" as const };

/** The five tabs for a player: a tab whose page is closed (sealed(page) true) shows the stand-in instead. */
export function barTabs(sealed: (page: PlacePage) => boolean): BarTab[] {
  return SHELL_TABS.map((tab) => (tab.page && sealed(tab.page) ? { id: tab.id, ...STAND_IN } : { ...tab, icon: tab.id }));
}

/** aria-current among the bar as drawn: the tab whose page this is wins alone; otherwise the owner tab is "inside".
 *  A stand-in is never "inside" its closed tab's pages (a direct link to #cards at Level 1 lights no tab). */
export function barCurrent(tabs: readonly BarTab[], tab: ShellTab, route: SiteRoute): "page" | "true" | undefined {
  const own = tabs.find((entry) => entry.page === route.page);
  if (own) return own.id === tab ? "page" : undefined;
  const drawn = tabs.find((entry) => entry.id === tab);
  if (drawn?.icon === STAND_IN.icon) return undefined;
  return tabCurrent(tab, route);
}

/** Where the top bar's back arrow goes: the owner tab's own page (the ID card's and the Desk's pages go Home). */
export function backRoute(route: SiteRoute): SiteRoute {
  const page = SHELL_TABS.find((tab) => tab.id === ownerOfPage(route.page))?.page ?? "home";
  return topLevelRoute(page);
}

/** A tab's own page shows the brand in the top bar; anything deeper shows the way back. */
export const isTabRoot = (route: SiteRoute) => SHELL_TABS.some((tab) => tab.page === route.page);
