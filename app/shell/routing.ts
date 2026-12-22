import type { Edition } from "../play/editions.ts";
import { slugOf } from "../platform/slug.ts";
import { isPlayFormat, type PlayFormat, type PlaySeriesTab } from "../play/play-formats.ts";
import { softFailure } from "../platform/soft-failure.ts";
import { afterRelease } from "./history-settle.ts";
export type SitePage =
  | "home"
  | "playtest"
  | "learn"
  | "quickstart"
  | "campaigns"
  | "story"
  | "rules"
  | "cards"
  | "manual"
  | "lab"
  | "settings"
  | "collection"
  | "cases"
  | "personnel"
  | "kata"
  | "fieldtest"
  | "forge"
  | "save"
  | "duel"
  | "replay"
  | "bulletin"
  | "search"
  | "daily"
  | "jobs"
  | "today"
  | "fundamentals"
  | "review";

/**
 * The Field Manual's tabs (content/field-manual.json). The Manual replaces the Glossary, the Official Rulings and the
 * House Rules; every old address lands on its tab and entry (docs/design/pages/pages-plan.md, M4).
 */
type ManualTabId = "terms" | "house" | "rulings" | "rewards" | "mat" | "modes";
const MANUAL_TAB_IDS: readonly string[] = ["terms", "house", "rulings", "rewards", "mat", "modes"];

/**
 * Story Mode's pages: with no view the chapter picker (#campaigns/story), `board` the chapter board of the run in
 * progress (#campaigns/story/board), `ledger` the Arc Ledger and `night-shift` the Night Shift desk.
 */
type StoryView = "board" | "ledger" | "night-shift";
const STORY_VIEWS: StoryView[] = ["board", "ledger", "night-shift"];

/**
 * Where in Story Mode a #campaigns address points. The retired Classic boards' addresses (#campaigns/story/classic, an
 * act such as #campaigns/story/ii, the hearing, the Night Book) and the retired Campaigns' #campaigns/<fighterId> land
 * on the board, which shows the picker when no run is on.
 */
type StoryRoute = { view?: StoryView; chapterId?: string };

function storyRoute(parts: string[]): StoryRoute {
  const part = nonEmpty(parts[1])?.toLocaleLowerCase();
  const chapterId = part === "ledger" ? nonEmpty(parts[2]) : undefined;
  if (chapterId) return { view: "ledger", chapterId };
  if (STORY_VIEWS.includes(part as StoryView)) return { view: part as StoryView };
  return part ? { view: "board" } : {};
}

/** Every #campaigns address is Story Mode: #campaigns/story..., and the retired #campaigns and #campaigns/<fighterId>. */
function campaignsRoute(parts: string[]): StoryRoute {
  // "story" is checked before the fighter id (no fighter is called "story").
  if (parts[0]?.toLocaleLowerCase() === "story") return storyRoute(parts);
  return nonEmpty(parts[0]) ? { view: "board" } : {};
}

/** A Field Manual address: a tab and, when the old or new link named one, an entry (by its id or its name), and a part of it. */
function manualRoute(tab: ManualTabId, entry: string | undefined, part?: string): SiteRoute {
  const id = entry ? slugOf(entry) : "";
  const partId = part ? slugOf(part) : "";
  return id ? { page: "manual", tab, entry: id, ...(partId ? { part: partId } : {}) } : { page: "manual", tab };
}

const storyPath = (story: StoryRoute) => {
  if (!story.view) return "";
  return story.view === "ledger" && story.chapterId ? `/ledger/${encodeURIComponent(story.chapterId)}` : `/${story.view}`;
};

export type FundamentalsStudy = { examinerId: string; problemId: string };
const QUICKSTART_TOPICS = ["first-turn", "round", "combat", "setup", "win", "modes"] as const;
export type QuickstartTopic = (typeof QUICKSTART_TOPICS)[number];
const PLAY_SETTINGS = ["collection", "motion", "audio", "hand-layout", "guided-tours"] as const;
export type PlaySetting = (typeof PLAY_SETTINGS)[number];

export const SCHEDULE_ACTIVITIES = ["weekly-incident", "office-pool", "rivalry", "rewards"] as const;
export type ScheduleActivity = (typeof SCHEDULE_ACTIVITIES)[number];

export type SiteRoute =
  | { page: "home" }
  /** The Department Bulletin, in the Desk (W2-03); `notice` opens this week's Incident on the board. */
  | { page: "bulletin"; notice?: "weekly-incident" }
  /**
   * Play. `format` names the match format being set up (#play/tag-team), so the top bar can say which; `tab` is Boss
   * Blitz's series tab (#play/boss-blitz/cases, where Case Files lives now).
   */
  | { page: "playtest"; format?: PlayFormat; tab?: PlaySeriesTab; resume?: true }
  | { page: "learn"; examiner?: string; problem?: string }
  | { page: "quickstart"; topic?: QuickstartTopic }
  /** Story Mode, at #campaigns/story (the page id outlives the retired Campaigns home so every old link still lands). */
  | { page: "campaigns"; story: StoryRoute }
  | { page: "story" }
  | { page: "rules"; chapterId?: string; sectionId?: string }
  /** The Card Library. `edition` picks the printing tab; without it the Library opens on its main printing, and a bare
   * card ID (every existing #cards/<id> link, the mat's card inspector) opens that card in the First Printing. */
  | { page: "cards"; cardId?: string; edition?: Edition; view?: "binder" }
  /** The Field Manual: a tab (#manual/rewards) and an entry in it (#manual/rewards/merit), opened as a sheet, at a part
   *  of it when one is named (#manual/rewards/merit/timesheet). */
  | { page: "manual"; tab?: ManualTabId; entry?: string; part?: string }
  | { page: "lab" }
  /** Settings. `tab` names the open tab (#settings/look); the page checks it against its tabs. */
  | { page: "settings"; tab?: string; setting?: PlaySetting }
  /** The Collection. `tab` names the open folder tab (#collection/record); the page checks it against its tabs. */
  | { page: "collection"; tab?: string; seriesId?: string }
  /** Case Files: a retired page id kept so old callers still compile. Its address is Boss Blitz's Cases tab. */
  | { page: "cases" }
  /**
   * Personnel Files. `fighterId` opens that fighter's file over the cabinet (#personnel/DDB-CHR-CORE-001); `tab` names
   * the open folder tab (#personnel/seals). A file address is a catalog ID, never one of the tab words.
   */
  | { page: "personnel"; fighterId?: string; tab?: string }
  /**
   * Kata Problems. `edition` picks the printing's set; without it the page opens on the printing matches deal. `tab`
   * names the open Form or Rewards (#kata/second-printing/form-2).
   */
  | { page: "kata"; edition?: Edition; tab?: string; problem?: string }
  | { page: "fieldtest"; view?: "hiring" | "pay-grades" }
  | { page: "forge"; code?: string; screen?: ForgeRouteScreen; step?: ForgeRouteStep; uid?: string; fighterId?: string; cardId?: string }
  | { page: "save"; code?: string }
  | { page: "duel"; code?: string }
  | { page: "replay"; code?: string }
  | { page: "search"; query?: string }
  | { page: "daily" }
  | { page: "jobs"; posting?: { day: string; contractId: string } }
  | { page: "today"; schedule?: ScheduleActivity | true }
  | { page: "fundamentals"; study?: FundamentalsStudy }
  | { page: "review" };

const SITE_PAGES = new Set<SitePage>([
  "home", "playtest", "learn", "quickstart", "campaigns", "story", "rules", "cards", "manual", "lab", "settings",
  "collection", "cases", "personnel", "kata", "fieldtest", "forge", "save", "duel", "replay", "bulletin", "search",
  "daily", "jobs", "today", "fundamentals", "review",
]);

const listeners = new Set<(route: SiteRoute) => void>();
let nativeListenersInstalled = false;

const safeDecode = (value = "") => {
  try {
    return decodeURIComponent(value);
  } catch (error) {
    softFailure("route-decode", error);
    return value;
  }
};

export { readPastedCode } from "./pasted-code.ts";

const encodePart = (value: string) => encodeURIComponent(value);
const nonEmpty = (value: string | undefined) => value?.trim() || undefined;

// The Card Forge's screens (app/forge/card-forge-page.tsx): #forge is its home; #forge/build[/<step>] the five-step builder;
// #forge/card/<uid> a saved card; #forge/binder My cards; #forge/recipes the recipes; #forge/improve and
// #forge/fighter[/<fighter>] the two Gold Star doors. #forge/c/<code> is a short share link, #forge/<code> a full one.
type ForgeRouteScreen = "build" | "card" | "binder" | "recipes" | "improve" | "fighter";
type ForgeRouteStep = "type" | "power" | "effect" | "look" | "finish";
const FORGE_ROUTE_STEPS: readonly string[] = ["type", "power", "effect", "look", "finish"];
type ForgeRoute = Extract<SiteRoute, { page: "forge" }>;
function forgeRoute(parts: string[]): ForgeRoute {
  const [first, second] = [parts[0], nonEmpty(parts[1] ?? "")];
  if (first === "build") return second && FORGE_ROUTE_STEPS.includes(second) ? { page: "forge", screen: "build", step: second as ForgeRouteStep } : { page: "forge", screen: "build" };
  if (first === "card") return second ? { page: "forge", screen: "card", uid: second } : { page: "forge" };
  if (first === "improve") return { page: "forge", screen: "improve", ...(second ? { cardId: second } : {}) };
  if (first === "binder" || first === "recipes") return { page: "forge", screen: first };
  if (first === "fighter") return second ? { page: "forge", screen: "fighter", fighterId: second } : { page: "forge", screen: "fighter" };
  const code = nonEmpty(parts.join("/"));
  return code ? { page: "forge", code } : { page: "forge" };
}
function forgeHash(route: ForgeRoute): string {
  if (route.code) return `#forge/${route.code.split("/").map(encodePart).join("/")}`;
  if (route.screen === "build") return `#forge/build${route.step ? `/${route.step}` : ""}`;
  if (route.screen === "card") return route.uid ? `#forge/card/${encodePart(route.uid)}` : "#forge";
  if (route.screen === "fighter") return `#forge/fighter${route.fighterId ? `/${encodePart(route.fighterId)}` : ""}`;
  if (route.screen === "improve") return `#forge/improve${route.cardId ? `/${encodePart(route.cardId)}` : ""}`;
  return route.screen ? `#forge/${route.screen}` : "#forge";
}

const fallbackRoute = (): SiteRoute => ({ page: "home" });
/** Personnel Files' folder tabs: these words are tab addresses, never fighter files (app/career/personnel-page.tsx). */
const PERSONNEL_TABS: ReadonlySet<string> = new Set(["files", "seals", "archive"]);
const isEdition = (value: string | undefined): value is Edition => value === "first-printing" || value === "second-printing";

/**
 * The Card Library's address: #cards (the main printing), #cards/first-printing or #cards/second-printing (a tab),
 * #cards/<id> (a First Printing card, the form every older link uses) and #cards/second-printing/<id>.
 */
function cardsPath(route: Extract<SiteRoute, { page: "cards" }>) {
  const card = route.cardId ? `/${encodePart(route.cardId)}` : "";
  if (route.view === "binder") return `/binder${card}`;
  if (route.edition === "second-printing" || (route.edition === "first-printing" && !route.cardId)) return `/${route.edition}${card}`;
  return card;
}

// The game page keeps its internal id ("playtest": data-app-route, styles, lazy chunk); its public address is #play.
const PLAY_HASH_PAGE = "play";
const LEGACY_PLAY_HASH_PAGE = "playtest";
const LEGACY_PLAY_HASH = /^#\/*playtest(?:[/?].*)?$/i;
/** Case Files became Boss Blitz's Cases tab (M5): #cases lands there. */
const CASES_ROUTE = { page: "playtest", format: "boss-blitz", tab: "cases" } as const satisfies SiteRoute;
/** #play/resume: back to the match kept on the mat. Plain #play opens the game choice. */ export const RESUME_MATCH_ROUTE = { page: "playtest", resume: true } as const satisfies SiteRoute;

/** The desks filed under Today, by their part of the address (#today/jobs). */
const TODAY_DESKS = ["daily", "jobs", "review"] as const;
/** #today, or one of its desks; an unknown desk is Today itself. */
function todayRoute(part: string | undefined, activity: string | undefined, detail: string | undefined): SiteRoute {
  if (part === "schedule") return { page: "today", schedule: SCHEDULE_ACTIVITIES.find((id) => id === activity) ?? true };
  if (part === "jobs" && activity && /^\d{4}-\d{2}-\d{2}$/.test(activity) && detail && /^[a-z0-9-]+$/i.test(detail)) return { page: "jobs", posting: { day: activity, contractId: detail } };
  const desk = TODAY_DESKS.find((entry) => entry === nonEmpty(part)?.toLocaleLowerCase());
  return desk ? { page: desk } : { page: "today" };
}

/** Kata Problems, The Fundamentals' practice shelf (modes 13 -> 11): a printing, a tab, a problem, after #fundamentals/practice. */
function kataRoute(parts: string[]): SiteRoute {
  const tab = isEdition(parts[0]) ? nonEmpty(parts[1])?.toLocaleLowerCase() : undefined, problem = tab?.startsWith("form-") ? nonEmpty(parts[2]) : undefined;
  return !isEdition(parts[0]) ? { page: "kata" } : problem ? { page: "kata", edition: parts[0], tab, problem } : tab ? { page: "kata", edition: parts[0], tab } : { page: "kata", edition: parts[0] };
}

/** #play, #play/<format>, Boss Blitz's named tabs, and Fight a Friend (Quick Duel's opponent choice: #play/friend[/<code>]). */
function playRoute(parts: string[]): SiteRoute {
  if (nonEmpty(parts[0])?.toLocaleLowerCase() === "friend") { const code = nonEmpty(parts.slice(1).join("/")); return code ? { page: "duel", code } : { page: "duel" }; }
  const format = nonEmpty(parts[0])?.toLocaleLowerCase();
  if (format === "resume") return RESUME_MATCH_ROUTE;
  if (!isPlayFormat(format)) return { page: "playtest" };
  const tab = nonEmpty(parts[1])?.toLocaleLowerCase();
  return format === "boss-blitz" && (tab === "cases" || tab === "preview") ? { page: "playtest", format, tab } : { page: "playtest", format };
}

export function parseRoute(location: string): SiteRoute {
  const rawHash = location.includes("#") ? location.slice(location.indexOf("#") + 1) : location.replace(/^#/, "");
  const raw = rawHash.replace(/^#/, "").replace(/^\/+|\/+$/g, "");
  if (!raw) return fallbackRoute();

  const [rawPage, ...rawParts] = raw.split("/");
  const page = safeDecode(rawPage).toLocaleLowerCase();
  const parts = rawParts.map(safeDecode);

  // Legacy public Dossier links used the singular #card/... form.
  if (page === "card") {
    const cardId = nonEmpty(parts[0]);
    return cardId ? { page: "cards", cardId } : { page: "cards" };
  }

  // The game lives at #play. Old #playtest links and bookmarks (with or without a trailing path) still land
  // on it; readRoute() rewrites them to #play in the address bar.
  if (page === PLAY_HASH_PAGE) return playRoute(parts);
  if (page === LEGACY_PLAY_HASH_PAGE) return { page: "playtest" };
  if (page === "cases" || page === "case-files") return CASES_ROUTE; // #case-files: the mode's own address before M5
  if (page === "boss-blitz" || page === "bosses" || page === "boss-rush") return playRoute(["boss-blitz", ...parts]); // docs/bosses-v3.md §11

  // #wardrobe is the short address of the Wardrobe, the Collection's folder tab (the owner, Dec 12: "it's buried").
  if (page === "wardrobe") return { page: "collection", tab: "wardrobe" };

  // The Glossary, the Official Rulings and the House Rules are tabs of the Field Manual now. Every old address lands on
  // its tab and entry; readRoute() rewrites it in the address bar. (#house-rules pre-dates the Rulings page.)
  if (page === "glossary") return manualRoute("terms", parts[0]);
  if (page === "house-rules") return manualRoute("house", parts[0]);
  if (page === "rulings") {
    const first = nonEmpty(parts[0]);
    if (first === "house") return manualRoute("house", parts[1]);
    // #rulings/official[/<id>], and the older #rulings/<id>, are the official rulings.
    return manualRoute("rulings", first === "official" ? parts[1] : first);
  }

  // The Second Printing proofs were #printing; they are now the Card Library's opening tab.
  if (page === "printing") return { page: "cards", edition: "second-printing" };

  // The roguelike run is the Corporate Ladder at #ladder; old #fieldtest links still land on it.
  if (page === "ladder") {
    const view = parts[0]?.toLocaleLowerCase();
    return view === "hiring" || view === "pay-grades" ? { page: "fieldtest", view } : { page: "fieldtest" };
  }

  if (!SITE_PAGES.has(page as SitePage)) return fallbackRoute();

  switch (page as SitePage) {
    case "rules": {
      const chapterId = nonEmpty(parts[0]);
      const sectionId = nonEmpty(parts[1]);
      return chapterId ? { page: "rules", chapterId, ...(sectionId ? { sectionId } : {}) } : { page: "rules" };
    }
    case "cards": {
      if (parts[0] === "binder") {
        const cardId = nonEmpty(parts[1]);
        return { page: "cards", view: "binder", ...(cardId ? { cardId } : {}) };
      }
      const edition = isEdition(parts[0]) ? parts[0] : undefined;
      const cardId = nonEmpty(edition ? parts[1] : parts[0]);
      return { page: "cards", ...(cardId ? { cardId } : {}), ...(edition ? { edition } : {}) };
    }
    case "manual": {
      const tab = nonEmpty(parts[0])?.toLocaleLowerCase();
      return MANUAL_TAB_IDS.includes(tab ?? "") ? manualRoute(tab as ManualTabId, parts[1], parts[2]) : { page: "manual" };
    }
    case "lab": return { page: "lab" };
    case "settings": {
      const tab = nonEmpty(parts[0])?.toLocaleLowerCase();
      const setting = tab === "play" ? PLAY_SETTINGS.find((name) => name === parts[1]) : undefined;
      return setting ? { page: "settings", tab, setting } : tab ? { page: "settings", tab } : { page: "settings" };
    }
    case "collection": {
      const tab = nonEmpty(parts[0])?.toLocaleLowerCase();
      const seriesId = tab === "packs" ? nonEmpty(parts[1]) : undefined;
      return tab ? { page: "collection", tab, ...(seriesId ? { seriesId } : {}) } : { page: "collection" };
    }
    case "personnel": {
      const first = nonEmpty(parts[0]);
      if (first && PERSONNEL_TABS.has(first.toLocaleLowerCase())) return { page: "personnel", tab: first.toLocaleLowerCase() };
      return first ? { page: "personnel", fighterId: first } : { page: "personnel" };
    }
    case "campaigns": return { page: "campaigns", story: campaignsRoute(parts) };
    case "kata": return kataRoute(parts);
    case "fieldtest": return { page: "fieldtest" };
    case "forge": return forgeRoute(parts);
    case "save": { const code = nonEmpty(parts.join("/")); return code ? { page: "save", code } : { page: "save" }; }
    case "duel": { const code = nonEmpty(parts.join("/")); return code ? { page: "duel", code } : { page: "duel" }; }
    case "replay": { const code = nonEmpty(parts.join("/")); return code ? { page: "replay", code } : { page: "replay" }; }
    case "daily": return { page: "daily" };
    case "jobs": return { page: "jobs" };
    // Today's desks live under #today (the menu, plan §3): #today/daily, #today/jobs, #today/review. Their old addresses
    // (#daily, #jobs, #review) still land on them; readRoute() rewrites the bar.
    case "today": return todayRoute(parts[0], parts[1], parts[2]);
    case "fundamentals": {
      if (nonEmpty(parts[0])?.toLocaleLowerCase() === "practice") return kataRoute(parts.slice(1));
      const examinerId = nonEmpty(parts[0]);
      const problemId = nonEmpty(parts[2]);
      return examinerId && parts[1] === "study" && problemId
        ? { page: "fundamentals", study: { examinerId, problemId } }
        : { page: "fundamentals" };
    }
    case "review": return { page: "review" };
    case "search": {
      const query = nonEmpty(parts.join("/"));
      return query ? { page: "search", query } : { page: "search" };
    }
    // #home/weekly-incident is where the Incident lived before the Bulletin moved into the Desk; old links still land on it.
    case "home": return parts[0] === "weekly-incident" ? { page: "bulletin", notice: "weekly-incident" } : { page: "home" };
    case "bulletin": return parts[0] === "weekly-incident" ? { page: "bulletin", notice: "weekly-incident" } : { page: "bulletin" };
    case "playtest": return { page: "playtest" };
    case "cases": return CASES_ROUTE;
    case "learn": {
      const examiner = nonEmpty(parts[0]);
      const problem = nonEmpty(parts[1]);
      return examiner && problem ? { page: "learn", examiner, problem } : examiner ? { page: "learn", examiner } : { page: "learn" };
    }
    case "quickstart": {
      const topic = QUICKSTART_TOPICS.find((name) => name === parts[0]);
      return topic ? { page: "quickstart", topic } : { page: "quickstart" };
    }
    case "story": return { page: "story" };
  }
}

export function serializeRoute(route: SiteRoute): string {
  switch (route.page) {
    case "home": return "#home";
    case "bulletin": return route.notice ? `#bulletin/${route.notice}` : "#bulletin";
    case "playtest": return route.resume ? `#${PLAY_HASH_PAGE}/resume` : `#${PLAY_HASH_PAGE}${route.format ? `/${route.format}${route.format === "boss-blitz" && route.tab ? `/${route.tab}` : ""}` : ""}`;
    case "learn": return `#learn${route.examiner ? `/${encodePart(route.examiner)}${route.problem ? `/${encodePart(route.problem)}` : ""}` : ""}`;
    case "quickstart": return `#quickstart${route.topic ? `/${route.topic}` : ""}`;
    case "story": return "#story";
    case "rules": return `#rules${route.chapterId ? `/${encodePart(route.chapterId)}` : ""}${route.chapterId && route.sectionId ? `/${encodePart(route.sectionId)}` : ""}`;
    case "cards": return `#cards${cardsPath(route)}`;
    case "manual": return `#manual${route.tab ? `/${route.tab}${route.entry ? `/${encodePart(route.entry)}${route.part ? `/${encodePart(route.part)}` : ""}` : ""}` : ""}`;
    case "lab": return "#lab";
    case "settings": return `#settings${route.tab ? `/${encodePart(route.tab)}${route.tab === "play" && route.setting ? `/${route.setting}` : ""}` : ""}`;
    case "collection": return `#collection${route.tab ? `/${encodePart(route.tab)}` : ""}${route.tab === "packs" && route.seriesId ? `/${encodePart(route.seriesId)}` : ""}`;
    case "cases": return serializeRoute(CASES_ROUTE);
    case "personnel": return `#personnel${route.fighterId ? `/${encodePart(route.fighterId)}` : route.tab ? `/${encodePart(route.tab)}` : ""}`;
    case "campaigns": return `#campaigns/story${storyPath(route.story)}`;
    case "kata": return `#fundamentals/practice${route.edition ? `/${route.edition}${route.tab ? `/${encodePart(route.tab)}${route.problem ? `/${encodePart(route.problem)}` : ""}` : ""}` : ""}`;
    case "fieldtest": return route.view ? `#ladder/${route.view}` : "#ladder";
    case "forge": return forgeHash(route);
    case "save": return `#save${route.code ? `/${encodePart(route.code)}` : ""}`;
    case "duel": return `#${PLAY_HASH_PAGE}/friend${route.code ? `/${encodePart(route.code)}` : ""}`;
    case "replay": return `#replay${route.code ? `/${encodePart(route.code)}` : ""}`;
    case "daily": return "#today/daily";
    case "jobs": return route.posting ? `#today/jobs/${route.posting.day}/${route.posting.contractId}` : "#today/jobs";
    case "today": return route.schedule ? `#today/schedule${route.schedule === true ? "" : `/${route.schedule}`}` : "#today";
    case "fundamentals": return route.study
      ? `#fundamentals/${encodePart(route.study.examinerId)}/study/${encodePart(route.study.problemId)}`
      : "#fundamentals";
    case "review": return "#today/review";
    case "search": return `#search${route.query ? `/${encodePart(route.query)}` : ""}`;
  }
}

/** Old addresses that land somewhere else now; the address bar is rewritten (replace, so Back does not bounce). */
const LEGACY_MANUAL_HASH = /^#\/*(glossary|rulings|house-rules)(?:[/?].*)?$/i;
/** Short addresses that land on a page's folder tab; readRoute() writes the full address in the bar (#collection/wardrobe). */
const SHORT_HASH = /^#\/*wardrobe\/*$/i;
/** The retired Classic boards' addresses and the retired Campaigns' fighter links: readRoute() writes Story Mode's board. */
const RETIRED_STORY_HASH = /^#\/*campaigns\/+(?!story\/*(?:board|ledger)?\/*$)[^?]+$/i;
/** Boss Blitz's old and short addresses (#cases, #case-files; #boss-blitz, #bosses, #boss-rush): readRoute() writes its page. */
const RETIRED_BOSS_BLITZ_HASH = /^#\/*(?:case(?:s|-files)(?:[/?].*)?|boss(?:-blitz|es|-rush)(?:\/.*)?)$/i;
/** Desks that moved inside a page (the Daily Bout, the Job Board, the Quarterly Review under Today; Fight a Friend under
 *  Play; Kata Problems under The Fundamentals): readRoute() writes the new address (#today/jobs, #play/friend, …). */
const RETIRED_DESK_HASH = /^#\/*(?:daily|jobs|review|duel|kata)(?:[/?].*)?$/i;

export function readRoute(): SiteRoute {
  if (typeof window === "undefined") return fallbackRoute();
  if (LEGACY_PLAY_HASH.test(window.location.hash)) {
    window.history.replaceState(window.history.state, "", serializeRoute({ page: "playtest" }));
  }
  const route = parseRoute(window.location.hash);
  if (LEGACY_MANUAL_HASH.test(window.location.hash) || SHORT_HASH.test(window.location.hash) || RETIRED_STORY_HASH.test(window.location.hash) || RETIRED_BOSS_BLITZ_HASH.test(window.location.hash) || RETIRED_DESK_HASH.test(window.location.hash)) window.history.replaceState(window.history.state, "", serializeRoute(route));
  return route;
}

let lastNotified: string | null = null;

const notify = () => {
  const route = readRoute();
  lastNotified = serializeRoute(route);
  listeners.forEach((listener) => listener(route));
};

/**
 * The browser's own moves (Back, Forward, a link, a typed address): a hash change fires BOTH popstate and hashchange,
 * so the shell heard one move twice, and its second commit cut short the wait for a lazy page's heading (A11Y-D25).
 * A move to the route already told is told once.
 */
const notifyMoved = () => {
  if (serializeRoute(parseRoute(window.location.hash)) === lastNotified) return;
  notify();
};

const installNativeListeners = () => {
  if (nativeListenersInstalled || typeof window === "undefined") return;
  nativeListenersInstalled = true;
  window.addEventListener("popstate", notifyMoved);
  window.addEventListener("hashchange", notifyMoved);
};

export function subscribeToRoute(listener: (route: SiteRoute) => void) {
  installNativeListeners();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The history-state key an open sheet marks its own entry with (app/shell/overlay-history.ts); a new page never inherits it. */
export const OVERLAY_STATE_KEY = "paperFuOverlay";

/** History-state keys that belong to one entry (a screen's or the Story map's scroll): a new page never inherits them. */
export const ENTRY_STATE_PREFIX = "entry:";

const routeState = (transient = false) => {
  const { [OVERLAY_STATE_KEY]: _overlay, ...rest } = (typeof window !== "undefined" ? window.history.state ?? {} : {}) as Record<string, unknown>;
  const kept = Object.fromEntries(Object.entries(rest).filter(([key]) => !key.startsWith(ENTRY_STATE_PREFIX)));
  return { ...kept, ...(transient ? { ddbTransientRoute: true } : { ddbRoute: true }) };
};

/**
 * Change only the browser address for a routed overlay without notifying the
 * app shell. Quick Duel uses this so an open card Dossier exposes the same
 * #cards/DDB-... URL as the Card Library while the duel remains mounted.
 * Direct navigation/reload of that URL still resolves through parseRoute().
 */
export function pushTransientRoute(route: SiteRoute) {
  if (typeof window === "undefined") return;
  const hash = serializeRoute(route);
  if (window.location.hash === hash) return;
  window.history.pushState(routeState(true), "", hash);
}

export function replaceTransientRoute(route: SiteRoute) {
  if (typeof window === "undefined") return;
  const hash = serializeRoute(route);
  if (window.location.hash === hash) return;
  window.history.replaceState(routeState(true), "", hash);
}

const writeRoute = (route: SiteRoute, replace: boolean) => {
  if (typeof window === "undefined") return;
  const hash = serializeRoute(route);
  if (window.location.hash === hash) {
    notify();
    return;
  }
  // A page opened from a sheet takes over the sheet's entry, so no dead entry is left behind it for Back or Forward.
  if (replace || window.history.state?.[OVERLAY_STATE_KEY]) window.history.replaceState(routeState(), "", hash);
  else window.history.pushState(routeState(), "", hash);
  notify();
};

export const navigate = (route: SiteRoute) => writeRoute(route, false);

/** Waits for a sheet letting go of its entry, so the replace rewrites the page's own entry (app/shell/history-settle.ts). */
export const replaceRoute = (route: SiteRoute) => afterRelease(() => writeRoute(route, true));

export const topLevelRoute = (page: SitePage): SiteRoute => {
  switch (page) {
    case "home": return { page: "home" };
    case "playtest": return { page: "playtest" };
    case "learn": return { page: "learn" };
    case "quickstart": return { page: "quickstart" };
    case "story": return { page: "story" };
    case "rules": return { page: "rules" };
    case "cards": return { page: "cards" };
    case "manual": return { page: "manual" };
    case "lab": return { page: "lab" };
    case "settings": return { page: "settings" };
    case "collection": return { page: "collection" };
    case "cases": return CASES_ROUTE;
    case "personnel": return { page: "personnel" };
    case "campaigns": return { page: "campaigns", story: {} };
    case "kata": return { page: "kata" };
    case "fieldtest": return { page: "fieldtest" };
    case "forge": return { page: "forge" };
    case "save": return { page: "save" };
    case "duel": return { page: "duel" };
    case "replay": return { page: "replay" };
    case "bulletin": return { page: "bulletin" };
    case "daily": return { page: "daily" };
    case "jobs": return { page: "jobs" };
    case "today": return { page: "today" };
    case "fundamentals": return { page: "fundamentals" };
    case "review": return { page: "review" };
    case "search": return { page: "search" };
  }
};

