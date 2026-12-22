// The one place list (docs/design/nav-shell/plan.md, M2). Every destination in the game is listed here once, with
// one name. The Thumb Tabs bar, the Desk, search and the page titles all read from it, so a new mode
// is added in one place and shows up everywhere it should.
//
//   owner   the bar tab the page belongs to: exactly one per page. The tab is "here" on that page and "inside" on
//           a deeper page it owns, so Play never lights up the Ladder (and the reverse).
//   drawer  the Desk drawer the place is filed in (Play, Office, Collect, Learn); places without one (Home, Settings)
//           are reached from the bar or the ID card instead.
//   mode    the mode id in content/modes.json, for places the Clearance Level can seal. The level itself is NOT here:
//           it lives on the level track (content/packs.json) and app/play/mode-unlocks.ts reads it, so nothing is copied.
//   reference  rules and reading: never sealed.
//   note    a mode's place reads its line from content/modes.json `desk` (lane 13's identity charter, M0), so the Desk,
//           search and the mode's pitch never drift apart; a place that is not its mode's own (the Wardrobe) has its own.
//   parent  for a desk inside another page (the Job Board inside Today): where the top bar's back arrow goes.
import { topLevelRoute, type SitePage, type SiteRoute } from "./routing.ts";
import { modeById } from "../play/mode-unlocks.ts";

/** Where desktop starts (app/shell/shell.css): the same Thumb Tabs bar, a wider top bar, the Desk in four columns and
 *  the site footer. Below it (phones and tablets) the footer is not drawn, and the Desk carries its lines instead. */
export const SHELL_DESKTOP_QUERY = "(min-width: 1100px)";
/** The site footer's words. The footer holds no links; on a phone the same lines close the Desk. */
export const COLOPHON = { motto: "Build your deck. Earn your belt. File the incident.", filing: "Filed with the Department. Probably correctly." } as const;

type ShellTab = "home" | "story" | "play" | "cards" | "desk";
export type PlaceOwner = ShellTab | "agent";
export type DeskDrawer = "play" | "office" | "collect" | "learn";
export type PlacePage = Exclude<SitePage, "lab">;

export type Place = {
  /** Unique; usually the page id. Two places can share a page (Quick Duel and Boss Blitz both start on Play). */
  id: string;
  page: PlacePage;
  label: string;
  /** The same name, shorter, for the narrow top bar ("Fundamentals"). Never a different name. */
  short?: string;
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
  /** The page its back arrow returns to, when that is not its owner tab's page. */
  parent?: PlacePage;
};

/** A place as listed below: a mode's own place may leave its note to content/modes.json. */
type PlaceEntry = Omit<Place, "note"> & { note?: string };

const LISTED: readonly PlaceEntry[] = [
  // The app bar on Home names the game, as an app's first screen does, not the page (app-feel H3); the HOME tab says where you are.
  { id: "home", page: "home", label: "Home", short: "Dojo Deckbuilder", note: "Today's desk: your next fight and what is new.", owner: "home", aliases: ["dojo", "dojo desk", "start"] },
  { id: "playtest", page: "playtest", label: "Quick Duel", owner: "play", drawer: "play", mode: "quick-duel", aliases: ["play", "play the game", "fight the computer", "match", "fight"], art: "gramma-uppercut" },
  { id: "campaigns", page: "campaigns", label: "Story Mode", owner: "story", drawer: "play", mode: "story-mode", aliases: ["story", "acts", "testimony", "board", "saga"], art: "paper-crane" },
  { id: "fieldtest", page: "fieldtest", label: "Corporate Ladder", owner: "play", drawer: "play", mode: "corporate-ladder", aliases: ["the corporate ladder", "ladder", "run", "roguelike", "roguelite", "field test"], art: "sensei-ducktape" },
  // Fight a Friend is Quick Duel's opponent choice (#play/friend; the modes 13 -> 11 merge, docs/design/enhancements-and-
  // consolidation.md M1): not a Desk tile, found by search and on Play's step 1; it keeps its own Clearance Level (`within`).
  { id: "duel", page: "duel", label: "Fight a Friend", owner: "play", parent: "playtest", mode: "friend-duels", aliases: ["friend", "friends", "friend duels", "pass and play", "postcard", "two player"], art: "coach-karen" },
  // Boss Blitz is a Play format (one ticket, one Fight), so it is not a Desk tile (the Play drawer is 6 -> 4, plan §3);
  // search still finds it, and the Case Files with it: they are its Cases tab now.
  { id: "boss-blitz", page: "playtest", label: "Boss Blitz", owner: "play", mode: "boss-blitz", route: { page: "playtest", format: "boss-blitz" }, aliases: ["boss fight", "bosses", "boss rush", "blitz", "cases", "case files", "boss cases", "boss series"], art: "chairman-foldwell-supreme-director-of-seating" },
  // Today is Play's (the lead's call for the owner, Dec 18): the Daily Bout, the Job Board and the Quarterly Review are
  // fights, and a phone player looks for a fight under PLAY. Today is one place in the Play drawer; its desks
  // (#today/daily, #today/jobs, #today/review) are found by search and reached from Today, not filed in the Desk. The Job
  // Board and the Quarterly Review keep their own Clearance Levels (modes.json `within`), so Today's tabs open as before.
  { id: "today", page: "today", label: "Today", owner: "play", drawer: "play", mode: "today", aliases: ["today's work", "daily work", "contract of the day", "memo of the day", "night shift"], art: "karatesaurus" },
  // The Department Bulletin moved off Home into the Desk (design study W2-03); it is the Office drawer's, this week's notices.
  { id: "bulletin", page: "bulletin", label: "Department Bulletin", short: "Bulletin", note: "This week's notices: the Incident, the Office Pool, the Rivalry and more.", owner: "desk", drawer: "office", aliases: ["bulletin", "notices", "notice board", "cork board", "weekly incident", "incident", "office pool"], art: "mr-clip" },
  { id: "daily", page: "daily", label: "Daily Bout", note: "Today's Contract of the Day: one seeded fight, the same for everyone, with a streak.", owner: "play", parent: "today", mode: "today", aliases: ["daily", "bout of the day", "streak"] },
  { id: "jobs", page: "jobs", label: "Job Board", owner: "play", parent: "today", mode: "job-board", aliases: ["the job board", "contracts", "job", "jobs"] },
  { id: "review", page: "review", label: "Quarterly Review", owner: "play", parent: "today", mode: "quarterly-review", aliases: ["the quarterly review", "weekly boss", "quarterly", "review"] },
  { id: "cards", page: "cards", label: "Card Library", owner: "cards", drawer: "collect", mode: "card-library", aliases: ["library", "cards", "catalog", "boosters"], art: "librarian-lin" },
  { id: "collection", page: "collection", label: "Collection", owner: "cards", drawer: "collect", mode: "collection", aliases: ["my cards", "packs", "booster", "series", "foils"], art: "the-belt-collector" },
  // The Wardrobe is the Collection's folder tab, and a place of its own so the Desk and search find it (the owner,
  // Dec 12: "I don't know how to access the wardrobe ... search doesn't find it"). It opens with the Collection.
  { id: "wardrobe", page: "collection", label: "Wardrobe", note: "Card backs, mat frames, board tokens and titles: wear what you have earned.", owner: "cards", drawer: "collect", mode: "collection", route: { page: "collection", tab: "wardrobe" }, aliases: ["cosmetics", "card back", "card backs", "mat frame", "mat frames", "frame", "title", "titles", "board token", "board tokens", "outfit", "my look", "diplomas"], art: "glitterpunch" },
  { id: "forge", page: "forge", label: "Card Forge", owner: "cards", drawer: "collect", mode: "forge", aliases: ["forge", "custom card", "make a card", "create a card", "forge five", "binder", "forged cards", "recipes", "gold stars", "improve a card", "upgrade a fighter"], art: "janitor-joe" },
  { id: "personnel", page: "personnel", label: "Personnel Files", owner: "story", drawer: "collect", mode: "personnel", aliases: ["fighters", "fighter files", "dossier", "roster", "personnel"], art: "auntie-parry" },
  { id: "replay", page: "replay", label: "Instant Replay", owner: "play", drawer: "collect", mode: "replays", aliases: ["replays", "your replays", "watch again"], art: "honorable-trash-panda" },
  { id: "learn", page: "learn", label: "Learn", note: "Find your next lesson, practice a move or look up a rule.", owner: "play", drawer: "learn", aliases: ["training", "tutorial", "lessons", "orientation"], art: "crash-test-dummy" },
  { id: "fundamentals", page: "fundamentals", label: "The Fundamentals", short: "Fundamentals", owner: "play", parent: "learn", drawer: "learn", mode: "fundamentals", aliases: ["fundamentals", "exam", "exams", "examiners"], art: "crash-test-dummy" },
  // Kata Problems is The Fundamentals' practice shelf (#fundamentals/practice, M2): not a Desk tile, its own level kept.
  { id: "kata", page: "kata", label: "Kata Problems", owner: "play", parent: "fundamentals", mode: "kata", aliases: ["puzzle", "puzzles", "kata", "practice", "practice shelf"], art: "master-mimen" },
  // Quick Start is Learn's first step (the lead's call for the owner, Dec 18): no Desk entry of its own; search and
  // #quickstart still reach it.
  { id: "quickstart", page: "quickstart", label: "Quick Start", note: "Set up and play the first round.", owner: "play", parent: "learn", reference: true, aliases: ["setup", "first round", "learn to play"] },
  { id: "rules", page: "rules", label: "Full Rules", note: "Every official procedure.", owner: "desk", drawer: "learn", reference: true, aliases: ["rules", "rulebook"] },
  { id: "manual", page: "manual", label: "Field Manual", note: "Every word the game uses: terms, rewards, the mat, modes, house rules and rulings.", owner: "desk", drawer: "learn", reference: true, aliases: ["glossary", "terms", "rulings", "official rulings", "variants", "house rules", "manual", "field manual", "merit", "rewards"] },
  { id: "story", page: "story", label: "Backstory", note: "Why a filing cabinet became sacred.", owner: "story", drawer: "learn", reference: true, aliases: ["lore", "world", "history"] },
  { id: "search", page: "search", label: "Search", note: "Cards, rules, rulings and every place.", owner: "desk", reference: true },
  { id: "settings", page: "settings", label: "Settings", note: "Your name, look, play and saves.", owner: "agent", aliases: ["preferences", "lighting", "theme", "options"] },
  { id: "save", page: "save", label: "Your saves", note: "Save file, transfer code and cloud save.", owner: "agent", aliases: ["saves", "save file", "transfer", "backup", "load a save"] },
];

/** Every place with its line: a mode's own place reads it from content/modes.json (`desk`). */
export const PLACES: readonly Place[] = LISTED.map((place) => ({ ...place, note: place.note ?? modeById(place.mode ?? "")?.desk ?? "" }));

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
  { id: "office", label: "Office" },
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
/** The same name, shortened where the top bar is narrow ("Fundamentals" for The Fundamentals). */
export const pageShortLabel = (page: SitePage) => BY_PAGE.get(page)?.short ?? pageLabel(page);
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
 *  the training hub; the bar keeps its five tabs. The tab's own mode
 *  then arrives with the unlock reveal (app/mode-reveal.tsx), which flies it into this slot. */
export const STAND_IN = { label: "Learn", page: "learn" as PlacePage, icon: "learn" as const };

/** The five tabs for a player: a tab whose page is closed (sealed(page) true) shows the stand-in instead. */
export function barTabs(sealed: (page: PlacePage) => boolean): BarTab[] {
  return SHELL_TABS.map((tab) => (tab.page && sealed(tab.page) ? { id: tab.id, ...STAND_IN } : { ...tab, icon: tab.id }));
}

/** A page's places above it, nearest first: the Kata shelf's are The Fundamentals, then Learn. */
export function ancestorsOf(page: SitePage): PlacePage[] {
  const chain: PlacePage[] = [];
  for (let parent = BY_PAGE.get(page)?.parent; parent && !chain.includes(parent as PlacePage); parent = BY_ID.get(parent)?.parent) chain.push(BY_ID.get(parent)?.page ?? (parent as PlacePage));
  return chain;
}

/** aria-current among the bar as drawn: the tab whose page this is wins alone; otherwise the owner tab is "inside".
 *  The Learn stand-in is "inside" every page under Learn, however deep (the Kata shelf under The Fundamentals).
 *  A stand-in is never "inside" its closed tab's pages (a direct link to #cards at Level 1 lights no tab). */
export function barCurrent(tabs: readonly BarTab[], tab: ShellTab, route: SiteRoute): "page" | "true" | undefined {
  const own = tabs.find((entry) => entry.page === route.page);
  if (own) return own.id === tab ? "page" : undefined;
  const learn = tabs.find((entry) => entry.icon === STAND_IN.icon);
  if (learn && ancestorsOf(route.page).includes(learn.page!)) return learn.id === tab ? "true" : undefined;
  const drawn = tabs.find((entry) => entry.id === tab);
  if (drawn?.icon === STAND_IN.icon) return undefined;
  return tabCurrent(tab, route);
}

/**
 * The one route-to-section map (design study W2-10): the bar tab lit for a route, as the bar is drawn for this player,
 * and the name the top bar's breadcrumb shows. The breadcrumb is always the lit tab's label, so the two never disagree;
 * a page that lights no tab (a closed mode's direct link, the ID card's pages) names its owner instead.
 */
export function routeSection(tabs: readonly BarTab[], route: SiteRoute): { tab: ShellTab | null; label: string } {
  const lit = tabs.find((tab) => barCurrent(tabs, tab.id, route));
  return { tab: lit?.id ?? null, label: lit?.label ?? OWNER_LABEL[ownerOfPage(route.page)] };
}
const OWNER_LABEL: Record<PlaceOwner, string> = { home: "Home", story: "Story", play: "Play", cards: "Cards", desk: "Desk", agent: "Field Agent" };

/** Where the top bar's back arrow goes: the place's parent (the Job Board goes to Today), else the owner tab's own page
 *  (the ID card's and the Desk's pages go Home). */
export function backRoute(route: SiteRoute): SiteRoute {
  const parent = BY_PAGE.get(route.page)?.parent;
  if (parent) return topLevelRoute(parent);
  const page = SHELL_TABS.find((tab) => tab.id === ownerOfPage(route.page))?.page ?? "home";
  return topLevelRoute(page);
}

/** What a back arrow to `page` is called: a tab's root takes the tab's name ("Back to Play", not the page under it). */
export const backLabel = (page: SitePage) => SHELL_TABS.find((tab) => tab.page === page)?.label ?? pageLabel(page);

/** A tab's own page shows the brand in the top bar; anything deeper shows the way back. */
export const isTabRoot = (route: SiteRoute) => SHELL_TABS.some((tab) => tab.page === route.page);

/** The keys a place's tasks also count under: its parent place, its Thumb Tab (`tab:<owner>`) and its Desk drawer. */
export function placeKeys(placeId: string): string[] {
  const place = placeById(placeId);
  if (!place) return [];
  const parent = place.parent ? placeById(place.parent) : null;
  const drawer = place.drawer ?? parent?.drawer;
  return [...(parent ? [parent.id] : []), `tab:${place.owner}`, ...(drawer ? [`drawer:${drawer}`] : [])];
}
