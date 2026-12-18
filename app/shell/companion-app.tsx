"use client";

import { haptic } from "../ui/haptics.ts";
import { CoffeeLink, CoffeeSlip } from "../platform/support-links";
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentProps, type ComponentType, type CSSProperties, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";
import { lazyWithRetry } from "./lazy-with-retry";
import { mayPrefetch } from "./prefetch-network";
import { PageGuard } from "./page-guard";
import { clearLaunch } from "../play/launch-queue";
import { AgentAvatar } from "../platform/agent-avatar";
import { pictureUrl, type AvatarPicture } from "../platform/avatar-picture";
import { pictureStore, usePicture } from "../platform/picture-store";
import { AVATAR_IMAGES } from "../platform/avatar-catalog";
import { FIGHTER_CARDS, SECOND_PRINTING_RUNTIME_CARDS, type IndexedFighter } from "../cards/card-index.ts";
import { PAPER_FU_TOAST_EVENT, type PaperFuToastDetail } from "../platform/paper-fu-events";
import { paperScrollBehavior, ToastContext, usePaperToast, type ToastInput, type ToastKind } from "../ui/paper-toast-context";
import { MobileDojoHome } from "../home/mobile-dojo-home";
import { ModeGate, packsLockedAt, useModeAccess } from "../play/mode-gate";
import { awaitingReveal } from "../play/mode-reveal";
import { ModeRevealMount, useRevealRecord } from "../play/mode-reveal-stage";
import { reprintNoteMayBeOwed } from "../cards/reprinted-cards-gate";
import { DeferredCeremonyMount } from "../collection/deferred-ceremony-mount";
import type { ModeAccess } from "../play/mode-unlocks";
import { facingProps } from "../mat/fighter-art";
import { TodayChecklist } from "../today/today-checklist";
import "./shell.css";
import { AgentNameForm } from "../platform/agent-name-form";
import { generatedIdentity, renamedIdentity, type AgentIdentity } from "../platform/agent-identity.ts";
import { newAgentSeed } from "../platform/agent-name.ts";
import { homeHero, type HomeHero } from "../home/home-hero";
import { usePersonnel } from "../career/personnel";
import { sagaRunLine, sagaStatus } from "../story/story-status";
import { fieldTestStatus } from "../ladder/ladder-status";
import { applyCosmetics, COSMETICS, equipped, useEquipped, worn } from "../collection/cosmetics";
import { useEntitlements } from "../career/use-entitlements";
import "../collection/cosmetics.css";
import { launchOrientation, orientationStatus, skipOrientation, undoOrientationSkip } from "../learn/orientation-launch";
import { CareerBand, useCareerSummary } from "../career/career-ui";
import { navigate, readRoute, replaceRoute, subscribeToRoute, topLevelRoute, type SitePage, type SiteRoute } from "./routing";
import { COLOPHON, SHELL_RAIL_QUERY, type Place } from "./site-navigation";
import { useShellOpenTasks } from "../today/use-open-tasks";
import { documentTitle, routeOf, samePage, type RouteLoading, type RouteRow, type RouteShell } from "./routes";
import type { DeskLive } from "./desk";
import { applyThemeToDocument, presentationOf, readUserPreferences, readUserProfileText, resolveTheme, saveThemeChoice, storedThemeChoice, updateUserPreferences, watchThemeChoice, watchUserProfile, type AccentKey, type AvatarKey, type PresentationPreferences, type ThemeChoice } from "../platform/user-preferences";
import { useMediaQuery } from "../ui/use-media-query";
import { useNearViewport } from "../ui/use-near-viewport";
import { skipStaleOverlayEntries, useBackCloses } from "./use-back-closes";
import { saveStorage } from "../platform/save-store.ts";
import { SaveTroubleNotices } from "../platform/save-trouble";
import { readSavedMatch } from "../mat/saved-match.ts";
import { AUTO_FINISHED_EVENT, LIVE_BOUT_EVENT } from "../mat/auto-finished.ts";
import { startCloud } from "../platform/cloud-runtime.ts";
import { promptInstall, useInstallOffer } from "./install-app.ts";
import { keepNewestToasts, ShellHold, toastWaits, useShellCosmeticHeld, useShellHold, useShellMatch, useShellOverlay } from "./shell-busy-hooks";
import { focusNewPage } from "./route-focus";
import { ShellBar } from "./shell-bar";
import { ShellTop } from "./shell-top";
import { CARD_VARIANT } from "../platform/agent-card-model";
import { badgeAccount } from "../platform/agent-badge";
import { OFFICE_STAMP, reopenedAction, type OfficeAction, type OfficeStep } from "../career/badge-office";
import { OPEN_ID_CARD_EVENT, type OpenIdCardDetail } from "../career/id-card-events";
import { TimesheetMeter } from "../career/timesheet-meter";
import { cloudEnabled, framedPage } from "../platform/cloud-config";
import { onCloudArrival, useCloudStatus } from "../platform/cloud-runtime";
import { snoozeAfterSignInClosed } from "../platform/signin-reminder.tsx";
import { SignInReminder } from "../platform/signin-reminder.tsx";
import { useCareer } from "../career/use-career";
import { AgentBadge } from "../platform/agent-badge-button";
import { LiveBoutMount } from "../mat/live-bout-mount";
import { openBeforeYouGo } from "../career/away-events";
import { prefetchMatchTables } from "../result/match-tables";
import { softFailure } from "../platform/soft-failure.ts";

import { saveKey } from "../platform/save-manifest.ts";
import { onAudit } from "../platform/internal-audit.ts";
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
const SAGA_SAVE_KEY = saveKey("paper-fu-story-saga-v1");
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
// Home's lower half on a phone (the Dojo Record line and the Bulletin · Card of the day · Forge Five folder) draws card
// faces and reads the Forge: one chunk of its own, like the stacked Home's card panels (docs/performance-audit.md).
const loadHomeFolder = () => import("../home/home-folder");
const LazyHomeRecord = lazyWithRetry(() => import("../home/home-record").then((module) => ({ default: module.HomeRecord })));
const LazyHomeLowerFolder = lazyWithRetry(() => loadHomeFolder().then((module) => ({ default: module.HomeLowerFolder })));
const HomeRecord = () => <Suspense fallback={null}><LazyHomeRecord /></Suspense>;
function HomeLowerFolder(props: { oriented: boolean; onBrowse: () => void; focusIncident?: boolean }) {
  const [focused, setFocused] = useState(false);
  const [ref, near] = useNearViewport<HTMLDivElement>("240px 0px", focused || props.focusIncident);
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
// The stacked Home's Department Bulletin (wide screens) carries the Kata Problem sets and the fighters' rivalries for its
// notices: its own chunk, below the fold, like the card panels beside it.
const LazyBulletinBoard = lazyWithRetry(() => import("../home/bulletin-board").then((module) => ({ default: module.BulletinBoard })));
const BulletinBoard = (props: { focusIncident?: boolean }) => <Suspense fallback={null}><LazyBulletinBoard {...props} /></Suspense>;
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
type PaperToast = ToastInput & { id: number };

let toastSequence = 0;
const paperHaptic = (pattern: number | number[] = 8) => { haptic(pattern); };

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

function BrandMark() {
  // Origami shuriken: the same mark as public/favicon.svg.
  return <span className="brand-mark" aria-hidden="true"><svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg"><rect width="64" height="64" rx="14" fill="#0e2943"/><path transform="translate(3 4)" fill="#050d17" opacity=".65" d="M21 21h22V3Zm22 0v22h18ZM43 43H21v18ZM21 43V21H3Z"/><g stroke="#17263a" strokeWidth="2.4" strokeLinejoin="round"><path d="M21 21h22L43 3Z" fill="#c84c35"/><path d="M43 21v22h18Z" fill="#fffaf0"/><path d="M43 43H21v18Z" fill="#c84c35"/><path d="M21 43V21H3Z" fill="#fffaf0"/><path d="M21 21h22v22H21Z" fill="#f0dca9"/><path d="M21 21 43 43M43 21 21 43" strokeWidth="1.6" opacity=".55"/></g></svg></span>;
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
  const shown = toasts.filter((toast) => !toastWaits(toast, { overlay, match, cosmeticHeld, home }));
  return <aside className="paper-toast-stack" aria-label="Dojo notifications" aria-live="polite" data-held={shown.length < toasts.length ? "true" : undefined}><SaveTroubleNotices />{shown.map((toast) => <PaperToastItem key={toast.id} toast={toast} onDismiss={onDismiss} />)}</aside>;
}

const fighterCutoutModules = import.meta.glob<string>(["../assets/fighters/*/portrait.webp", "../../content/additions/fighters/*/portrait.webp"], { eager: true, query: "?url", import: "default" });
const FIGHTER_CUTOUTS: Record<string, string> = Object.fromEntries(Object.entries(fighterCutoutModules).map(([path, url]) => [path.split("/").at(-2) ?? path, url]));
const fighterSlug = (name: string) => name.toLocaleLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
type HomeFighter = { card: IndexedFighter; art: string };
const HOME_FIGHTERS: HomeFighter[] = FIGHTER_CARDS
  .flatMap((card) => { const art = FIGHTER_CUTOUTS[fighterSlug(card.name)]; return art ? [{ card, art }] : []; });
const HOME_ROSTER = HOME_FIGHTERS.map((fighter) => fighter.card.catalogId);
const HOME_FIGHTER_BY_ID = new Map(HOME_FIGHTERS.map((fighter) => [fighter.card.catalogId, fighter]));
// A fighter's name, or a Boss Profile's (the Second Printing's, a Boss Mode match's opponent).
const homeFighterName = (id: string) => HOME_FIGHTER_BY_ID.get(id)?.card.name ?? [...FIGHTER_CARDS, ...SECOND_PRINTING_RUNTIME_CARDS].find((card) => card.catalogId === id)?.name ?? "a fighter";
const fighterStat = (card: IndexedFighter, key: string) => card.stats?.[key] ?? "—";

function FighterStandee({ fighter, side }: { fighter: HomeFighter; side: "left" | "right" }) {
  return <figure className={`standee standee--${side}`}>
    <div className="standee-art"><img {...facingProps(fighter.art)} src={fighter.art} alt={`${fighter.card.name}, Paper-Fu fighter`} decoding="async" /></div>
    <span className="standee-base" aria-hidden="true" />
    <figcaption className="standee-plate">
      <b>{fighter.card.name}</b>
      <span className="standee-stats"><i>ATK <strong>{fighterStat(fighter.card, "ATK")}</strong></i><i>DEF <strong>{fighterStat(fighter.card, "DEF")}</strong></i><i>SPD <strong>{fighterStat(fighter.card, "Speed")}</strong></i></span>
    </figcaption>
  </figure>;
}

/** The hero's words and its one action, for what it leads with (app/home/home-hero.ts). */
type HeroCopy = { status: string; title: string; subtitle: string; action: string; note: string; go: () => void };

/** How far a kept match got, for Home's note under Resume. */
const movesFiled = (moves: number) => moves === 0 ? "not started yet" : `${moves} ${moves === 1 ? "move" : "moves"} filed`;

/**
 * The Desk's "pick up where you left off" strip: a match kept on the mat, else a Story Mode run, else (before the first
 * match) the way in. Nothing otherwise: the drawers start with Quick Duel anyway.
 */
function deskLiveStrip(): DeskLive {
  const match = readSavedMatch();
  if (match) return { eyebrow: "Pick up where you left off", title: `${match.label} · your match is waiting`, artUrl: HOME_FIGHTER_BY_ID.get(match.fighterId)?.art, route: { page: "playtest" } };
  const story = sagaStatus().active;
  if (story) return { eyebrow: "Pick up where you left off", title: `Story Mode · ${sagaRunLine(story)}`, artUrl: story.fighterId ? HOME_FIGHTER_BY_ID.get(story.fighterId)?.art : undefined, route: { page: "campaigns", story: { view: "board" } } };
  if (!orientationStatus().completed) return { eyebrow: "Start here", title: "Your first match", introductory: true, route: { page: "playtest" } };
  return null;
}

function heroCopy(hero: HomeHero, goTo: (view: ViewId) => void): HeroCopy {
  const onFile = `${HOME_FIGHTERS.length} fighters on file · 4 formats · one very tired clipboard`;
  if (hero.kind === "match") return {
    status: "Match on hold", title: "Your match is waiting.", subtitle: `${hero.match.label} · ${hero.match.fighterName ?? homeFighterName(hero.match.fighterId)}${hero.match.opponentId ? ` vs ${hero.match.opponentName ?? homeFighterName(hero.match.opponentId)}` : ""}`,
    action: "Resume the match", note: `Kept on this device · ${movesFiled(hero.match.moves)}`,
    go: () => goTo("playtest"),
  };
  if (hero.kind === "story") return {
    status: "Story Mode in progress", title: "Back to the board.", subtitle: `${homeFighterName(hero.faceOff.fighterId)} · ${sagaRunLine(hero.run)}`,
    action: "Continue Story Mode", note: `Level ${hero.run.level} · saved after every move`,
    go: () => navigate({ page: "campaigns", story: { view: "board" } }),
  };
  return {
    status: hero.lastPlayed ? "Your last fighter" : "Ready when you are", title: "Pick your fight.", subtitle: "File the paperwork later.",
    action: "Play", note: hero.lastPlayed ? `Last on the mat: ${homeFighterName(hero.faceOff.fighterId)} · ${HOME_FIGHTERS.length} fighters on file` : onFile,
    go: () => goTo("playtest"),
  };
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

function HomeView({ goTo, displayName, avatar, pictureSrc, focusIncident }: { goTo: (view: ViewId) => void; displayName: string; avatar: AvatarKey; pictureSrc: string | null; focusIncident: boolean }) {
  const notify = usePaperToast();
  const careerSummary = useCareerSummary();
  const access = useModeAccess();
  const personnel = usePersonnel();
  const compact = useMediaQuery("(max-width: 860px), (max-width: 1099px) and (max-height: 500px) and (orientation: landscape)");
  const [oriented, setOriented] = useState(() => orientationStatus().completed);
  const liveBoutChanges = useLiveBoutChanges();
  const hero = useMemo(() => HOME_ROSTER.length ? homeHero(sagaStatus(), personnel.fighters, HOME_ROSTER, readSavedMatch()) : null, [personnel, liveBoutChanges]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!hero) return null;
  const copy = heroCopy(hero, goTo);
  const fighter = HOME_FIGHTER_BY_ID.get(hero.faceOff.fighterId)!;
  const opponent = hero.faceOff.opponentId ? HOME_FIGHTER_BY_ID.get(hero.faceOff.opponentId) : undefined;
  const resumeFirst = compact && (hero.kind !== "play" || Boolean(fieldTestStatus().active));
  const dismissOrientation = () => {
    setOriented(true);
    skipOrientation();
    notify({ group: "orientation", title: "Orientation skipped", message: "You can start Orientation again from Quick Start.", duration: 7000,
      action: { label: "Undo", onAct: () => { undoOrientationSkip(); setOriented(orientationStatus().completed); } } });
  };
  // A first visit leads with Orientation (Home's introduction: it holds cosmetic news), unless a match waits: then Resume is the one next action. On a phone with saved play, the active game gets the first screen.
  const orientationBand = !oriented && hero.kind !== "match" && <section className="shell orientation-band" aria-labelledby="orientation-band-title">
      <ShellHold reason="intro" /><span className="orientation-band-stamp" aria-hidden="true">NEW<br />AGENT</span>
      <div><span className="eyebrow">First day at the Department?</span><h2 id="orientation-band-title">Orientation Day</h2><p>Learn the turn in one guided fight with the Crash Test Dummy. About two minutes.</p></div>
      <div className="orientation-band-actions action-pair"><button type="button" className="button primary" onClick={launchOrientation}>Start Orientation Day</button><button type="button" className="button ghost" onClick={dismissOrientation}>I know the drill</button></div>
    </section>;
  return <main className="home-v3">
    {!resumeFirst && orientationBand}
    {/* 1. The player's own game: two paper standees (or one) on a cut-paper stage, and one action. */}
    {compact ? <MobileDojoHome hero={hero} /> : <section className="bout" aria-labelledby="bout-title">
      <div className="bout-stage" aria-hidden="true"><span className="bout-burst" /><span className="bout-curtain bout-curtain--left" /><span className="bout-curtain bout-curtain--right" /><span className="bout-floor" /></div>
      <div className="bout-copy shell">
        <span className="bout-eyebrow"><AgentAvatar fallback={AVATAR_IMAGES[avatar]} picture={pictureSrc} />Welcome back, {displayName} · {copy.status}</span>
        <h1 id="bout-title">{copy.title}<em>{copy.subtitle}</em></h1>
      </div>
      <div className={`bout-ring shell${opponent ? "" : " bout-ring--solo"}`}>
        <FighterStandee fighter={fighter} side="left" />
        {opponent && <><div className="bout-vs"><b aria-hidden="true">VS</b><span className="sr-only">versus</span></div><FighterStandee fighter={opponent} side="right" /></>}
      </div>
      <div className="bout-actions shell">
        <button type="button" className="bout-fight" onClick={copy.go}>{copy.action} <span aria-hidden="true">→</span></button>
        <p className="bout-note">{copy.note}</p>
      </div>
    </section>}

    {resumeFirst && orientationBand}

    {/* Phones: the Dojo Record said once as one line, then one small folder (docs/design/pages/pages-plan.md, M9). */}
    {compact ? <>
      <HomeRecord />
      <HomeLowerFolder oriented={oriented} onBrowse={() => goTo("cards")} focusIncident={focusIncident} />
    </> : <>
      <TodayChecklist />

      <BulletinBoard focusIncident={focusIncident} />

      {careerSummary && <CareerBand summary={careerSummary} onGo={(page) => goTo(page)} />}

      {/* Card of the day, from the Second Printing (the Card Library's main catalog). */}
      <Suspense fallback={<CardOfTheDayLoading />}><HomeCardOfTheDay onBrowse={() => goTo("cards")} /></Suspense>

      {/* Your Forge Five, beside the card of the day: once you have been through Orientation Day or a match. */}
      <Suspense fallback={null}><HomeForgeFive oriented={oriented} /></Suspense>
    </>}

    {/* "Coffee break?": Home only, never the first visit, after a few matches, at most once a fortnight (app/platform/support.ts). */}
    <CoffeeSlip />

    {/* Send them to the mat (wide screens: on a phone the hero, Today and the Thumb Tabs already do). */}
    {!compact && <section className="home-final" aria-labelledby="final-title">
      <div className="shell home-final-inner"><h2 id="final-title">The mat is waiting.<em>The clipboard is not.</em></h2><div><button type="button" className="bout-fight" onClick={() => goTo("playtest")}>Play Quick Duel <span aria-hidden="true">→</span></button>{access.forPage("duel")?.open !== false && <button type="button" className="button ghost" onClick={() => navigate({ page: "duel" })}>Fight a friend</button>}<button type="button" className="button ghost" onClick={() => goTo("quickstart")}>Learn in 10 minutes</button><button type="button" className="button ghost" onClick={() => goTo("story")}>Read the backstory</button></div></div>
    </section>}
  </main>;
}

/** How Settings files the picture, accent and avatar: each handler files its own field, then says so (decision 307). */
const settingsFiling = (pushToast: (toast: ToastInput) => void): Pick<RouteShell["settings"], "onPictureChange" | "onAccentChange" | "onAvatarChange"> => ({
  onPictureChange: (next: AvatarPicture) => { pictureStore.set(next); pushToast({ kind: "stamp", eyebrow: "Personal settings", title: next.source === "built-in" ? "Avatar filed" : "Picture filed", message: next.source === "built-in" ? "Back to your Paper-Fu avatar." : "Your ID card wears it now.", duration: 2800 }); },
  onAccentChange: (next) => { updateUserPreferences({ accent: next }); pushToast({ kind: "stamp", eyebrow: "Personal settings", title: `${next.toLocaleUpperCase()} accent filed`, message: "The whole website has received the memo.", duration: 2800 }); },
  onAvatarChange: (next) => { updateUserPreferences({ avatar: next }); pushToast({ kind: "stamp", eyebrow: "Personal settings", title: "Avatar filed", message: "The new field agent has been cleared for the dojo.", duration: 2800 }); },
});

/** "Install the app" on the Field Agent ID card: the browser's prompt where there is one, the Home Screen steps on iOS. */
function InstallAppRow() {
  const offer = useInstallOffer();
  if (offer === "prompt") return <button type="button" className="agent-card-link" onClick={() => { void promptInstall(); }}>Install the app <small>Its own icon and window</small> <span aria-hidden="true">↓</span></button>;
  if (offer === "ios") return <p className="agent-card-note">Install the app: tap Share, then <b>Add to Home Screen</b>.</p>;
  return null;
}

/**
 * The control focus returns to when the Desk closes: the one that opened it, when that can hold focus (not the page body,
 * as after "/" with nothing focused, and not something hidden); else the Desk tab that is on screen (the bar's or the
 * rail's, or the pull tab in a match).
 */
function deskReturnTarget(opener: HTMLElement | null): HTMLElement | null {
  const shown = (element: HTMLElement | null) => Boolean(element && element.isConnected && element !== document.body && element.getClientRects().length > 0);
  if (shown(opener)) return opener;
  return [...document.querySelectorAll<HTMLElement>(".shell-tab--desk, .shell-match-tab")].find(shown) ?? null;
}

export default function CompanionApp() {
  const [route, setRoute] = useState<SiteRoute>(() => publicRoute(readRoute()));
  // A Story Mode run is waiting (Home's Continue): once the site is idle, fetch its screens, so the board opens at
  // once (SM2-009).
  useEffect(() => {
    const run = () => {
      if (/"run":\{/.test(saveStorage.getItem(SAGA_SAVE_KEY) ?? "")) import("../story/story-home").catch((error) => softFailure("story-home-prefetch", error));
    };
    const idle = (window as Window & { requestIdleCallback?: (callback: () => void) => number }).requestIdleCallback;
    const handle = idle ? idle(run) : window.setTimeout(run, 3000);
    return () => { if (!idle) window.clearTimeout(handle); };
  }, []);
  // The Desk (app/shell/desk.tsx): closed, or open with the drawers or with the search focused.
  const [desk, setDesk] = useState<{ search: boolean } | null>(null);
  const deskOpen = desk !== null;
  const deskOpenerRef = useRef<HTMLElement | null>(null);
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
  const [scrollProgress, setScrollProgress] = useState(0);
  const [toasts, setToasts] = useState<PaperToast[]>([]);
  const userMenuButtonRef = useRef<HTMLButtonElement>(null);
  const view = route.page;
  useShellHold("desk", deskOpen);
  useShellHold("agent-card", userMenuOpen);
  const shellMatch = useShellMatch();

  const pushToast = useCallback((input: ToastInput) => {
    toastSequence += 1;
    const toast = { ...input, duration: input.duration ?? Number(presentationPreferences.toastDuration), id: toastSequence };
    const replaces = (entry: PaperToast) => entry.title === toast.title || (toast.group !== undefined && entry.group === toast.group);
    setToasts((current) => keepNewestToasts([...current.filter((entry) => !replaces(entry)), toast]));
  }, [presentationPreferences.toastDuration]);
  const dismissToast = useCallback((id: number) => setToasts((current) => current.filter((toast) => toast.id !== id)), []);
  // Booster Tickets waiting are lasting state, not an event (docs/design/pages/design.md, B10): no toast over the first
  // screen. The Field Agent badge carries a dot, the ID card says how many, and Home shows the note.
  const ticketsWaiting = careerSummary?.tickets ?? 0;
  // Start cloud sync (inert unless this build has sign-in settings) and say once that the card faces changed.
  useEffect(() => {
    startCloud(pushToast);
    // Home's launch buttons build their match table at the tap; fetch the builder once the page is idle.
    prefetchMatchTables();
    prefetchShellMenus();
    // The shape-language card face became standard (docs/card-faces-plan.md, 4.3): once, point players who had the
    // old face to it. Settings keeps the way back; the toast is never the only route.
    // card-style.ts carries the face rules and the stamp ladder: read the one-time notice once the page is up.
    void import("../cards/card-style").then(({ takeCaseFileNotice }) => { if (takeCaseFileNotice()) pushToast({ kind: "note", cosmetic: true, eyebrow: "Card faces", title: "New card faces", message: "Prefer the old look? Settings → Card style → Case File.", action: { label: "Settings", onAct: () => navigate({ page: "settings" }) }, duration: 9000 }); }).catch((error) => softFailure("card-style-notice-load", error));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Internal Audit (app/platform/internal-audit.ts): a guard's report becomes its notice; the copy loads only then.
  useEffect(() => onAudit((rule) => {
    void import("../platform/audit-notice.ts").then(({ auditToast }) => { const toast = auditToast(rule); if (toast) pushToast(toast); }).catch((error) => softFailure("audit-notice-load", error));
  }), [pushToast]);
  useEffect(() => {
    const handlePaperFuToast = (event: Event) => {
      const detail = (event as CustomEvent<PaperFuToastDetail>).detail;
      if (!detail || typeof detail.title !== "string") return;
      pushToast(detail);
    };
    window.addEventListener(PAPER_FU_TOAST_EVENT, handlePaperFuToast);
    return () => window.removeEventListener(PAPER_FU_TOAST_EVENT, handlePaperFuToast);
  }, [pushToast]);
  // The Field Agent ID card (variant C, the owner's pick): its face, and on the back what the player last did there.
  const [cardFace, setCardFace] = useState<"front" | "back">("front");
  const [officeAction, setOfficeAction] = useState<OfficeAction>(null);
  const [officeStep, setOfficeStep] = useState<OfficeStep>("pitch");
  const cardFromReminder = useRef(false);
  const closeUserMenu = useCallback(() => setUserMenuOpen(false), []);
  const openCard = useCallback((face: "front" | "back", action?: OfficeAction) => {
    setCardFace(face);
    setOfficeAction((last) => reopenedAction(last, action));
    setUserMenuOpen(true);
  }, []);
  // Where focus goes when the Desk closes: set by closeDesk, taken by the effect below once the Desk has left the page
  // (the same commit, never a later frame, so no check or slow phone sees focus stranded on the page body).
  const deskFocusReturn = useRef<HTMLElement | null>(null);
  const closeDesk = useCallback((restoreFocus = true) => {
    setDesk(null);
    const opener = deskOpenerRef.current;
    deskOpenerRef.current = null;
    deskFocusReturn.current = restoreFocus ? deskReturnTarget(opener) : null;
  }, []);
  useLayoutEffect(() => {
    if (desk || !deskFocusReturn.current) return;
    const target = deskFocusReturn.current.isConnected ? deskFocusReturn.current : deskReturnTarget(null);
    deskFocusReturn.current = null;
    target?.focus({ preventScroll: true });
  }, [desk]);
  const openDesk = useCallback((opener: HTMLElement | null, search: boolean) => {
    if (!deskOpenerRef.current) deskOpenerRef.current = opener;
    setUserMenuOpen(false);
    setDesk({ search });
  }, []);
  useBackCloses("desk", deskOpen, closeDesk);
  useEffect(() => skipStaleOverlayEntries(), []);
  const toggleDesk = (event: ReactMouseEvent<HTMLButtonElement>) => { if (deskOpen) closeDesk(); else openDesk(event.currentTarget, false); };
  const openDeskSearch = (event: ReactMouseEvent<HTMLElement>) => openDesk(event.currentTarget, true);

  useEffect(() => {
    const show = (next: SiteRoute) => {
      const shown = publicRoute(next);
      if (shown !== next) replaceRoute(shown);
      setRoute(shown);
    };
    show(readRoute());
    return subscribeToRoute(show);
  }, []);
  // A new page starts at its top, whichever way it was reached (menu, a button on another page, a link, Back).
  // Changes within a page (a card, a rules section, a search term) keep their place; those pages scroll themselves.
  const shownPage = useRef(samePage(route.page));
  useEffect(() => {
    if (shownPage.current === samePage(route.page)) return;
    shownPage.current = samePage(route.page);
    if (route.page === "rules" && route.sectionId) return;
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [route]);
  // A move made from the page (not Back or a typed address) hands focus to the new page if it went with the old one.
  const movedByPage = useRef(false);
  const stageRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!movedByPage.current) return;
    movedByPage.current = false;
    return focusNewPage(stageRef.current);
  }, [route]);

  useEffect(() => { applyThemeToDocument(theme); }, [theme]);

  // Effects only paint the stored choices; a choice is filed by its handler, never from an effect (decision 307).
  useEffect(() => { document.documentElement.dataset.accent = accent; }, [accent]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.appRoute = view;
    root.dataset.density = presentationPreferences.density;
    root.dataset.motion = presentationPreferences.reducedMotion ? "reduced" : "full";
    root.dataset.effectIntensity = presentationPreferences.effectIntensity;
    root.dataset.displayFace = presentationPreferences.displayFace;
  }, [presentationPreferences, view]);

  useEffect(() => {
    document.title = documentTitle(view);
  }, [view]);

  const changePresentationPreferences = useCallback((update: Partial<PresentationPreferences>) => { updateUserPreferences(update); }, []);
  const fileAgent = useCallback(({ displayName, nameSource, agentSeed }: AgentIdentity) => { updateUserPreferences({ displayName, nameSource, agentSeed }); }, []);
  const renameAgent = useCallback((typed: string) => {
    const { identity, check } = renamedIdentity(agent, typed);
    if (check.ok) {
      fileAgent(identity);
      pushToast({ kind: "stamp", eyebrow: "Personal settings", title: "Name filed", message: `The dojo now knows you as ${identity.displayName}.`, duration: 2800 });
    }
    return check;
  }, [agent, fileAgent, pushToast]);
  const rollAgentName = useCallback(() => {
    const identity = generatedIdentity(newAgentSeed());
    fileAgent(identity);
    return identity;
  }, [fileAgent]);

  useEffect(() => {
    const press = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("button, [role='button'], select")) paperHaptic(7);
    };
    document.addEventListener("pointerdown", press, { passive: true });
    return () => document.removeEventListener("pointerdown", press);
  }, []);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const available = document.documentElement.scrollHeight - window.innerHeight;
        setScrollProgress(available > 0 ? Math.min(1, Math.max(0, window.scrollY / available)) : 0);
      });
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("scroll", update); window.removeEventListener("resize", update); };
  }, [view]);

  // "/" and Ctrl/Cmd+K open the Desk with its search focused (never while typing, and never over a dialog).
  useEffect(() => {
    const openSearch = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping = target?.tagName === "INPUT" || target?.tagName === "TEXTAREA" || target?.tagName === "SELECT" || target?.isContentEditable;
      const shortcut = ((event.ctrlKey || event.metaKey) && event.key.toLocaleLowerCase() === "k") || (!isTyping && event.key === "/");
      if (!shortcut || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      openDesk(document.activeElement instanceof HTMLElement ? document.activeElement : null, true);
    };
    window.addEventListener("keydown", openSearch);
    return () => window.removeEventListener("keydown", openSearch);
  }, [openDesk]);

  const goRoute = (next: SiteRoute) => {
    movedByPage.current = true;
    closeDesk(false);
    closeUserMenu();
    navigate(next);
    window.scrollTo({ top: 0, behavior: paperScrollBehavior() });
  };
  const goTo = (next: ViewId) => goRoute(topLevelRoute(next));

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
  // Sign-in opens in one place. Until the Field Agent ID card carries the Badge Office (M6), that is Settings › Your saves.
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
  useBackCloses("agent-card", userMenuOpen, closeCard);
  useEffect(() => {
    const open = (event: Event) => openCard((event as CustomEvent<OpenIdCardDetail>).detail?.face ?? "front");
    window.addEventListener(OPEN_ID_CARD_EVENT, open);
    const stop = onCloudArrival((arrival) => openCard("back", arrival));
    return () => { window.removeEventListener(OPEN_ID_CARD_EVENT, open); stop(); };
  }, [openCard]);
  const careerNow = useCareer();
  const reminderProgress = careerSummary && careerNow.state ? { level: careerSummary.level, cards: careerSummary.owned, finishedMatches: careerNow.state.stats.wins + careerNow.state.stats.losses } : null;
  // A mode is out of view while it is closed, and also while it is open but its unlock reveal has not played yet: it
  // appears in the bar, the Desk and search as its tile lands (app/play/mode-reveal-stage.tsx).
  const revealRecord = useRevealRecord();
  const hidden = useCallback((lock: ModeAccess | null) => Boolean(lock && (!lock.open || awaitingReveal(revealRecord, lock))), [revealRecord]);
  const sealOf = useCallback((place: Place) => { const lock = place.mode ? modeAccessNow.forMode(place.mode) : null; return lock && hidden(lock) ? { level: lock.level } : null; }, [modeAccessNow, hidden]);
  const deskLive = desk ? deskLiveStrip() : null, openWork = useShellOpenTasks(sealOf); // openWork: the notification dots
  // The footer is drawn only beside the desktop rail. On phones and portrait tablets the Thumb Tabs bar is the page's
  // foot, and the Desk closes with the footer's lines (decision 271).
  const footer = useMediaQuery(SHELL_RAIL_QUERY);
  // The page the route table draws for this route, and what the shell hands it (app/shell/routes.ts).
  const routed = routeOf(route.page);
  const settings: RouteShell["settings"] = { theme, themeChoice, onThemeChoice: chooseTheme, accent, agent, onRename: renameAgent, onRollName: rollAgentName, avatar, picture, pictureSrc, signInPhoto: cloud.photo, presentationPreferences, onPresentationPreferencesChange: changePresentationPreferences, onToast: pushToast, ...settingsFiling(pushToast) };
  const pageShell: RouteShell = { goTo, theme, toggleTheme, onToast: pushToast, settings };

  return <ToastContext.Provider value={pushToast}><div className={`site-frame${shellMatch ? " site-frame--match" : ""}`}>
    <ShellTop route={route} match={shellMatch} deskOpen={deskOpen} brand={<BrandMark />} onNavigate={goRoute} onDesk={toggleDesk} onSearch={openDeskSearch}
      badge={<div className="agent-badge-wrap"><AgentBadge ref={userMenuButtonRef} name={agent.displayName} avatarSrc={AVATAR_IMAGES[avatar]} pictureSrc={pictureSrc} level={careerSummary?.level ?? null} ticketsWaiting={ticketsWaiting} open={userMenuOpen} controls="agent-card" onToggle={() => (userMenuOpen ? closeCard() : openCard("front"))} />
        <AgentCard open={userMenuOpen} variant={CARD_VARIANT} title={wornTitle} founderTitle={wornNow.title === "title:founder"} founderFrame={wornNow.matFrame === "mat-frame:founder"} onWardrobe={hidden(modeAccessNow.forMode("collection")) ? undefined : () => goRoute({ page: "collection", tab: "wardrobe" })} agent={agent} avatarSrc={AVATAR_IMAGES[avatar]} pictureSrc={pictureSrc} summary={careerSummary} career={careerNow.state ?? null} packsOpen={packsLockedAt() === null}
          account={cardAccount} cloudState={cloud.state} lastSynced={cloud.lastSynced ? new Date(cloud.lastSynced).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : null}
          themeChoice={themeChoice} onThemeChoice={chooseTheme} onClose={closeCard}
          onSettings={() => goTo("settings")} onPacks={() => goTo("collection")} onSaves={() => goTo("save")}
          onAccount={() => setCardFace("back")}
          nameForm={<AgentNameForm agent={agent} onRename={renameAgent} onRoll={rollAgentName} compact />}
          extras={<><TimesheetMeter className="agent-card-timesheet" /><a className="agent-card-link" href="#today/schedule/rewards" onClick={closeCard}>Reward history <span aria-hidden="true">›</span></a><button type="button" className="agent-card-link" onClick={() => { closeCard(); openBeforeYouGo(); }}>Before you go <small>Set up sparring while you're away</small> <span aria-hidden="true">›</span></button><InstallAppRow /><CoffeeLink variant="card" /></>}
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
    <Suspense fallback={null}><AwayLane quiet={route.page === "playtest"} /></Suspense>
    {desk && <Suspense fallback={null}><Desk route={route} focusSearch={desk.search} live={deskLive} summary={careerSummary} sealOf={sealOf} dots={openWork.at} onNavigate={goRoute} onClose={closeDesk} onSignIn={cloudEnabled && !framedPage() && !cloudSignedIn ? () => openCard("back") : undefined} /></Suspense>}
    <div key={routeKey} ref={stageRef} className="view-stage"><PageGuard onFault={route.page === "playtest" ? clearLaunch : undefined}><ModeGate route={route}>{routed?.page === "shell" ? <HomeView goTo={goTo} displayName={agent.displayName} avatar={avatar} pictureSrc={pictureSrc} focusIncident={route.page === "home" && route.notice === "weekly-incident"} /> : routed && <RoutedPage entry={routed} route={route} shell={pageShell} />}</ModeGate></PageGuard></div>
    {!shellMatch && <ShellBar route={route} deskOpen={deskOpen} brand={<BrandMark />} summary={careerSummary} dots={openWork.at} onNavigate={goRoute} onDesk={toggleDesk} onSearch={openDeskSearch} sealed={(page) => hidden(modeAccessNow.forPage(page))} />}
    {footer && <footer className="site-footer"><div className="shell footer-inner"><div className="brand footer-brand"><BrandMark /><span><b>DOJO</b><em>PAPER-FU // DECKBUILDER</em></span></div><p>{COLOPHON.motto}</p><span>{COLOPHON.filing}</span></div></footer>}
    {scrollProgress > .2 && route.page !== "campaigns" && <button className="back-to-top" onClick={() => window.scrollTo({ top: 0, behavior: paperScrollBehavior() })} aria-label="Back to top"><span aria-hidden="true">↑</span><b>Top</b></button>}
    <PaperToastStack toasts={toasts} home={view === "home"} onDismiss={dismissToast} />
    <SeriesCelebrationHost />
  </div></ToastContext.Provider>;
}
