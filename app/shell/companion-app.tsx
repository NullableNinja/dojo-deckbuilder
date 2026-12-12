"use client";

import { CoffeeLink, CoffeeSlip } from "../platform/support-links";
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentProps, type CSSProperties, type MouseEvent as ReactMouseEvent } from "react";
import { lazyWithRetry } from "./lazy-with-retry";
import { PageGuard } from "./page-guard";
import { clearLaunch } from "../play/launch-queue";
import { AgentAvatar } from "../platform/agent-avatar";
import { pictureUrl, type AvatarPicture } from "../platform/avatar-picture";
import { pictureStore, usePicture } from "../platform/picture-store";
import { AVATAR_IMAGES } from "../platform/avatar-catalog";
import headerCardsUrl from "../assets/art/cards-archive-v3.webp";
import headerRulesUrl from "../assets/art/full-rules-field-guide-v1.webp";
import { FIGHTER_CARDS, SECOND_PRINTING_RUNTIME_CARDS, type IndexedFighter } from "../cards/card-index.ts";
import { PAPER_FU_TOAST_EVENT, type PaperFuToastDetail } from "../platform/paper-fu-events";
import { paperScrollBehavior, ToastContext, type ToastInput, type ToastKind } from "../ui/paper-toast-context";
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
import { applyCosmetics, COSMETICS, equipped, useEquipped, worn } from "../collection/cosmetics";
import { useEntitlements } from "../career/use-entitlements";
import "../collection/cosmetics.css";
import { launchOrientation, orientationStatus, skipOrientation } from "../learn/orientation-launch";
import { CareerBand, useCareerSummary } from "../career/career-ui";
import { navigate, readRoute, replaceRoute, subscribeToRoute, topLevelRoute, type SitePage, type SiteRoute } from "./routing";
import { COLOPHON, SHELL_RAIL_QUERY, pageLabel, type Place } from "./site-navigation";
import type { DeskLive } from "./desk";
import { applyThemeToDocument, presentationOf, readUserPreferences, readUserProfileText, resolveTheme, saveThemeChoice, storedThemeChoice, updateUserPreferences, watchThemeChoice, watchUserProfile, type AccentKey, type AvatarKey, type PresentationPreferences, type ThemeChoice } from "../platform/user-preferences";
import { useMediaQuery } from "../ui/use-media-query";
import { skipStaleOverlayEntries, useBackCloses } from "./use-back-closes";
import { saveStorage } from "../platform/save-store.ts";
import { readSavedMatch } from "../mat/saved-match.ts";
import { AUTO_FINISHED_EVENT, LIVE_BOUT_EVENT } from "../mat/auto-finished.ts";
import { startCloud } from "../platform/cloud-runtime.ts";
import { promptInstall, useInstallOffer } from "./install-app.ts";
import { useShellHold, useShellMatch, useShellOverlay } from "./shell-busy-hooks";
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
// The game client is the largest chunk; load it only when someone opens the mat.
const PlaytestView = lazyWithRetry(() => import("../play/play-setup"));
// "While you were out" and "Before you go" (docs/offline-play.md): a background helper, loaded after the page paints.
// A failed load shows nothing rather than the new-version notice: the reports simply wait for the next visit.
const AwayLane = lazy(() => import("../career/away-lane").catch((error) => { softFailure("away-reports-load", error); return ({ default: (_props: { quiet?: boolean }) => null }); }));
const DailyBoutPage = lazyWithRetry(() => import("../today/daily-bout-ui"));
const ReplayPage = lazyWithRetry(() => import("../replay/replay-page"));
const FriendsPage = lazyWithRetry(() => import("../play/friends-page"));
const KataPage = lazyWithRetry(() => import("../learn/kata-page"));
const FieldTestPage = lazyWithRetry(() => import("../ladder/ladder-page"));
const CardForgePage = lazyWithRetry(() => import("../forge/card-forge-page"));
const PersonnelPage = lazyWithRetry(() => import("../career/personnel-page"));
// Story Mode's home is the Saga (v2, app/story/story-home.tsx), in its own chunk so the board never loads the mat.
const SagaHome = lazyWithRetry(() => import("../story/story-home"));
/** The Saga's save record (engine/story/saga.mjs SAGA_KEY), read only to see whether a run is waiting. */
const SAGA_SAVE_KEY = saveKey("paper-fu-story-saga-v1");
const CasesPage = lazyWithRetry(() => import("../play/cases-page"));
const JobBoardPage = lazyWithRetry(() => import("../today/job-board-page"));
const FundamentalsPage = lazyWithRetry(() => import("../learn/fundamentals-page"));
const ReviewPage = lazyWithRetry(() => import("../today/quarterly-review-page"));
// Reference and card pages, each in its own chunk so Home and the shell never download the card databases or the
// rulebook (docs/performance-audit.md).
const CardsPage = lazyWithRetry(() => import("../cards/card-pages").then((module) => ({ default: module.CardsPage })));
const CollectionPage = lazyWithRetry(() => import("../cards/card-pages").then((module) => ({ default: module.CollectionRoute })));
const RulesReader = lazyWithRetry(() => import("../learn/rules-reader").then((module) => ({ default: module.RulesReader })));
const FieldManualPage = lazyWithRetry(() => import("../learn/field-manual-page"));
const QuickStartView = lazyWithRetry(() => import("../learn/reference-pages").then((module) => ({ default: module.QuickStartView })));
const BackstoryView = lazyWithRetry(() => import("../learn/reference-pages").then((module) => ({ default: module.BackstoryView })));
const SearchPage = lazyWithRetry(() => import("./search-page"));
const SettingsPage = lazyWithRetry(() => import("./settings-page"));
// Home's two card panels sit below the fold and draw card faces (the face renderer, the Forge's art): their own chunks.
const HomeCardOfTheDay = lazyWithRetry(() => import("../home/home-card-of-the-day").then((module) => ({ default: module.HomeCardOfTheDay })));
const HomeForgeFive = lazyWithRetry(() => import("../forge/forge-showcase").then((module) => ({ default: module.HomeForgeFive })));
/** The Card of the Day's own paper skeleton, while its file loads. */
const CardOfTheDayLoading = () => <section className="shell home-block cotd" aria-labelledby="cotd-title" aria-busy="true">
  <div className="cotd-card"><div className="cotd-print cotd-print--pending" aria-hidden="true"><i /><i /><i /><i /></div><span className="cotd-pin" aria-hidden="true" /></div>
  <div className="cotd-copy"><span className="home-block-tab" aria-hidden="true" /><h2 id="cotd-title">Card of the day<span className="sr-only">: loading today's card</span></h2><p className="cotd-skeleton" aria-hidden="true"><i /><i /></p></div>
</section>;
// The Desk (the one menu and its search) opens on a tap: its own chunk, fetched once the page is idle so the tap finds
// it ready, and never part of Home's first paint (docs/performance-audit.md).
const loadDesk = () => import("./desk");
const Desk = lazyWithRetry(() => loadDesk().then((module) => ({ default: module.Desk })));
const prefetchDesk = () => {
  const run = () => { loadDesk().catch((error) => softFailure("desk-prefetch", error)); };
  if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(run, { timeout: 4000 });
  else window.setTimeout(run, 2000);
};
// Home's lower half on a phone (the Dojo Record line and the Bulletin · Card of the day · Forge Five folder) draws card
// faces and reads the Forge: one chunk of its own, like the stacked Home's card panels (docs/performance-audit.md).
const loadHomeFolder = () => import("../home/home-folder");
const LazyHomeRecord = lazyWithRetry(() => loadHomeFolder().then((module) => ({ default: module.HomeRecord })));
const LazyHomeLowerFolder = lazyWithRetry(() => loadHomeFolder().then((module) => ({ default: module.HomeLowerFolder })));
const HomeRecord = () => <Suspense fallback={null}><LazyHomeRecord /></Suspense>;
const HomeLowerFolder = (props: { oriented: boolean; onBrowse: () => void }) => <Suspense fallback={null}><LazyHomeLowerFolder {...props} /></Suspense>;
// The Field Agent ID card and its back (the Badge Office) open on a tap: their own chunk, fetched right after first paint.
const LazyAgentCard = lazyWithRetry(() => import("../platform/agent-card").then((module) => ({ default: module.AgentCard })));
const LazyBadgeOffice = lazyWithRetry(() => import("../career/badge-office-view").then((module) => ({ default: module.BadgeOffice })));
const AgentCard = (props: ComponentProps<typeof LazyAgentCard>) => <Suspense fallback={null}><LazyAgentCard {...props} /></Suspense>;
const BadgeOffice = (props: ComponentProps<typeof LazyBadgeOffice>) => <Suspense fallback={null}><LazyBadgeOffice {...props} /></Suspense>;
// The page-wide series celebration (certificates, confetti) waits for a completed series: its own chunk, mounted right
// after first paint.
const LazySeriesCelebrationHost = lazyWithRetry(() => import("../collection/series-celebration-host").then((module) => ({ default: module.SeriesCelebrationHost })));
const SeriesCelebrationHost = () => <Suspense fallback={null}><LazySeriesCelebrationHost /></Suspense>;
// The stacked Home's Department Bulletin (wide screens) carries the Kata Problem sets and the fighters' rivalries for its
// notices: its own chunk, below the fold, like the card panels beside it.
const LazyBulletinBoard = lazyWithRetry(() => import("../home/bulletin-board").then((module) => ({ default: module.BulletinBoard })));
const BulletinBoard = () => <Suspense fallback={null}><LazyBulletinBoard /></Suspense>;
// "Your cards were reprinted" waits for a quiet Home and is owed only once: its own chunk, mounted right after first paint.
const LazyReprintedCardsMount = lazyWithRetry(() => import("../cards/reprinted-cards").then((module) => ({ default: module.ReprintedCardsMount })));
const ReprintedCardsMount = (props: ComponentProps<typeof LazyReprintedCardsMount>) => <Suspense fallback={null}><LazyReprintedCardsMount {...props} /></Suspense>;
const MatLoading = () => <div className="mat-loading" role="status"><b>Unfolding the mat…</b><span>Filing your fighter paperwork.</span></div>;
/** The Card Forge's own words while its page loads (the mat's would promise a match). */
/** A reference page's words while its file loads. */
const PageLoading = () => <div className="mat-loading" role="status"><b>Pulling the file…</b><span>The clerk is checking the cabinet.</span></div>;
const ForgeLoading = () => <div className="mat-loading" role="status"><b>Opening the Forge…</b><span>Laying out the requisition forms.</span></div>;

type ViewId = Exclude<SitePage, "search">;
type Theme = "light" | "dark";
export type { ToastKind, ToastInput };
type PaperToast = ToastInput & { id: number };

let toastSequence = 0;
const paperHaptic = (pattern: number | number[] = 8) => {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") navigator.vibrate(pattern);
};

/* The Design Lab is an internal route (AGENTS.md): production builds never render or name it, so #lab opens Home there,
   with Home's title, tab, route attribute and aria-current. */
// Development only: in a production build the import is dead code, so neither the Lab's script nor its CSS ships.
const DesignLab = import.meta.env.DEV ? lazyWithRetry(() => import("../labs/design-lab")) : null;
const publicRoute = (route: SiteRoute): SiteRoute => (route.page === "lab" && !import.meta.env.DEV ? { page: "home" } : route);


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
  const paused = hovered || focused;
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
  return <article className={`paper-toast paper-toast--${toast.kind ?? "note"} paper-toast--variant-${toast.variant ?? 1}`} data-paused={paused ? "true" : undefined} role={toast.kind === "warning" || toast.kind === "critical" ? "alert" : "status"} style={toastStyle} onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} onFocus={() => setFocused(true)} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false); }} onKeyDown={(event) => { if (event.key === "Escape") onDismiss(toast.id); }}>
    <i className="paper-toast-tape" aria-hidden="true" />
    <div className="paper-toast-mark" aria-hidden="true">{toast.kind === "success" ? "✓" : toast.kind === "warning" || toast.kind === "critical" ? "!" : toast.kind === "stamp" ? "✦" : "•"}</div>
    <div className="paper-toast-copy"><span>{toast.eyebrow ?? "Dojo Desk"}</span><strong>{toast.title}</strong>{toast.message && <p>{toast.message}</p>}{toast.action && <button type="button" className="paper-toast-action" onClick={() => { toast.action?.onAct(); onDismiss(toast.id); }}>{toast.action.label}</button>}</div>
    <button type="button" className="paper-toast-close" onClick={() => onDismiss(toast.id)} aria-label={`Dismiss ${toast.title}`}>×</button>
    <b className="paper-toast-progress" aria-hidden="true" />
  </article>;
}

/** Toasts never cover an overlay (app/shell/shell-busy.ts): while one is open they wait their turn, except warnings. */
const toastWaitsForOverlay = (toast: PaperToast) => toast.kind !== "warning" && toast.kind !== "critical";

function PaperToastStack({ toasts, onDismiss }: { toasts: PaperToast[]; onDismiss: (id: number) => void }) {
  const overlay = useShellOverlay();
  const shown = overlay ? toasts.filter((toast) => !toastWaitsForOverlay(toast)) : toasts;
  return <aside className="paper-toast-stack" aria-label="Dojo notifications" aria-live="polite" data-held={overlay && shown.length < toasts.length ? "true" : undefined}>{shown.map((toast) => <PaperToastItem key={toast.id} toast={toast} onDismiss={onDismiss} />)}</aside>;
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
  if (!orientationStatus().completed) return { eyebrow: "Start here", title: "Your first match", artUrl: HOME_FIGHTERS[0]?.art, route: { page: "playtest" } };
  return null;
}

function heroCopy(hero: HomeHero, goTo: (view: ViewId) => void): HeroCopy {
  const onFile = `${HOME_FIGHTERS.length} fighters on file · 4 formats · one very tired clipboard`;
  if (hero.kind === "match") return {
    status: "Match on hold", title: "Your match is waiting.", subtitle: `${hero.match.label} · ${homeFighterName(hero.match.fighterId)}${hero.match.opponentId ? ` vs ${homeFighterName(hero.match.opponentId)}` : ""}`,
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

function HomeView({ goTo, displayName, avatar, pictureSrc }: { goTo: (view: ViewId) => void; displayName: string; avatar: AvatarKey; pictureSrc: string | null }) {
  const careerSummary = useCareerSummary();
  const access = useModeAccess();
  const personnel = usePersonnel();
  const compact = useMediaQuery("(max-width: 860px)");
  const [oriented, setOriented] = useState(() => orientationStatus().completed);
  const liveBoutChanges = useLiveBoutChanges();
  const hero = useMemo(() => HOME_ROSTER.length ? homeHero(sagaStatus(), personnel.fighters, HOME_ROSTER, readSavedMatch()) : null, [personnel, liveBoutChanges]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!hero) return null;
  const copy = heroCopy(hero, goTo);
  const fighter = HOME_FIGHTER_BY_ID.get(hero.faceOff.fighterId)!;
  const opponent = hero.faceOff.opponentId ? HOME_FIGHTER_BY_ID.get(hero.faceOff.opponentId) : undefined;
  // A brand-new player sees Orientation Day first, above the fold at every size, until it is done or skipped (mobile
  // audit shell-5; the lead's call). A veteran's Home is unchanged.
  const orientationBand = !oriented && <section className="shell orientation-band" aria-labelledby="orientation-band-title">
      <span className="orientation-band-stamp" aria-hidden="true">NEW<br />AGENT</span>
      <div><span className="eyebrow">First day at the Department?</span><h2 id="orientation-band-title">Orientation Day: learn by fighting.</h2><p>A guided first match against the Crash Test Dummy. A trainer from The Fundamentals (Alice, Bob, the Dummy or Formless) lights up what to press and explains each part of the round as you do it. About two minutes, and it pays Merit.</p></div>
      <div className="orientation-band-actions"><button type="button" className="button primary" onClick={launchOrientation}>Start Orientation Day</button><button type="button" className="button ghost" onClick={() => { setOriented(true); skipOrientation(); }}>I know the drill</button></div>
    </section>;
  return <main className="home-v3">
    {orientationBand}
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


    {/* Phones: the Dojo Record said once as one line, then one small folder (docs/design/pages/pages-plan.md, M9). */}
    {compact ? <>
      <HomeRecord />
      <HomeLowerFolder oriented={oriented} onBrowse={() => goTo("cards")} />
    </> : <>
      <TodayChecklist />

      <BulletinBoard />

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

/** The page a route shows: #save is Settings opened on "Your saves", one page with Settings. */
const samePage = (page: SitePage) => (page === "save" ? "settings" : page);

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
      if (/"run":\{/.test(saveStorage.getItem(SAGA_SAVE_KEY) ?? "")) import("../story/story-home").catch(() => undefined);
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
    setToasts((current) => [...current.filter((entry) => !replaces(entry)), toast].slice(-4));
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
    prefetchDesk();
    // The shape-language card face became standard (docs/card-faces-plan.md, 4.3): once, point players who had the
    // old face to it. Settings keeps the way back; the toast is never the only route.
    // card-style.ts carries the face rules and the stamp ladder: read the one-time notice once the page is up.
    void import("../cards/card-style").then(({ takeCaseFileNotice }) => { if (takeCaseFileNotice()) pushToast({ kind: "note", eyebrow: "Card faces", title: "New card faces", message: "Prefer the old look? Settings → Card style → Case File.", action: { label: "Settings", onAct: () => navigate({ page: "settings" }) }, duration: 9000 }); }).catch((error) => softFailure("card-style-notice-load", error));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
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
    document.title = view === "home" ? "Dojo Deckbuilder — Paper. Fists. Filing." : `${pageLabel(view)} · Dojo Deckbuilder`;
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
  const deskLive = desk ? deskLiveStrip() : null;
  // The footer is drawn only beside the desktop rail. On phones and portrait tablets the Thumb Tabs bar is the page's
  // foot, and the Desk closes with the footer's lines (decision 271).
  const footer = useMediaQuery(SHELL_RAIL_QUERY);

  return <ToastContext.Provider value={pushToast}><div className={`site-frame${shellMatch ? " site-frame--match" : ""}`}>
    <ShellTop route={route} match={shellMatch} deskOpen={deskOpen} brand={<BrandMark />} onNavigate={goRoute} onDesk={toggleDesk} onSearch={openDeskSearch}
      badge={<div className="agent-badge-wrap"><AgentBadge ref={userMenuButtonRef} name={agent.displayName} avatarSrc={AVATAR_IMAGES[avatar]} pictureSrc={pictureSrc} level={careerSummary?.level ?? null} ticketsWaiting={ticketsWaiting} open={userMenuOpen} controls="agent-card" onToggle={() => (userMenuOpen ? closeCard() : openCard("front"))} />
        <AgentCard open={userMenuOpen} variant={CARD_VARIANT} title={wornTitle} founderTitle={wornNow.title === "title:founder"} founderFrame={wornNow.matFrame === "mat-frame:founder"} onWardrobe={hidden(modeAccessNow.forMode("collection")) ? undefined : () => goRoute({ page: "collection", tab: "wardrobe" })} agent={agent} avatarSrc={AVATAR_IMAGES[avatar]} pictureSrc={pictureSrc} summary={careerSummary} career={careerNow.state ?? null} packsOpen={packsLockedAt() === null}
          account={cardAccount} cloudState={cloud.state} lastSynced={cloud.lastSynced ? new Date(cloud.lastSynced).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : null}
          themeChoice={themeChoice} onThemeChoice={chooseTheme} onClose={closeCard}
          onSettings={() => goTo("settings")} onPacks={() => goTo("collection")} onSaves={() => goTo("save")}
          onAccount={() => setCardFace("back")}
          nameForm={<AgentNameForm agent={agent} onRename={renameAgent} onRoll={rollAgentName} compact />}
          extras={<><TimesheetMeter className="agent-card-timesheet" /><button type="button" className="agent-card-link" onClick={() => { closeCard(); openBeforeYouGo(); }}>Before you go <small>Set up sparring while you're away</small> <span aria-hidden="true">›</span></button><InstallAppRow /><CoffeeLink variant="card" /></>}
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
    {desk && <Suspense fallback={null}><Desk route={route} focusSearch={desk.search} live={deskLive} summary={careerSummary} sealOf={sealOf} onNavigate={goRoute} onClose={closeDesk} onSignIn={cloudEnabled && !framedPage() && !cloudSignedIn ? () => openCard("back") : undefined} /></Suspense>}
    <div key={routeKey} ref={stageRef} className="view-stage"><PageGuard onFault={route.page === "playtest" ? clearLaunch : undefined}><ModeGate route={route}>{route.page === "home" && <HomeView goTo={goTo} displayName={agent.displayName} avatar={avatar} pictureSrc={pictureSrc} />}{route.page === "playtest" && <Suspense fallback={<MatLoading />}><PlaytestView goTo={goTo} /></Suspense>}{route.page === "quickstart" && <Suspense fallback={<PageLoading />}><QuickStartView goTo={goTo} /></Suspense>}{route.page === "story" && <Suspense fallback={<PageLoading />}><BackstoryView goTo={goTo} /></Suspense>}{route.page === "rules" && <Suspense fallback={<PageLoading />}><RulesReader initialChapterId={route.chapterId ?? ""} initialSectionId={route.sectionId ?? ""} headerArt={headerRulesUrl} /></Suspense>}{route.page === "cards" && <Suspense fallback={<PageLoading />}><CardsPage cardId={route.cardId} headerArt={headerCardsUrl} /></Suspense>}{route.page === "collection" && <Suspense fallback={<PageLoading />}><CollectionPage routeTab={route.tab} /></Suspense>}{route.page === "daily" && <Suspense fallback={<MatLoading />}><DailyBoutPage /></Suspense>}{route.page === "replay" && <Suspense fallback={<MatLoading />}><ReplayPage code={route.code} /></Suspense>}{route.page === "duel" && <Suspense fallback={<MatLoading />}><FriendsPage code={route.code} /></Suspense>}{route.page === "kata" && <Suspense fallback={<MatLoading />}><KataPage edition={route.edition} routeTab={route.tab} /></Suspense>}{route.page === "fieldtest" && <Suspense fallback={<MatLoading />}><FieldTestPage /></Suspense>}{route.page === "forge" && <Suspense fallback={<ForgeLoading />}><CardForgePage route={route} /></Suspense>}{route.page === "personnel" && <Suspense fallback={<MatLoading />}><PersonnelPage fighterId={route.fighterId} routeTab={route.tab} /></Suspense>}{route.page === "campaigns" && <Suspense fallback={<MatLoading />}><SagaHome board={route.story.view === "board"} ledger={route.story.view === "ledger"} /></Suspense>}{route.page === "cases" && <Suspense fallback={<MatLoading />}><CasesPage /></Suspense>}{route.page === "jobs" && <Suspense fallback={<MatLoading />}><JobBoardPage /></Suspense>}{route.page === "fundamentals" && <Suspense fallback={<MatLoading />}><FundamentalsPage /></Suspense>}{route.page === "review" && <Suspense fallback={<MatLoading />}><ReviewPage /></Suspense>}{route.page === "manual" && <Suspense fallback={<PageLoading />}><FieldManualPage tab={route.tab} entry={route.entry} /></Suspense>}{route.page === "lab" && DesignLab && <Suspense fallback={null}><DesignLab theme={theme} onToggleTheme={toggleTheme} onToast={pushToast} /></Suspense>}{(route.page === "settings" || route.page === "save") && <Suspense fallback={<PageLoading />}><SettingsPage saveCode={route.page === "save" ? route.code : undefined} routeTab={route.page === "settings" ? route.tab : undefined} openSaves={route.page === "save"} theme={theme} themeChoice={themeChoice} onThemeChoice={chooseTheme} accent={accent} agent={agent} onRename={renameAgent} onRollName={rollAgentName} avatar={avatar} picture={picture} pictureSrc={pictureSrc} signInPhoto={cloud.photo} onPictureChange={(next: AvatarPicture) => { pictureStore.set(next); pushToast({ kind: "stamp", eyebrow: "Personal settings", title: next.source === "built-in" ? "Avatar filed" : "Picture filed", message: next.source === "built-in" ? "Back to your Paper-Fu avatar." : "Your ID card wears it now.", duration: 2800 }); }} presentationPreferences={presentationPreferences} onPresentationPreferencesChange={changePresentationPreferences} onAccentChange={(next) => { updateUserPreferences({ accent: next }); pushToast({ kind: "stamp", eyebrow: "Personal settings", title: `${next.toLocaleUpperCase()} accent filed`, message: "The whole website has received the memo.", duration: 2800 }); }} onAvatarChange={(next) => { updateUserPreferences({ avatar: next }); pushToast({ kind: "stamp", eyebrow: "Personal settings", title: "Avatar filed", message: "The new field agent has been cleared for the dojo.", duration: 2800 }); }} onToast={pushToast} /></Suspense>}{route.page === "search" && <Suspense fallback={<PageLoading />}><SearchPage query={route.query ?? ""} /></Suspense>}</ModeGate></PageGuard></div>
    {!shellMatch && <ShellBar route={route} deskOpen={deskOpen} brand={<BrandMark />} summary={careerSummary} onNavigate={goRoute} onDesk={toggleDesk} onSearch={openDeskSearch} sealed={(page) => hidden(modeAccessNow.forPage(page))} />}
    {footer && <footer className="site-footer"><div className="shell footer-inner"><div className="brand footer-brand"><BrandMark /><span><b>DOJO</b><em>PAPER-FU // DECKBUILDER</em></span></div><p>{COLOPHON.motto}</p><span>{COLOPHON.filing}</span></div></footer>}
    {scrollProgress > .2 && route.page !== "campaigns" && <button className="back-to-top" onClick={() => window.scrollTo({ top: 0, behavior: paperScrollBehavior() })} aria-label="Back to top"><span aria-hidden="true">↑</span><b>Top</b></button>}
    <PaperToastStack toasts={toasts} onDismiss={dismissToast} />
    <SeriesCelebrationHost />
  </div></ToastContext.Provider>;
}
