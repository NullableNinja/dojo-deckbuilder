// The app shell's own hooks (app/shell/companion-app.tsx): its toasts, the ID card's state and events, the Desk's open
// and close with focus handed back, a page's arrival, the seals on locked modes, what the document root says (theme,
// accent, route, motion, title), the agent's name, and the small listeners (a press's haptic tick, the scroll meter,
// the "/" search shortcut). Each is called where its block sat in the component, so its effects run in the same order.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { reopenedAction, type OfficeAction, type OfficeStep } from "../career/badge-office";
import { OPEN_ID_CARD_EVENT, type OpenIdCardDetail } from "../career/id-card-events";
import { onCloudArrival } from "../platform/cloud-runtime";
import { awaitingReveal } from "../play/mode-reveal";
import { useRevealRecord } from "../play/mode-reveal-stage";
import type { useModeAccess } from "../play/mode-gate";
import type { ModeAccess } from "../play/mode-unlocks";
import type { Place } from "./site-navigation";
import { haptic } from "../ui/haptics.ts";
import { softFailure } from "../platform/soft-failure.ts";
import { saveStorage } from "../platform/save-store.ts";
import { saveKey } from "../platform/save-manifest.ts";
import { PAPER_FU_TOAST_EVENT, type PaperFuToastDetail } from "../platform/paper-fu-events";
import type { ToastInput } from "../ui/paper-toast-context";
import { startCloud } from "../platform/cloud-runtime.ts";
import { prefetchMatchTables } from "../result/match-tables";
import { applyThemeToDocument, updateUserPreferences, type AccentKey, type PresentationPreferences } from "../platform/user-preferences";
import { generatedIdentity, renamedIdentity, type AgentIdentity } from "../platform/agent-identity.ts";
import { newAgentSeed } from "../platform/agent-name.ts";
import { onPageScroll, pageScroll, scrollPageTo } from "../ui/page-scroll";
import { keepNewestToasts } from "./shell-busy-hooks";
import { arriveOnPage } from "./route-focus";
import { useFootRoomTrim } from "./foot-room";
import { screenTitle } from "./shell-top";
import { navigate, type SiteRoute } from "./routing";
import { ownerOfPage } from "./site-navigation";
import { documentTitle, samePage } from "./routes";

export type PaperToast = ToastInput & { id: number };
type PushToast = (input: ToastInput) => void;

const SAGA_SAVE_KEY = saveKey("paper-fu-story-saga-v1");
let toastSequence = 0;

/**
 * A Story Mode run is waiting (Home's Continue): once the site is idle, fetch its screens, so the board opens at once
 * (SM2-009).
 */
export function useStoryPrefetch() {
  useEffect(() => {
    const run = () => {
      if (/"run":\{/.test(saveStorage.getItem(SAGA_SAVE_KEY) ?? "")) import("../story/story-home").catch((error) => softFailure("story-home-prefetch", error));
    };
    const idle = (window as Window & { requestIdleCallback?: (callback: () => void) => number }).requestIdleCallback;
    const handle = idle ? idle(run) : window.setTimeout(run, 3000);
    return () => { if (!idle) window.clearTimeout(handle); };
  }, []);
}

/** The shell's toast stack: a new toast replaces one with its title or group, and the newest few are kept. */
export function useToasts(toastDuration: PresentationPreferences["toastDuration"]) {
  const [toasts, setToasts] = useState<PaperToast[]>([]);
  const pushToast = useCallback((input: ToastInput) => {
    toastSequence += 1;
    const toast = { ...input, duration: input.duration ?? Number(toastDuration), id: toastSequence };
    const replaces = (entry: PaperToast) => entry.title === toast.title || (toast.group !== undefined && entry.group === toast.group);
    setToasts((current) => keepNewestToasts([...current.filter((entry) => !replaces(entry)), toast]));
  }, [toastDuration]);
  const dismissToast = useCallback((id: number) => setToasts((current) => current.filter((toast) => toast.id !== id)), []);
  return { toasts, pushToast, dismissToast };
}

/** Start cloud sync (inert unless this build has sign-in settings), fetch what the first taps need, and say once that the card faces changed. */
export function useShellStartup(pushToast: PushToast, prefetchShellMenus: () => void) {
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
}

/** A toast any module can raise with the PAPER_FU_TOAST_EVENT window event (app/platform/paper-fu-events.ts). */
export function useToastEvents(pushToast: PushToast) {
  useEffect(() => {
    const handlePaperFuToast = (event: Event) => {
      const detail = (event as CustomEvent<PaperFuToastDetail>).detail;
      if (!detail || typeof detail.title !== "string") return;
      pushToast(detail);
    };
    window.addEventListener(PAPER_FU_TOAST_EVENT, handlePaperFuToast);
    return () => window.removeEventListener(PAPER_FU_TOAST_EVENT, handlePaperFuToast);
  }, [pushToast]);
}

/**
 * The control focus returns to when the Desk closes: the one that opened it, when that can hold focus (not the page body,
 * as after "/" with nothing focused, and not something hidden); else the Desk tab that is on screen (the bar's or the
 * rail's, or the pull tab in a match).
 */
export function deskReturnTarget(opener: HTMLElement | null): HTMLElement | null {
  const shown = (element: HTMLElement | null) => Boolean(element && element.isConnected && element !== document.body && element.getClientRects().length > 0);
  if (shown(opener)) return opener;
  return [...document.querySelectorAll<HTMLElement>(".shell-tab--desk, .shell-match-tab")].find(shown) ?? null;
}

type DeskState = { search: boolean } | null;

/** Opening and closing the Desk (app/shell/desk.tsx), with focus handed back to what opened it. */
export function useDeskControl(desk: DeskState, setDesk: Dispatch<SetStateAction<DeskState>>, closeUserMenu: () => void) {
  const deskOpenerRef = useRef<HTMLElement | null>(null);
  // Where focus goes when the Desk closes: set by closeDesk, taken by the effect below once the Desk has left the page
  // (the same commit, never a later frame, so no check or slow phone sees focus stranded on the page body).
  const deskFocusReturn = useRef<HTMLElement | null>(null);
  const closeDesk = useCallback((restoreFocus = true) => {
    setDesk(null);
    const opener = deskOpenerRef.current;
    deskOpenerRef.current = null;
    deskFocusReturn.current = restoreFocus ? deskReturnTarget(opener) : null;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    if (desk || !deskFocusReturn.current) return;
    const target = deskFocusReturn.current.isConnected ? deskFocusReturn.current : deskReturnTarget(null);
    deskFocusReturn.current = null;
    target?.focus({ preventScroll: true });
  }, [desk]);
  const openDesk = useCallback((opener: HTMLElement | null, search: boolean) => {
    if (!deskOpenerRef.current) deskOpenerRef.current = opener;
    closeUserMenu();
    setDesk({ search });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return { closeDesk, openDesk };
}

/**
 * A new page starts at its top, whichever way it was reached (menu, a button on another page, a link, Back); changes
 * within a page (a card, a rules section, a search term) keep their place. A move from the page hands focus to the new
 * heading if it went with the old page; else a new page is named aloud. `movedByPage` marks a move the page made.
 */
export function usePageArrival(route: SiteRoute) {
  const shownPage = useRef(samePage(route.page));
  useEffect(() => {
    if (shownPage.current === samePage(route.page)) return;
    shownPage.current = samePage(route.page);
    if (route.page === "rules" && route.sectionId) return;
    scrollPageTo(0);
  }, [route]);
  const movedByPage = useRef(false);
  const stageRef = useRef<HTMLDivElement>(null);
  // A page that already fits the screen drops its sheet's foot margin rather than scroll for it (app/shell/foot-room.ts).
  useFootRoomTrim(stageRef, route);
  useEffect(() => {
    const byPage = movedByPage.current;
    movedByPage.current = false;
    return arriveOnPage(stageRef.current, samePage(route.page), byPage, screenTitle(route));
  }, [route]);
  return { stageRef, movedByPage };
}

/**
 * What the document root says: the theme, the accent, the route and its owner, the presentation choices and the title.
 * Effects only paint the stored choices; a choice is filed by its handler, never from an effect (decision 307).
 */
export function useDocumentPaint(theme: "light" | "dark", accent: AccentKey, view: SiteRoute["page"], presentationPreferences: PresentationPreferences) {
  useEffect(() => { applyThemeToDocument(theme); }, [theme]);
  useEffect(() => { document.documentElement.dataset.accent = accent; }, [accent]);
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.appRoute = view; root.dataset.routeOwner = ownerOfPage(view);
    root.dataset.density = presentationPreferences.density;
    root.dataset.motion = presentationPreferences.reducedMotion ? "reduced" : "full";
    root.dataset.effectIntensity = presentationPreferences.effectIntensity;
    root.dataset.displayFace = presentationPreferences.displayFace;
  }, [presentationPreferences, view]);
  useEffect(() => {
    document.title = documentTitle(view);
  }, [view]);
}

/** The agent's name: typed (checked, filed and confirmed) or rolled anew. */
export function useAgentNaming(agent: AgentIdentity, pushToast: PushToast) {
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
  return { renameAgent, rollAgentName };
}

/** A light haptic tick under any press of a button (guarded: never the only feedback). */
export function usePressHaptic() {
  useEffect(() => {
    const press = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("button, [role='button'], select")) haptic(7);
    };
    document.addEventListener("pointerdown", press, { passive: true });
    return () => document.removeEventListener("pointerdown", press);
  }, []);
}

/** How far down the page is scrolled, 0 to 1, read once a frame; Back to top shows past a fifth. */
export function useScrollProgress(view: SiteRoute["page"]) {
  const [scrollProgress, setScrollProgress] = useState(0);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const { top, range } = pageScroll();
        setScrollProgress(range > 0 ? Math.min(1, Math.max(0, top / range)) : 0);
      });
    };
    update();
    const stopListening = onPageScroll(update);
    window.addEventListener("resize", update);
    return () => { cancelAnimationFrame(frame); stopListening(); window.removeEventListener("resize", update); };
  }, [view]);
  return scrollProgress;
}

/** "/" and Ctrl/Cmd+K open the Desk with its search focused (never while typing, and never over a dialog). */
export function useDeskSearchShortcut(openDesk: (opener: HTMLElement | null, search: boolean) => void) {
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
}

/**
 * The Field Agent ID card (variant C, the owner's pick): its face, and on the back what the player last did there.
 * `cardHoldsBack` is false when a sign-in's arrival opened it: no tap, so an entry Chrome may skip.
 */
export function useIdCardState(setUserMenuOpen: Dispatch<SetStateAction<boolean>>) {
  const [cardFace, setCardFace] = useState<"front" | "back">("front");
  const [officeAction, setOfficeAction] = useState<OfficeAction>(null);
  const [officeStep, setOfficeStep] = useState<OfficeStep>("pitch");
  const cardFromReminder = useRef(false);
  const [cardHoldsBack, setCardHoldsBack] = useState(true);
  const closeUserMenu = useCallback(() => setUserMenuOpen(false), []); // eslint-disable-line react-hooks/exhaustive-deps
  const openCard = useCallback((face: "front" | "back", action?: OfficeAction) => {
    setCardFace(face);
    setOfficeAction((last) => reopenedAction(last, action));
    setCardHoldsBack(!action); setUserMenuOpen(true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return { cardFace, setCardFace, officeAction, setOfficeAction, officeStep, setOfficeStep, cardFromReminder, cardHoldsBack, closeUserMenu, openCard };
}

/** The ID card opens on its event (another module's "open my card"), and on its back when a sign-in arrives. */
export function useIdCardEvents(openCard: (face: "front" | "back", action?: OfficeAction) => void) {
  useEffect(() => {
    const open = (event: Event) => openCard((event as CustomEvent<OpenIdCardDetail>).detail?.face ?? "front");
    window.addEventListener(OPEN_ID_CARD_EVENT, open);
    const stop = onCloudArrival((arrival) => openCard("back", arrival));
    return () => { window.removeEventListener(OPEN_ID_CARD_EVENT, open); stop(); };
  }, [openCard]);
}

/**
 * A mode is out of view while it is closed, and also while it is open but its unlock reveal has not played yet: it
 * appears in the bar, the Desk and search as its tile lands (app/play/mode-reveal-stage.tsx).
 */
export function useModeSeals(modeAccessNow: ReturnType<typeof useModeAccess>) {
  const revealRecord = useRevealRecord();
  const hidden = useCallback((lock: ModeAccess | null) => Boolean(lock && (!lock.open || awaitingReveal(revealRecord, lock))), [revealRecord]);
  const sealOf = useCallback((place: Place) => { const lock = place.mode ? modeAccessNow.forMode(place.mode) : null; return lock && hidden(lock) ? { level: lock.level } : null; }, [modeAccessNow, hidden]);
  return { hidden, sealOf };
}
