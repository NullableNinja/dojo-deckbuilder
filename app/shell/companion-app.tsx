"use client";

import { CoffeeSlip } from "../platform/support-links";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentProps, type ComponentType, type CSSProperties, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";
import { lazyWithRetry } from "./lazy-with-retry";
import { mayPrefetch } from "./prefetch-network";
import { PageGuard } from "./page-guard";
import { clearLaunch } from "../play/launch-queue";
import { AgentAvatar } from "../platform/agent-avatar";
import { pictureUrl, type AvatarPicture } from "../platform/avatar-picture";
import { pictureStore, usePicture } from "../platform/picture-store";
import { AVATAR_IMAGES } from "../platform/avatar-catalog";
import { FIGHTER_CARDS, type IndexedFighter } from "../cards/card-index.ts";
import { paperScrollBehavior, ToastContext, usePaperToast, type ToastInput, type ToastKind } from "../ui/paper-toast-context";
import { LeadActions, MobileDojoHome } from "../home/mobile-dojo-home";
import { NextGoal } from "../home/home-goal";
import { homeLead, type GuestFighter, type OrientationOffer } from "../home/home-lead";
import { ModeGate, packsLockedAt, useModeAccess } from "../play/mode-gate";
import { ModeRevealMount } from "../play/mode-reveal-stage";
import { reprintNoteMayBeOwed } from "../cards/reprinted-cards-gate";
import { DeferredCeremonyMount } from "../collection/deferred-ceremony-mount";
import { facingProps } from "../mat/fighter-art";
import { TodayChecklist } from "../today/today-checklist";
import "./shell.css";
import { PageFlags } from "./page-flags.ts";
import { AgentNameForm } from "../platform/agent-name-form";
import { type AgentIdentity } from "../platform/agent-identity.ts";
import { homeHero } from "../home/home-hero";
import { usePersonnel } from "../career/use-personnel";
import { sagaRunLine, sagaStatus } from "../story/story-status";
import { fieldTestStatus } from "../ladder/ladder-status";
import { applyCosmetics, COSMETICS, equipped, useEquipped, worn } from "../collection/cosmetics";
import { useEntitlements } from "../career/use-entitlements";
import "../collection/cosmetics.css";
import { launchOrientation, needsOrientation, skipOrientation, undoOrientationSkip } from "../learn/orientation-launch";
import { CareerBand, useCareerSummary } from "../career/career-ui";
import { navigate, readRoute, replaceRoute, topLevelRoute, type SitePage, type SiteRoute } from "./routing";
import { backRoute, isTabRoot, placeById, SHELL_DESKTOP_QUERY } from "./site-navigation";
import { TaskDotsContext, useShellOpenTasks } from "../today/use-open-tasks";
import { routeOf, samePage, type RouteLoading, type RouteRow, type RouteShell } from "./routes";
import type { DeskLive } from "./desk";
import { presentationOf, readUserPreferences, readUserProfileText, resolveTheme, saveThemeChoice, storedThemeChoice, updateUserPreferences, watchThemeChoice, watchUserProfile, type AccentKey, type AvatarKey, type PresentationPreferences, type ThemeChoice } from "../platform/user-preferences";
import { useMediaQuery } from "../ui/use-media-query";
import { useNearViewport } from "../ui/use-near-viewport";
import { skipStaleOverlayEntries, useBackCloses } from "./use-back-closes";
import { SaveTroubleNotices } from "../platform/save-trouble";
import { KeptAsideNotices } from "../platform/unreadable-notice";
import { readSavedMatch } from "../mat/saved-match.ts";
import { AUTO_FINISHED_EVENT, LIVE_BOUT_EVENT } from "../mat/auto-finished.ts";
import { KEPT_ASIDE_NOTE, ShellHold, toastWaits, useShellCosmeticHeld, useShellHold, useShellMatch, useShellOverlay } from "./shell-busy-hooks";
import { StillBehindOverlay } from "./still-behind-overlay.ts";
import { ShellBar } from "./shell-bar";
import { ShellTop } from "./shell-top";
import { CARD_VARIANT } from "../platform/agent-card-model";
import { badgeAccount } from "../platform/agent-badge";
import { OFFICE_STAMP } from "../career/badge-office";
import { cloudEnabled, framedPage } from "../platform/cloud-config";
import { useCloudStatus } from "../platform/cloud-runtime";
import { snoozeAfterSignInClosed } from "../platform/signin-reminder.tsx";
import { SignInReminder } from "../platform/signin-reminder.tsx";
import { useCareer } from "../career/use-career";
import { AgentBadge } from "../platform/agent-badge-button";
import { LiveBoutMount } from "../mat/live-bout-mount";
import { softFailure } from "../platform/soft-failure.ts";

import { scrollPageTo } from "../ui/page-scroll";
import { useRouteMoves } from "./route-motion";
import { useEdgeSwipeBack } from "./edge-swipe";
import { AgentCardExtras, BackToTop, BrandMark, SiteFooter } from "./companion-parts";
import { useAgentNaming, useIdCardEvents, useIdCardState, useModeSeals, useDeskControl, useDeskSearchShortcut, useDocumentPaint, usePageArrival, usePressHaptic, useScrollProgress, useShellStartup, useStoryPrefetch, useToastEvents, useToasts, type PaperToast } from "./companion-hooks";
// An automatic notice can wait for the next visit if its files are unavailable. Views the player opens still use
// lazyWithRetry and offer recovery when their files cannot be loaded.
function lazyOptional<Props>(label: string, load: () => Promise<ComponentType<Props>>) {
  return lazy<ComponentType<Props>>(async () => {
    try {
      return { default: await load() };
    } catch (error) {
      softFailure(label, error);
      return { default: () => null };
    }
  });
}

// "While you were out" and "Before you go" (docs/offline-play.md) load after the page paints.
const AwayLane = lazyOptional("away-reports-load", async () => (await import("../career/away-lane")).default);
/** The Saga's save record (engine/story/saga.mjs SAGA_KEY), read only to see whether a run is waiting. */
// Home's two card panels sit below the fold and draw card faces (the face renderer, the Forge's art): their own chunks.
const HomeCardOfTheDay = lazyWithRetry(() => import("../home/home-card-of-the-day").then((module) => ({ default: module.HomeCardOfTheDay })));
const HomeForgeFive = lazyWithRetry(() => import("../forge/forge-showcase").then((module) => ({ default: module.HomeForgeFive })));
/** The Card of the Day's own paper skeleton, while its file loads. */
const CardOfTheDayLoading = () => <section className="shell home-block cotd" aria-labelledby="cotd-title" aria-busy="true">
  <div className="cotd-card"><div className="cotd-print cotd-print--pending" aria-hidden="true"><i /><i /><i /><i /></div><span className="cotd-pin" aria-hidden="true" /></div>
  <div className="cotd-copy"><span className="home-block-tab" aria-hidden="true" /><h2 id="cotd-title">Card of the day<span className="sr-only">: loading today's card</span></h2><p className="cotd-skeleton" aria-hidden="true"><i /><i /></p></div>
</section>;
// The Desk and Field Agent ID open on a tap. Warm their chunks when the page is idle and the connection allows it.
const loadDesk = () => import("./desk");
const loadAgentCard = () => import("../platform/agent-card");
const Desk = lazyWithRetry(() => loadDesk().then((module) => ({ default: module.Desk })));
const prefetchShellMenus = () => {
  if (!mayPrefetch(navigator)) return;
  const run = () => {
    if (!mayPrefetch(navigator)) return;
    loadDesk().catch((error) => softFailure("desk-prefetch", error));
    loadAgentCard().catch((error) => softFailure("agent-card-prefetch", error));
  };
  if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(run, { timeout: 4000 });
  else window.setTimeout(run, 2000);
};
// Home's lower half on a phone (the Card of the day · Forge Five folder) draws card
// faces and reads the Forge: one chunk of its own, like the stacked Home's card panels (docs/performance-audit.md).
const loadHomeFolder = () => import("../home/home-folder");
const LazyHomeLowerFolder = lazyWithRetry(() => loadHomeFolder().then((module) => ({ default: module.HomeLowerFolder })));
function HomeLowerFolder(props: { oriented: boolean }) {
  const [focused, setFocused] = useState(false);
  const [ref, near] = useNearViewport<HTMLDivElement>("240px 0px", focused);
  return <div ref={ref} role="group" aria-label="Around the dojo" tabIndex={near ? undefined : 0} onFocus={() => setFocused(true)}>
    {near && <Suspense fallback={null}><LazyHomeLowerFolder {...props} /></Suspense>}
  </div>;
}
// A closed badge must not put a file-load notice in the header when the ID card was never downloaded.
const LazyAgentCard = lazyWithRetry(() => loadAgentCard().then((module) => ({ default: module.AgentCard })));
const LazyBadgeOffice = lazyWithRetry(() => import("../career/badge-office-view").then((module) => ({ default: module.BadgeOffice })));
const AgentCard = (props: ComponentProps<typeof LazyAgentCard>) => props.open ? <Suspense fallback={null}><LazyAgentCard {...props} /></Suspense> : null;
const BadgeOffice = (props: ComponentProps<typeof LazyBadgeOffice>) => <Suspense fallback={null}><LazyBadgeOffice {...props} /></Suspense>;
// The page-wide series celebration (certificates, confetti) waits for a completed series: its own chunk, mounted right
// after first paint.
const LazySeriesCelebrationHost = lazyOptional("series-celebration-load", async () => (await import("../collection/series-celebration-host")).SeriesCelebrationHost);
const SeriesCelebrationHost = () => <Suspense fallback={null}><LazySeriesCelebrationHost /></Suspense>;
// "Your cards were reprinted" waits for a quiet Home. Once it can open, keep it mounted as the route changes so
// a note that appeared can record that it was seen when the player leaves.
const LazyReprintedCardsMount = lazyOptional("reprinted-cards-load", async () => (await import("../cards/reprinted-cards")).ReprintedCardsMount);
function ReprintedCardsMount({ route }: ComponentProps<typeof LazyReprintedCardsMount>) {
  const onHome = route.page === "home";
  const [visitedHome, setVisitedHome] = useState(onHome);
  useEffect(() => { if (onHome) setVisitedHome(true); }, [onHome]);
  return onHome || visitedHome ? <Suspense fallback={null}><LazyReprintedCardsMount route={route} /></Suspense> : null;
}
const MatLoading = () => <div className="mat-loading" role="status"><b>Unfolding the mat…</b><span>Filing your fighter paperwork.</span></div>;
/** A reference page's words while its file loads. */
const PageLoading = () => <div className="mat-loading" role="status"><b>Pulling the file…</b><span>The clerk is checking the cabinet.</span></div>;
/** The Card Forge's own words while its page loads (the mat's would promise a match). */
const ForgeLoading = () => <div className="mat-loading" role="status"><b>Opening the Forge…</b><span>Laying out the requisition forms.</span></div>;
type ViewId = Exclude<SitePage, "search">;
type Theme = "light" | "dark";
export type { ToastKind, ToastInput };


/* An internal route (gate "dev" in app/shell/routes.ts, the Design Lab: AGENTS.md) is never rendered or named by a
   production build, so its address opens Home there, with Home's title, tab, route attribute and aria-current. */
const publicRoute = (route: SiteRoute): SiteRoute => (routeOf(route.page)?.gate === "dev" && !import.meta.env.DEV ? { page: "home" } : route);

/** The words each kind of page shows while its file loads. */
const ROUTE_LOADING: Record<RouteLoading, ReactNode> = { mat: <MatLoading />, page: <PageLoading />, forge: <ForgeLoading />, none: null };

/** A page from the route table, given its props from the route and the shell. */
function RoutedPage({ entry, route, shell }: { entry: RouteRow; route: SiteRoute; shell: RouteShell }) {
  if (!entry.page || entry.page === "shell") return null;
  const Page = entry.page;
  return <Suspense fallback={ROUTE_LOADING[entry.loading]}><Page {...entry.props?.(route, shell)} /></Suspense>;
}

/**
 * The profile as stored now, re-read whenever it changes (this tab's choices, a cloud merge, another tab). The shell
 * keeps no copy of its own: a copy read at page load and written back later undid every choice filed since
 * (decision 307). Choices are filed with `updateUserPreferences`, one field at a time, and show from here.
 */
function useStoredProfile() {
  const text = useSyncExternalStore(watchUserProfile, readUserProfileText, readUserProfileText);
  // The stored text is what changes; reading parses it (and the legacy Design Lab record) into the profile.
  return useMemo(() => readUserPreferences(), [text]);
}


function PaperToastItem({ toast, onDismiss }: { toast: PaperToast; onDismiss: (id: number) => void }) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [touchPaused, setTouchPaused] = useState(false);
  const paused = hovered || focused || touchPaused;
  const duration = toast.duration ?? 4200;
  const remainingRef = useRef(duration);
  const startedAtRef = useRef<number | null>(null);
  useEffect(() => { remainingRef.current = duration; }, [duration, toast.id]);
  useEffect(() => {
    if (paused) return;
    startedAtRef.current = performance.now();
    const timeout = window.setTimeout(() => onDismiss(toast.id), Math.max(0, remainingRef.current));
    return () => {
      window.clearTimeout(timeout);
      if (startedAtRef.current !== null) {
        remainingRef.current = Math.max(0, remainingRef.current - (performance.now() - startedAtRef.current));
        startedAtRef.current = null;
      }
    };
  }, [duration, onDismiss, paused, toast.id]);

  const toastStyle = { "--toast-duration": `${duration}ms` } as CSSProperties;
  return <article className={`paper-toast paper-toast--${toast.kind ?? "note"} paper-toast--variant-${toast.variant ?? 1}`} data-paused={paused ? "true" : undefined} role={toast.kind === "warning" || toast.kind === "critical" ? "alert" : "status"} style={toastStyle}
    onPointerEnter={(event) => { if (event.pointerType !== "touch") setHovered(true); }} onPointerLeave={() => setHovered(false)}
    onPointerUp={(event) => { if (event.pointerType === "touch" && !(event.target as Element).closest("button, a")) setTouchPaused((value) => !value); }}
    onFocus={() => setFocused(true)} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false); }} onKeyDown={(event) => { if (event.key === "Escape") onDismiss(toast.id); }}>
    <i className="paper-toast-tape" aria-hidden="true" />
    <div className="paper-toast-mark" aria-hidden="true">{toast.kind === "success" ? "✓" : toast.kind === "warning" || toast.kind === "critical" ? "!" : toast.kind === "stamp" ? "✦" : "•"}</div>
    <div className="paper-toast-copy"><span>{toast.eyebrow ?? "Dojo Desk"}</span><strong>{toast.title}</strong>{toast.message && <p>{toast.message}</p>}{toast.action && <button type="button" className="paper-toast-action" onClick={() => { toast.action?.onAct(); onDismiss(toast.id); }}>{toast.action.label}</button>}</div>
    <button type="button" className="paper-toast-close" onClick={() => onDismiss(toast.id)} aria-label={`Dismiss ${toast.title}`}>×</button>
    <b className="paper-toast-progress" aria-hidden="true" />
  </article>;
}

/** Toasts wait their turn by app/shell/shell-busy.ts toastWaits: none covers an overlay but a warning, and cosmetic news
    waits for a quiet Home (no live match (UX-17), tour or first-visit introduction), then shows with its full time. */
function PaperToastStack({ toasts, home, onDismiss }: { toasts: PaperToast[]; home: boolean; onDismiss: (id: number) => void }) {
  const overlay = useShellOverlay(), match = useShellMatch(), cosmeticHeld = useShellCosmeticHeld();
  const now = { overlay, match, cosmeticHeld, home }, shown = toasts.filter((toast) => !toastWaits(toast, now)), keptHeld = toastWaits(KEPT_ASIDE_NOTE, now);
  // Kept-aside notes come last: the phone stack shows only the newest two, so they are never the ones hidden.
  return <aside className="paper-toast-stack" aria-label="Dojo notifications" aria-live="polite" data-held={shown.length < toasts.length || keptHeld ? "true" : undefined}><SaveTroubleNotices />{shown.map((toast) => <PaperToastItem key={toast.id} toast={toast} onDismiss={onDismiss} />)}<KeptAsideNotices held={keptHeld} /></aside>;
}

const fighterCutoutModules = import.meta.glob<string>(["../assets/fighters/*/portrait.webp", "../../content/additions/fighters/*/portrait.webp"], { eager: true, query: "?url", import: "default" });
const FIGHTER_CUTOUTS: Record<string, string> = Object.fromEntries(Object.entries(fighterCutoutModules).map(([path, url]) => [path.split("/").at(-2) ?? path, url]));
const fighterSlug = (name: string) => name.toLocaleLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
type HomeFighter = { card: IndexedFighter; art: string };
/** What the stage needs to stand a fighter: a name, stats for the plate, and the cut-out. */
type StageFighter = { card: Pick<IndexedFighter, "name" | "stats">; art: string };
const HOME_FIGHTERS: HomeFighter[] = FIGHTER_CARDS
  .flatMap((card) => { const art = FIGHTER_CUTOUTS[fighterSlug(card.name)]; return art ? [{ card, art }] : []; });
const HOME_ROSTER = HOME_FIGHTERS.map((fighter) => fighter.card.catalogId);
const HOME_FIGHTER_BY_ID = new Map(HOME_FIGHTERS.map((fighter) => [fighter.card.catalogId, fighter]));
const fighterStat = (card: StageFighter["card"], key: string) => card.stats?.[key] ?? "—";
/** A fighter outside the catalog (Orientation's Dummy) on the stage: its own name and stats, its cut-out by picture folder. */
const guestStandee = (guest: GuestFighter): StageFighter | undefined => FIGHTER_CUTOUTS[guest.cutout] ? { card: guest, art: FIGHTER_CUTOUTS[guest.cutout] } : undefined;

function FighterStandee({ fighter, side }: { fighter: StageFighter; side: "left" | "right" }) {
  return <figure className={`standee standee--${side}`}>
    <div className="standee-art"><img {...facingProps(fighter.art)} src={fighter.art} alt={`${fighter.card.name}, Dojo Deckbuilder fighter`} decoding="async" /></div>
    <span className="standee-base" aria-hidden="true" />
    <figcaption className="standee-plate">
      <b>{fighter.card.name}</b>
      <span className="standee-stats"><i>ATK <strong>{fighterStat(fighter.card, "ATK")}</strong></i><i>DEF <strong>{fighterStat(fighter.card, "DEF")}</strong></i><i>SPD <strong>{fighterStat(fighter.card, "Speed")}</strong></i></span>
    </figcaption>
  </figure>;
}

/**
 * The Desk's "pick up where you left off" strip: a match kept on the mat, else a Story Mode run, else (before the first
 * match) the way in. Nothing otherwise: the drawers start with Quick Duel anyway.
 */
function deskLiveStrip(): DeskLive {
  const match = readSavedMatch();
  if (match) return { eyebrow: "Pick up where you left off", title: `${match.label} · your match is waiting`, artUrl: HOME_FIGHTER_BY_ID.get(match.fighterId)?.art, route: { page: "playtest", resume: true } };
  const story = sagaStatus().active;
  if (story) return { eyebrow: "Pick up where you left off", title: `Story Mode · ${sagaRunLine(story)}`, artUrl: story.fighterId ? HOME_FIGHTER_BY_ID.get(story.fighterId)?.art : undefined, route: { page: "campaigns", story: { view: "board" } } };
  if (needsOrientation()) return { eyebrow: "Start here", title: "Your first match", introductory: true, route: { page: "playtest" } };
  return null;
}

/**
 * Bumps when a bout moves into the live pop-up or a bout handed to Auto is filed. The mat saves its duel as it leaves and
 * the pop-up marks it as its own a moment later, so Home re-reads the saved match then rather than offer to resume a
 * bout that is playing in the pop-up (docs/auto-battle-reel-plan.md §3.6).
 */
function useLiveBoutChanges() {
  const [changes, setChanges] = useState(0);
  useEffect(() => {
    const bump = () => setChanges((count) => count + 1);
    window.addEventListener(LIVE_BOUT_EVENT, bump);
    window.addEventListener(AUTO_FINISHED_EVENT, bump);
    return () => { window.removeEventListener(LIVE_BOUT_EVENT, bump); window.removeEventListener(AUTO_FINISHED_EVENT, bump); };
  }, []);
  return changes;
}

/**
 * Orientation Day's two fighters for Home's lead, loaded only while it is offered: the guided fight's data carries the card
 * catalog, which Home's first paint must not (scripts/check/check-bundle-budget.mjs). Until then the lead stands alone.
 */
function useOrientationCast(offered: boolean): OrientationOffer["cast"] | null {
  const [cast, setCast] = useState<OrientationOffer["cast"] | null>(null);
  useEffect(() => {
    if (!offered) return;
    let live = true;
    import("../learn/orientation").then((module) => { if (live) setCast(module.orientationCast()); }).catch((error) => softFailure("orientation-cast-load", error));
    return () => { live = false; };
  }, [offered]);
  return cast;
}

function HomeView({ goTo, displayName, avatar, pictureSrc }: { goTo: (view: ViewId) => void; displayName: string; avatar: AvatarKey; pictureSrc: string | null }) {
  const notify = usePaperToast();
  const careerSummary = useCareerSummary();
  const access = useModeAccess();
  const personnel = usePersonnel();
  const compact = useMediaQuery("(max-width: 860px), (max-width: 1099px) and (max-height: 500px) and (orientation: landscape)");
  const [oriented, setOriented] = useState(() => !needsOrientation());
  const liveBoutChanges = useLiveBoutChanges();
  const loadedCast = useOrientationCast(!oriented);
  const hero = useMemo(() => HOME_ROSTER.length ? homeHero(sagaStatus(), personnel.fighters, HOME_ROSTER, readSavedMatch()) : null, [personnel, liveBoutChanges]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!hero) return null;
  const dismissOrientation = () => {
    setOriented(true);
    skipOrientation();
    notify({ group: "orientation", title: "Orientation skipped", message: "You can start Orientation again from Learn.", duration: 7000,
      action: { label: "Undo", onAct: () => { undoOrientationSkip(); setOriented(!needsOrientation()); } } });
  };
  // One lead at every width (W2-04): the phone card and the wide stage say and do the same thing.
  const lead = homeLead(hero, fieldTestStatus(), oriented ? undefined : { onStart: launchOrientation, onSkip: dismissOrientation, cast: loadedCast ?? { fighterId: hero.faceOff.fighterId } });
  const fighter = HOME_FIGHTER_BY_ID.get(lead.fighterId) ?? HOME_FIGHTER_BY_ID.get(hero.faceOff.fighterId)!;
  const opponent = lead.guest ? guestStandee(lead.guest) : lead.opponentId ? HOME_FIGHTER_BY_ID.get(lead.opponentId) : undefined;
  return <main className="home-v3">
    {/* 1. The player's own game: two paper standees (or one) on a cut-paper stage, and one action. */}
    {!compact && <div className="shell"><NextGoal /></div>}
    {/* Phones: the lobby (W2-03) as one screen, its lower folder (pages-plan M9) and the coffee slip in the screen's body. */}
    {compact ? <MobileDojoHome hero={hero} lead={lead}><HomeLowerFolder oriented={oriented} /><CoffeeSlip /></MobileDojoHome> : <section className="bout" aria-labelledby="bout-title">
      {lead.intro && <ShellHold reason="intro" />}
      <div className="bout-stage" aria-hidden="true"><span className="bout-burst" /><span className="bout-curtain bout-curtain--left" /><span className="bout-curtain bout-curtain--right" /><span className="bout-floor" /></div>
      <div className="bout-copy shell">
        <span className="bout-eyebrow"><AgentAvatar fallback={AVATAR_IMAGES[avatar]} picture={pictureSrc} />Welcome back, {displayName} · {lead.stamp ?? "Ready when you are"}</span>
        <h1 id="bout-title">{lead.title}<em>{lead.detail}</em></h1>
      </div>
      <div className={`bout-ring shell${opponent ? "" : " bout-ring--solo"}`}>
        <FighterStandee fighter={fighter} side="left" />
        {opponent && <><div className="bout-vs"><b aria-hidden="true">VS</b><span className="sr-only">versus</span></div><FighterStandee fighter={opponent} side="right" /></>}
      </div>
      <div className="bout-actions shell"><LeadActions lead={lead} actionClass="bout-fight" secondaryClass="button ghost" /></div>
    </section>}

    {!compact && <>
      <TodayChecklist />

      {careerSummary && <CareerBand summary={careerSummary} onGo={(page) => goTo(page)} />}

      {/* Card of the day, from the Second Printing (the Card Library's main catalog). */}
      <Suspense fallback={<CardOfTheDayLoading />}><HomeCardOfTheDay onBrowse={() => goTo("cards")} /></Suspense>

      {/* Your Forge Five, beside the card of the day: once you have been through Orientation Day or a match. */}
      <Suspense fallback={null}><HomeForgeFive oriented={oriented} /></Suspense>
    </>}

    {/* "Coffee break?": Home only, never the first visit, after a few matches, at most once a fortnight (app/platform/support.ts). */}
    {!compact && <CoffeeSlip />}

    {/* Send them to the mat (wide screens: on a phone the hero, Today and the Thumb Tabs already do). */}
    {!compact && <section className="home-final" aria-labelledby="final-title">
      <div className="shell home-final-inner"><h2 id="final-title">The mat is waiting.<em>The clipboard is not.</em></h2><div><button type="button" className="bout-fight" onClick={() => goTo("playtest")}>Play Quick Duel <span aria-hidden="true">→</span></button>{access.forPage("duel")?.open !== false && <button type="button" className="button ghost" onClick={() => navigate({ page: "duel" })}>Fight a friend</button>}<button type="button" className="button ghost" onClick={() => goTo("learn")}>Learn in 10 minutes</button><button type="button" className="button ghost" onClick={() => goTo("story")}>Read the backstory</button></div></div>
    </section>}
  </main>;
}

/** How Settings files the picture, accent and avatar: each handler files its own field, then says so (decision 307). */
const settingsFiling = (pushToast: (toast: ToastInput) => void): Pick<RouteShell["settings"], "onPictureChange" | "onAccentChange" | "onAvatarChange"> => ({
  onPictureChange: (next: AvatarPicture) => { pictureStore.set(next); pushToast({ kind: "stamp", eyebrow: "Personal settings", title: next.source === "built-in" ? "Avatar filed" : "Picture filed", message: next.source === "built-in" ? "Back to your fighter avatar." : "Your ID card wears it now.", duration: 2800 }); },
  onAccentChange: (next) => { updateUserPreferences({ accent: next }); pushToast({ kind: "stamp", eyebrow: "Personal settings", title: `${next.toLocaleUpperCase()} accent filed`, message: "The whole game has received the memo.", duration: 2800 }); },
  onAvatarChange: (next) => { updateUserPreferences({ avatar: next }); pushToast({ kind: "stamp", eyebrow: "Personal settings", title: "Avatar filed", message: "The new field agent has been cleared for the dojo.", duration: 2800 }); },
});


export default function CompanionApp() {
  const [route, setRoute] = useState<SiteRoute>(() => publicRoute(readRoute()));
  useStoryPrefetch();
  // The Desk (app/shell/desk.tsx): closed, or open with the drawers or with the search focused.
  const [desk, setDesk] = useState<{ search: boolean } | null>(null);
  const deskOpen = desk !== null;
  // One theme record (UX review, point 7): the player's choice, or "system" (the default) to follow the device.
  const themeChoice = useSyncExternalStore(watchThemeChoice, storedThemeChoice, storedThemeChoice);
  const systemDark = useMediaQuery("(prefers-color-scheme: dark)");
  const theme: Theme = themeChoice === "system" ? (systemDark ? "dark" : "light") : resolveTheme(themeChoice);
  const profile = useStoredProfile();
  const { density, reducedMotion, toastDuration, effectIntensity, displayFace } = presentationOf(profile);
  const presentationPreferences = useMemo<PresentationPreferences>(() => ({ density, reducedMotion, toastDuration, effectIntensity, displayFace }), [density, reducedMotion, toastDuration, effectIntensity, displayFace]);
  const accent: AccentKey = profile.accent;
  const { displayName, nameSource, agentSeed } = profile;
  const agent = useMemo<AgentIdentity>(() => ({ displayName, nameSource, agentSeed }), [displayName, nameSource, agentSeed]);
  const avatar: AvatarKey = profile.avatar;
  // The player's own picture over the avatar (app/platform/picture-store.ts, a record of its own that never leaves in a file).
  const picture = usePicture();
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const careerSummary = useCareerSummary();
  // Worn cosmetics (card back, mat frame) follow the Clearance Level as it changes, and the account's entitlements
  // (the Founder's frame) as the sign-in session arrives or leaves.
  const held = useEntitlements();
  const equippedNow = useEquipped();
  useEffect(() => { applyCosmetics(equipped(), careerSummary?.position ?? 1); }, [careerSummary?.position, held, equippedNow]);
  const wornNow = worn(equippedNow, careerSummary?.position ?? 1);
  const wornTitle = wornNow.title === "title:none" ? null : COSMETICS.title.find((entry) => entry.id === wornNow.title)?.name ?? null;
  const userMenuButtonRef = useRef<HTMLButtonElement>(null);
  const view = route.page;
  useShellHold("desk", deskOpen);
  useShellHold("agent-card", userMenuOpen);
  const shellMatch = useShellMatch();

  const { toasts, pushToast, dismissToast } = useToasts(presentationPreferences.toastDuration);
  // Booster Tickets waiting are lasting state, not an event (docs/design/pages/design.md, B10): no toast over the first
  // screen. The CARDS tab counts them, the ID card says how many, and Home shows the note.
  const ticketsWaiting = careerSummary?.tickets ?? 0;
  useShellStartup(pushToast, prefetchShellMenus);
  useToastEvents(pushToast);
  const { cardFace, setCardFace, officeAction, setOfficeAction, officeStep, setOfficeStep, cardFromReminder, cardHoldsBack, closeUserMenu, openCard } = useIdCardState(setUserMenuOpen);
  const { closeDesk, openDesk } = useDeskControl(desk, setDesk, closeUserMenu);
  useBackCloses("desk", deskOpen, closeDesk);
  useEffect(() => skipStaleOverlayEntries(), []);
  const toggleDesk = (event: ReactMouseEvent<HTMLButtonElement>) => { if (deskOpen) closeDesk(); else openDesk(event.currentTarget, false); };
  const openDeskSearch = (event: ReactMouseEvent<HTMLElement>) => openDesk(event.currentTarget, true);

  useRouteMoves(setRoute, (next) => { const shown = publicRoute(next); if (shown !== next) replaceRoute(shown); return shown; });
  const { stageRef, movedByPage } = usePageArrival(route);

  useDocumentPaint(theme, accent, view, presentationPreferences);

  const changePresentationPreferences = useCallback((update: Partial<PresentationPreferences>) => { updateUserPreferences(update); }, []);
  const { renameAgent, rollAgentName } = useAgentNaming(agent, pushToast);

  usePressHaptic();

  const scrollProgress = useScrollProgress(view);

  useDeskSearchShortcut(openDesk);

  const goRoute = (next: SiteRoute) => {
    movedByPage.current = true;
    closeDesk(false);
    closeUserMenu();
    navigate(next);
    scrollPageTo(0, paperScrollBehavior());
  };
  const goTo = (next: ViewId) => goRoute(topLevelRoute(next));
  useEdgeSwipeBack(isTabRoot(route) ? null : () => goRoute(backRoute(route)));

  /** Only a choice the player makes is written down; until then the device decides. */
  const chooseTheme = (choice: ThemeChoice) => {
    saveThemeChoice(choice);
    const shown = choice === "system" ? (systemDark ? "dark" : "light") : choice;
    pushToast({ kind: "stamp", eyebrow: "Lighting cue", title: choice === "system" ? "Matching this device" : shown === "dark" ? "After-hours dojo" : "Daylight dojo", message: choice === "system" ? `The dojo follows your device's lighting: ${shown} for now.` : shown === "dark" ? "Ink, brass, and quiet focus." : "Paper, pigment, and open play." });
  };
  const toggleTheme = () => chooseTheme(theme === "light" ? "dark" : "light");
  // Rules and Glossary keep their own state (search, hovercards, open term) across in-page routes.
  // #save is Settings' "Your saves" tab: turning between it and the other tabs keeps the one Settings page mounted.
  const routeKey = samePage(view);
  // A page listed on two floors (Story Mode is in Play and Story) is "here" only on the first, so the Index has one
  // aria-current="page" and one "You are here".
  const modeAccessNow = useModeAccess();
  // Sign-in opens in one place: the back of the ID card. From the reminder, closing the card unfinished counts as Not now.
  const openSignIn = () => { cardFromReminder.current = true; openCard("back"); };
  const cloud = useCloudStatus();
  const pictureSrc = pictureUrl(picture, cloud.photo);
  const cloudSignedIn = cloud.state !== "off" && cloud.state !== "signed-out";
  const cardAccount = badgeAccount({ configured: cloudEnabled, framed: cloudEnabled && framedPage(), state: cloud.state });
  const closeCard = () => {
    setUserMenuOpen(false);
    if (cardFromReminder.current && !cloudSignedIn) snoozeAfterSignInClosed();
    cardFromReminder.current = false;
    window.requestAnimationFrame(() => userMenuButtonRef.current?.focus({ preventScroll: true }));
  };
  useBackCloses("agent-card", userMenuOpen && cardHoldsBack, closeCard);
  useIdCardEvents(openCard);
  const careerNow = useCareer();
  const reminderProgress = careerSummary && careerNow.state ? { level: careerSummary.level, cards: careerSummary.owned, finishedMatches: careerNow.state.stats.wins + careerNow.state.stats.losses } : null;
  const { hidden, sealOf } = useModeSeals(modeAccessNow);
  const deskLive = desk ? deskLiveStrip() : null, openWork = useShellOpenTasks(sealOf); // openWork: the notification dots
  // The footer is drawn only at desktop width. On phones and tablets the Thumb Tabs bar is the page's foot, and the Desk
  // closes with the footer's lines (decision 271).
  const footer = useMediaQuery(SHELL_DESKTOP_QUERY);
  // The page the route table draws for this route, and what the shell hands it (app/shell/routes.ts).
  const routed = routeOf(route.page);
  const settings: RouteShell["settings"] = { theme, themeChoice, onThemeChoice: chooseTheme, accent, agent, onRename: renameAgent, onRollName: rollAgentName, avatar, picture, pictureSrc, signInPhoto: cloud.photo, presentationPreferences, onPresentationPreferencesChange: changePresentationPreferences, onToast: pushToast, ...settingsFiling(pushToast) };
  const pageShell: RouteShell = { goTo, theme, toggleTheme, onToast: pushToast, settings };

  return <ToastContext.Provider value={pushToast}><div className={`site-frame${shellMatch ? " site-frame--match" : ""}`}><StillBehindOverlay /><PageFlags />
    <ShellTop route={route} match={shellMatch} deskOpen={deskOpen} brand={<BrandMark />} onNavigate={goRoute} onDesk={toggleDesk} onSearch={openDeskSearch} sealed={(page) => hidden(modeAccessNow.forPage(page))}
      badge={<div className="agent-badge-wrap"><AgentBadge ref={userMenuButtonRef} name={agent.displayName} avatarSrc={AVATAR_IMAGES[avatar]} pictureSrc={pictureSrc} level={careerSummary?.level ?? null} ticketsWaiting={ticketsWaiting} open={userMenuOpen} controls="agent-card" onToggle={() => (userMenuOpen ? closeCard() : openCard("front"))} />
        <AgentCard open={userMenuOpen} variant={CARD_VARIANT} title={wornTitle} founderTitle={wornNow.title === "title:founder"} founderFrame={wornNow.matFrame === "mat-frame:founder"} onWardrobe={hidden(modeAccessNow.forMode("collection")) ? undefined : () => goRoute({ page: "collection", tab: "wardrobe" })} agent={agent} avatarSrc={AVATAR_IMAGES[avatar]} pictureSrc={pictureSrc} summary={careerSummary} career={careerNow.state ?? null} packsOpen={packsLockedAt() === null}
          account={cardAccount} cloudState={cloud.state} lastSynced={cloud.lastSynced ? new Date(cloud.lastSynced).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : null}
          themeChoice={themeChoice} onThemeChoice={chooseTheme} onClose={closeCard}
          onSettings={() => goTo("settings")} onPacks={() => goTo("collection")} onSaves={() => goTo("save")}
          onAccount={() => setCardFace("back")}
          nameForm={<AgentNameForm agent={agent} onRename={renameAgent} onRoll={rollAgentName} compact />}
          extras={<AgentCardExtras onClose={closeCard} />}
          face={cardFace} onFront={() => setCardFace("front")} backStamp={OFFICE_STAMP[officeStep]}
          back={<BadgeOffice configured={cloudEnabled} framed={cloudEnabled && framedPage()} status={cloud} signedIn={cloudSignedIn} action={officeAction} onAction={setOfficeAction} onStep={setOfficeStep}
            progress={reminderProgress && reminderProgress.finishedMatches > 0 ? { level: reminderProgress.level, cards: reminderProgress.cards } : null} onSaves={() => goTo("save")} onDone={closeCard} />} />
      </div>} />
    {/* A level-up a match result owed plays here once the player has left the result (app/collection/deferred-ceremony.ts). */}
    <DeferredCeremonyMount />
    <ModeRevealMount route={route} onNavigate={goRoute} onToast={pushToast} />
    {/* "Your cards were reprinted", once, on a quiet Home after the unlock reveal has nothing left to show. */}
    {reprintNoteMayBeOwed() && <ReprintedCardsMount route={route} />}
    <SignInReminder progress={reminderProgress} badgeRef={userMenuButtonRef} onSignIn={openSignIn} onToast={pushToast} />
    {/* A bout handed to Auto plays on here, above whatever page you are on, and its result waits here
        (docs/auto-battle-reel-plan.md §3.1). Right after the top bar, so it comes early in the tab order. */}
    <LiveBoutMount onPlay={route.page === "playtest"} />
    {/* Sparring reports played while you were out, and the sheet that picks who trains (docs/offline-play.md). */}
    <Suspense fallback={null}><AwayLane quiet={route.page === "playtest"} docked={route.page === "campaigns"} /></Suspense>
    {desk && <Suspense fallback={null}><Desk route={route} focusSearch={desk.search} live={deskLive} summary={careerSummary} sealOf={sealOf} dots={openWork.at} onNavigate={goRoute} onClose={closeDesk} onSignIn={cloudEnabled && !framedPage() && !cloudSignedIn ? () => openCard("back") : undefined} /></Suspense>}
    <TaskDotsContext.Provider value={openWork.at}><div key={routeKey} ref={stageRef} className="view-stage"><PageGuard onFault={route.page === "playtest" ? clearLaunch : undefined}><ModeGate route={route}>{routed?.page === "shell" ? <HomeView goTo={goTo} displayName={agent.displayName} avatar={avatar} pictureSrc={pictureSrc} /> : routed && <RoutedPage entry={routed} route={route} shell={pageShell} />}</ModeGate></PageGuard></div></TaskDotsContext.Provider>
    {!shellMatch && <ShellBar route={route} deskOpen={deskOpen} dots={openWork.at} packs={{ tab: placeById("collection")?.owner ?? "", count: ticketsWaiting }} onNavigate={goRoute} onDesk={toggleDesk} sealed={(page) => hidden(modeAccessNow.forPage(page))} />}
    {footer && <SiteFooter />}
    {scrollProgress > .2 && route.page !== "campaigns" && <BackToTop />}
    <PaperToastStack toasts={toasts} home={view === "home"} onDismiss={dismissToast} />
    <SeriesCelebrationHost />
  </div></ToastContext.Provider>;
}
