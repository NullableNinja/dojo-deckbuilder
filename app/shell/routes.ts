// The route table: one row per page the shell can show (the long note on ROUTES below says how to add one).
import type { ComponentProps, ComponentType } from "react";
import headerCardsUrl from "../assets/art/cards-archive-v3.webp";
import headerRulesUrl from "../assets/art/full-rules-field-guide-v1.webp";
import type { ToastInput } from "../ui/paper-toast-context";
import { lazyWithRetry } from "./lazy-with-retry";
import type { SitePage, SiteRoute } from "./routing";
import type SettingsPage from "./settings-page";
import { pageLabel } from "./site-navigation";

/**
 * The route table: every page the shell can show, one row per line, sorted by hash. A new page is one new line here
 * (plus its address in routing.ts); CompanionApp (app/shell/companion-app.tsx) only reads the table.
 *
 * Append-only registry (docs/cleanup/plan.md): keep one route per line so parallel branches each add a line and merge
 * cleanly. scripts/lib/route-preload.mjs reads these lines at build time, so each row's `import("…")` and `preload`
 * list must stay on its own line.
 *
 * Each page is its own chunk, so Home and the shell never download the mat (the largest chunk), the card databases or
 * the rulebook (docs/performance-audit.md); Story Mode's home (the Saga) never loads the mat either.
 *
 * A row:
 * - `hash`: the first part of the public address (#ladder), which is also the route-preload key;
 * - `id`: the page id routes use (`{ page: "fieldtest" }`); `also`: a second page id drawn by the same page (#save is
 *   Settings opened on "Your saves", one page with Settings, so turning between them keeps it mounted);
 * - `page`: the lazily loaded page (its own chunk), "shell" for Home (part of the shell's first paint), or null when this
 *   build leaves it out;
 * - `loading`: the words shown while the page's file loads; `props`: what the page is given, from the route and the shell;
 * - `gate`: "dev" for an internal page that production builds never render or name (AGENTS.md: the Design Lab);
 * - `title`: the whole document title, when it is not "<page label> · Dojo Deckbuilder";
 * - `preload`: older or alias addresses that open this page, for the route preload map.
 */
export type RouteLoading = "mat" | "page" | "forge" | "none";

/** What the shell hands its pages: navigation, the theme, toasts and the personal settings it files. */
export type RouteShell = {
  goTo: (page: Exclude<SitePage, "search">) => void;
  theme: "light" | "dark";
  toggleTheme: () => void;
  onToast: (toast: ToastInput) => void;
  settings: Omit<ComponentProps<typeof SettingsPage>, "saveCode" | "openSaves" | "routeTab" | "routeSetting">;
};

type RouteOf<Page extends SitePage> = Extract<SiteRoute, { page: Page }>;
type PageComponent<Props> = ComponentType<Props>;

export type RouteRow = {
  hash: string;
  id: SitePage;
  also?: SitePage;
  page: PageComponent<any> | "shell" | null;
  loading: RouteLoading;
  props?: (route: SiteRoute, shell: RouteShell) => object;
  gate?: "dev";
  title?: string;
  preload?: readonly string[];
};

type PropsOf<Id extends SitePage, Props> = (route: RouteOf<Id>, shell: RouteShell) => Props;
type RowInput<Id extends SitePage, Also extends SitePage, Props> = Omit<RouteRow, "id" | "also" | "page" | "props"> & {
  id: Id;
  also?: Also;
  page: PageComponent<Props> | "shell" | null;
} & (object extends Props ? { props?: PropsOf<Id | Also, Props> } : { props: PropsOf<Id | Also, Props> });

/** One typed row: its `props` must fit its page, for the routes it is drawn on, and a page that needs props gets them. */
const row = <Id extends SitePage, Also extends SitePage = never, Props = object>(input: RowInput<Id, Also, Props>) => input as RouteRow;

export const ROUTES: readonly RouteRow[] = [
  row({ hash: "bulletin", id: "bulletin", loading: "page", page: lazyWithRetry(() => import("../home/bulletin-board")), props: (route) => ({ focusIncident: route.notice === "weekly-incident" }), title: "Department Bulletin · Dojo Deckbuilder" }),
  row({ hash: "campaigns", id: "campaigns", loading: "mat", page: lazyWithRetry(() => import("../story/story-home")), props: (route) => ({ board: route.story.view === "board", ledger: route.story.view === "ledger", ledgerChapter: route.story.chapterId, nightShift: route.story.view === "night-shift" }) }),
  row({ hash: "cards", id: "cards", loading: "page", page: lazyWithRetry(() => import("../cards/card-pages").then((module) => ({ default: module.CardsPage }))), props: (route) => ({ cardId: route.cardId, view: route.view, headerArt: headerCardsUrl }), preload: ["card", "printing"] }),
  row({ hash: "collection", id: "collection", loading: "page", page: lazyWithRetry(() => import("../cards/card-pages").then((module) => ({ default: module.CollectionRoute }))), props: (route) => ({ routeTab: route.tab, seriesId: route.seriesId }) }),
  row({ hash: "daily", id: "daily", loading: "mat", page: lazyWithRetry(() => import("../today/daily-desk")) }),
  row({ hash: "duel", id: "duel", loading: "mat", page: lazyWithRetry(() => import("../play/friends-page")), props: (route) => ({ code: route.code }) }),
  row({ hash: "forge", id: "forge", loading: "forge", page: lazyWithRetry(() => import("../forge/card-forge-page")), props: (route) => ({ route }) }),
  row({ hash: "fundamentals", id: "fundamentals", loading: "mat", page: lazyWithRetry(() => import("../learn/fundamentals-page")), props: (route) => ({ study: route.study }) }),
  row({ hash: "home", id: "home", loading: "none", page: "shell", title: "Dojo Deckbuilder — Paper. Fists. Filing." }),
  row({ hash: "jobs", id: "jobs", loading: "mat", page: lazyWithRetry(() => import("../today/job-board-page")), props: (route) => ({ focusPosting: route.posting }) }),
  row({ hash: "kata", id: "kata", loading: "mat", page: lazyWithRetry(() => import("../learn/kata-page")), props: (route) => ({ edition: route.edition, routeTab: route.tab, routeProblem: route.problem }) }),
  row({ hash: "lab", id: "lab", loading: "none", gate: "dev", page: import.meta.env.DEV ? lazyWithRetry(() => import("../labs/design-lab")) : null, props: (_route, shell) => ({ theme: shell.theme, onToggleTheme: shell.toggleTheme, onToast: shell.onToast }) }),
  row({ hash: "ladder", id: "fieldtest", loading: "mat", page: lazyWithRetry(() => import("../ladder/ladder-page")), props: (route) => ({ view: route.view }), preload: ["fieldtest"] }),
  row({ hash: "learn", id: "learn", loading: "page", page: lazyWithRetry(() => import("../learn/learn-page")), props: (route) => ({ examiner: route.examiner, problem: route.problem }) }),
  row({ hash: "manual", id: "manual", loading: "page", page: lazyWithRetry(() => import("../learn/field-manual-page")), props: (route) => ({ tab: route.tab, entry: route.entry, part: route.part }), preload: ["glossary", "rulings", "house-rules"] }),
  row({ hash: "personnel", id: "personnel", loading: "mat", page: lazyWithRetry(() => import("../career/personnel-page")), props: (route) => ({ fighterId: route.fighterId, routeTab: route.tab }) }),
  row({ hash: "play", id: "playtest", also: "cases", loading: "mat", page: lazyWithRetry(() => import("../play/play-setup")), props: (_route, shell) => ({ goTo: shell.goTo }), preload: ["playtest", "cases"] }),
  row({ hash: "quickstart", id: "quickstart", loading: "page", page: lazyWithRetry(() => import("../learn/reference-pages").then((module) => ({ default: module.QuickStartView }))), props: (route, shell) => ({ goTo: shell.goTo, topic: route.topic }) }),
  row({ hash: "replay", id: "replay", loading: "mat", page: lazyWithRetry(() => import("../replay/replay-page")), props: (route) => ({ code: route.code }) }),
  row({ hash: "review", id: "review", loading: "mat", page: lazyWithRetry(() => import("../today/quarterly-review-page")) }),
  row({ hash: "rules", id: "rules", loading: "page", page: lazyWithRetry(() => import("../learn/rules-reader").then((module) => ({ default: module.RulesReader }))), props: (route) => ({ initialChapterId: route.chapterId ?? "", initialSectionId: route.sectionId ?? "", headerArt: headerRulesUrl }) }),
  row({ hash: "search", id: "search", loading: "page", page: lazyWithRetry(() => import("./search-page")), props: (route) => ({ query: route.query ?? "" }) }),
  row({ hash: "settings", id: "settings", also: "save", loading: "page", page: lazyWithRetry(() => import("./settings-page")), props: (route, shell) => ({ ...shell.settings, saveCode: route.page === "save" ? route.code : undefined, routeTab: route.page === "settings" ? route.tab : undefined, routeSetting: route.page === "settings" ? route.setting : undefined, openSaves: route.page === "save" }), preload: ["save"] }),
  row({ hash: "story", id: "story", loading: "page", page: lazyWithRetry(() => import("../learn/reference-pages").then((module) => ({ default: module.BackstoryView }))), props: (_route, shell) => ({ goTo: shell.goTo }) }),
  row({ hash: "today", id: "today", loading: "page", page: lazyWithRetry(() => import("../today/today-page")), props: (route) => ({ schedule: route.schedule }), title: "Today · Dojo Deckbuilder" }),
];

const ROUTE_BY_PAGE = new Map<SitePage, RouteRow>(ROUTES.flatMap((entry) => (entry.also ? [[entry.id, entry], [entry.also, entry]] : [[entry.id, entry]])));

/** The row that draws a page (#save is drawn by Settings' row). */
export const routeOf = (page: SitePage): RouteRow | undefined => ROUTE_BY_PAGE.get(page);

/** The page a route shows: pages that share a row are one page, so moving between them keeps it mounted. */
export const samePage = (page: SitePage): SitePage => routeOf(page)?.id ?? page;

/** The document title for a page. */
export const documentTitle = (page: SitePage) => routeOf(page)?.title ?? `${pageLabel(page)} · Dojo Deckbuilder`;
