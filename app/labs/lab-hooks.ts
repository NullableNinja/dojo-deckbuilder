// The Design Lab's hooks (app/labs/design-lab.tsx, the internal #lab page): its picks and settings kept in the player's
// preferences, the screen shake and confetti previews, the match theater with its referee log, and the keys its own
// modal, drawer and popover answer. Each is called where its block sat in the page, so the effects run in the same order.
import { useEffect, useRef, useState, type RefObject } from "react";
import type { ToastInput } from "../ui/paper-toast-context";
import { replaceUserLab, updateUserPreferences, type EffectIntensity, type ToastDuration } from "../platform/user-preferences";
import { saveStorage } from "../platform/save-store.ts";
import { saveKey } from "../platform/save-manifest.ts";
import { CONFETTI_EFFECTS, DEFAULT_SELECTIONS, DEFAULT_SETTINGS, DEFAULT_SHORTLISTS, IMPACT_SHAKE_VARIANTS, impactCopy, readLabState, THEATER_CARDS, type ConfettiEffect, type ImpactKind, type LabDensity, type LabNotes, type LabSelections, type LabShortlists, type MatchMode, type RefereeEvent, type ShakeKind } from "./lab-model.ts";

/** How a preview reports back: the page's "Current filing" slip and a toast in the variant picked for toasts. */
export type LabFeedback = { setLastAction: (line: string) => void; onToast: (toast: ToastInput) => void; toastVariant: number; reducedMotion: boolean; effectIntensity: string };

/**
 * The lab's picks, shortlists, notes and settings, read once from the player's preferences and written back as they
 * change; Reset puts every one back to its default and clears the old lab record.
 */
export function useLabPreferences(setLastAction: (line: string) => void) {
  const initial = readLabState();
  const [selections, setSelections] = useState<LabSelections>(initial.selections);
  const [shortlists, setShortlists] = useState<LabShortlists>(initial.shortlists);
  const [notes, setNotes] = useState<LabNotes>(initial.notes);
  const [density, setDensity] = useState<LabDensity>(initial.settings.density);
  const [reducedMotion, setReducedMotion] = useState(initial.settings.reducedMotion);
  const [toastDuration, setToastDuration] = useState<string>(initial.settings.toastDuration);
  const [effectIntensity, setEffectIntensity] = useState<string>(initial.settings.effectIntensity);
  useEffect(() => {
    updateUserPreferences({ density, reducedMotion, toastDuration: toastDuration as ToastDuration, effectIntensity: effectIntensity as EffectIntensity, lab: { selections, shortlists, notes } });
  }, [density, effectIntensity, notes, reducedMotion, selections, shortlists, toastDuration]);
  const setSelection = (id: string, value: number) => setSelections((current) => ({ ...current, [id]: value }));
  const toggleShortlist = (id: string, value: number) => setShortlists((current) => ({ ...current, [id]: (current[id] ?? []).includes(value) ? (current[id] ?? []).filter((item) => item !== value) : [...(current[id] ?? []), value].sort((a, b) => a - b) }));
  const setNote = (id: string, value: string) => setNotes((current) => ({ ...current, [id]: value }));
  const resetLab = () => {
    setSelections(DEFAULT_SELECTIONS);
    setShortlists(DEFAULT_SHORTLISTS);
    setNotes({});
    setDensity(DEFAULT_SETTINGS.density);
    setReducedMotion(DEFAULT_SETTINGS.reducedMotion);
    setToastDuration(DEFAULT_SETTINGS.toastDuration);
    setEffectIntensity(DEFAULT_SETTINGS.effectIntensity);
    setLastAction("Preferences reset. The clipboard is blank again.");
    saveStorage.removeItem(saveKey("paper-fu-design-lab-v2"));
    replaceUserLab({ selections: { ...DEFAULT_SELECTIONS }, shortlists: { ...DEFAULT_SHORTLISTS }, notes: {} });
    updateUserPreferences({ density: DEFAULT_SETTINGS.density, reducedMotion: DEFAULT_SETTINGS.reducedMotion, toastDuration: DEFAULT_SETTINGS.toastDuration, effectIntensity: DEFAULT_SETTINGS.effectIntensity });
  };
  return { selections, shortlists, notes, density, setDensity, reducedMotion, setReducedMotion, toastDuration, setToastDuration, effectIntensity, setEffectIntensity, setSelection, toggleShortlist, setNote, resetLab };
}

/** The screen shake preview: each kind with its own rhythm, and an impact's shakes taken in turn; still under reduced motion. */
export function useScreenShake({ setLastAction, onToast, toastVariant, reducedMotion, effectIntensity }: LabFeedback) {
  const [screenShake, setScreenShake] = useState(false);
  const [shakeKind, setShakeKind] = useState<ShakeKind>("hit");
  const shakeTimer = useRef<number | undefined>(undefined);
  const impactShakeIndex = useRef<Record<ImpactKind, number>>({ hit: 0, block: 0, combo: 0, boss: 0 });
  useEffect(() => () => window.clearTimeout(shakeTimer.current), []);
  const triggerScreenShake = (kind: ShakeKind = "hit") => {
    if (reducedMotion) {
      setLastAction(`${kind} motion suppressed by reduced-motion settings.`);
      onToast({ kind: "note", eyebrow: "Motion safeguard", title: "Impact kept still", message: "The hit landed. The pixels stayed professional.", duration: 2400, variant: toastVariant });
      return;
    }
    setShakeKind(kind);
    setScreenShake(false);
    requestAnimationFrame(() => setScreenShake(true));
    window.clearTimeout(shakeTimer.current);
    const duration = kind.startsWith("block") ? 240 : kind.startsWith("boss") || kind === "quake" ? 620 : kind.startsWith("combo") ? 460 : kind.startsWith("hit") ? (effectIntensity === "high" ? 520 : 360) : kind === "tap" ? 180 : effectIntensity === "high" ? 520 : 360;
    shakeTimer.current = window.setTimeout(() => setScreenShake(false), duration);
    setLastAction(`${kind.toLocaleUpperCase()} shake fired with its own rhythm.`);
  };
  const nextImpactShake = (kind: ImpactKind) => {
    const variants = IMPACT_SHAKE_VARIANTS[kind];
    const index = impactShakeIndex.current[kind] % variants.length;
    impactShakeIndex.current[kind] = (index + 1) % variants.length;
    return variants[index];
  };
  const triggerImpactShake = (kind: ImpactKind) => {
    const variant = nextImpactShake(kind);
    triggerScreenShake(variant.id);
    setLastAction(`${kind.toLocaleUpperCase()} / ${variant.label}: ${variant.detail}.`);
  };
  return { screenShake, shakeKind, triggerScreenShake, nextImpactShake, triggerImpactShake };
}

/** The confetti preview: one effect a round, or a win's cannon that cycles its effects until it is cleared. */
export function useConfetti({ setLastAction, reducedMotion, effectIntensity }: LabFeedback, triggerScreenShake: (kind: ShakeKind) => void) {
  const [confettiVisible, setConfettiVisible] = useState(false);
  const [confettiMode, setConfettiMode] = useState<"round" | "win">("round");
  const [confettiEffect, setConfettiEffect] = useState<ConfettiEffect>("cannon");
  const [confettiPattern, setConfettiPattern] = useState(1);
  const confettiTimer = useRef<number | undefined>(undefined);
  const confettiInterval = useRef<number | undefined>(undefined);
  const confettiEffectRef = useRef<ConfettiEffect>("cannon");
  useEffect(() => () => { window.clearTimeout(confettiTimer.current); window.clearInterval(confettiInterval.current); }, []);
  const clearConfetti = () => {
    setConfettiVisible(false);
    window.clearTimeout(confettiTimer.current);
    window.clearInterval(confettiInterval.current);
  };
  const nextConfettiEffect = (current: ConfettiEffect) => {
    const index = CONFETTI_EFFECTS.findIndex((effect) => effect.id === current);
    return CONFETTI_EFFECTS[(index + 1 + CONFETTI_EFFECTS.length) % CONFETTI_EFFECTS.length].id;
  };
  const triggerConfetti = (mode: "round" | "win" = "round", requestedEffect?: ConfettiEffect) => {
    const celebrationMode = mode === "win" ? "win" : "round";
    const nextEffect = requestedEffect ?? nextConfettiEffect(confettiEffectRef.current);
    confettiEffectRef.current = nextEffect;
    setConfettiVisible(false);
    setConfettiMode(celebrationMode);
    setConfettiEffect(nextEffect);
    setConfettiPattern((current) => current >= 4 ? 1 : current + 1);
    requestAnimationFrame(() => setConfettiVisible(true));
    if (!reducedMotion) triggerScreenShake("celebrate");
    setLastAction(reducedMotion ? "Celebration acknowledged without motion." : celebrationMode === "win" ? `${CONFETTI_EFFECTS.find((effect) => effect.id === nextEffect)?.label} authorized until the next filing.` : `${CONFETTI_EFFECTS.find((effect) => effect.id === nextEffect)?.label} deployed. The paperwork is festive.`);
    window.clearTimeout(confettiTimer.current);
    window.clearInterval(confettiInterval.current);
    if (celebrationMode === "win") {
      confettiInterval.current = window.setInterval(() => {
        const effect = nextConfettiEffect(confettiEffectRef.current);
        confettiEffectRef.current = effect;
        setConfettiEffect(effect);
        setConfettiPattern((current) => current >= 4 ? 1 : current + 1);
      }, 3000);
    } else {
      confettiTimer.current = window.setTimeout(() => setConfettiVisible(false), effectIntensity === "high" ? 6500 : 4500);
    }
  };
  return { confetti: { visible: confettiVisible, mode: confettiMode, effect: confettiEffect, pattern: confettiPattern }, triggerConfetti, clearConfetti };
}

/** The guarded haptic check: a pulse where the device has one, and a visible answer either way. */
export function labHaptic({ setLastAction, onToast, toastVariant, effectIntensity }: LabFeedback) {
  return () => {
    const vibrate = typeof navigator !== "undefined" ? navigator.vibrate : undefined;
    if (vibrate) {
      vibrate.call(navigator, effectIntensity === "high" ? [18, 28, 18] : [10, 20, 10]);
      setLastAction("Guarded haptic pulse requested.");
      onToast({ kind: "success", eyebrow: "Haptic check", title: "Pulse requested", message: "The device may have acknowledged the paperwork.", duration: 2400, variant: toastVariant });
    } else {
      setLastAction("This device does not expose haptic feedback.");
      onToast({ kind: "warning", eyebrow: "Haptic check", title: "No pulse available", message: "The interface still provides a visible and audible-safe fallback.", duration: 3000, variant: toastVariant });
    }
  };
}

/** The referee desk's log: the newest eight receipts, each numbered. */
export function useRefereeLog() {
  const [refereeEvents, setRefereeEvents] = useState<RefereeEvent[]>([
    { id: 1, label: "R01", title: "Match opened", detail: "The table has been cleared for legally questionable technique.", tone: "blue" },
    { id: 2, label: "R00", title: "Deck certified", detail: "Fifteen cards accepted. One sleeve remains suspicious.", tone: "brass" },
  ]);
  const eventSequence = useRef(3);
  const recordEvent = (title: string, detail: string, tone: RefereeEvent["tone"] = "blue") => {
    const id = eventSequence.current++;
    setRefereeEvents((current) => [{ id, label: `R${String(id).padStart(2, "0")}`, title, detail, tone }, ...current].slice(0, 8));
  };
  /** A cleared log that starts again at R01 with one receipt. */
  const restart = (title: string, detail: string, tone: RefereeEvent["tone"]) => {
    setRefereeEvents([]);
    eventSequence.current = 1;
    recordEvent(title, detail, tone);
  };
  return { refereeEvents, recordEvent, restart };
}

type TheaterParts = {
  feedback: LabFeedback;
  shake: { triggerScreenShake: (kind: ShakeKind) => void; nextImpactShake: (kind: ImpactKind) => { id: ShakeKind; label: string } };
  confetti: { triggerConfetti: (mode?: "round" | "win") => void; clearConfetti: () => void };
  referee: ReturnType<typeof useRefereeLog>;
};

/** The miniature, presentation-only round: an impact moves the HP and Focus, a played card makes one, a finish stamps it. */
export function useMatchTheater({ feedback, shake, confetti, referee }: TheaterParts) {
  const { setLastAction, onToast, toastVariant, reducedMotion } = feedback;
  const { triggerScreenShake, nextImpactShake } = shake;
  const { triggerConfetti, clearConfetti } = confetti;
  const { recordEvent } = referee;
  const [impact, setImpact] = useState<{ kind: ImpactKind; id: number } | null>(null);
  const [matchMode, setMatchMode] = useState<MatchMode>("duel");
  const [activeZone, setActiveZone] = useState("Center");
  const [playerHp, setPlayerHp] = useState(8);
  const [opponentHp, setOpponentHp] = useState(8);
  const [focus, setFocus] = useState(2);
  const [selectedCard, setSelectedCard] = useState(0);
  const [caseClosed, setCaseClosed] = useState(false);
  const impactTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(impactTimer.current), []);
  const triggerImpact = (kind: ImpactKind) => {
    const result = impactCopy(kind, activeZone);
    setImpact({ kind, id: Date.now() });
    window.clearTimeout(impactTimer.current);
    impactTimer.current = window.setTimeout(() => setImpact(null), reducedMotion ? 1600 : 1200);
    const shake = nextImpactShake(kind);
    triggerScreenShake(shake.id);
    if (kind === "hit") setOpponentHp((current) => Math.max(0, current - 1));
    if (kind === "block") setFocus((current) => Math.min(5, current + 1));
    if (kind === "combo") setOpponentHp((current) => Math.max(0, current - 2));
    if (kind === "boss") setPlayerHp((current) => Math.max(0, current - 1));
    setLastAction(`${result.word} ${result.title}. ${shake.label} rhythm.`);
    recordEvent(result.title, result.detail, result.tone);
    onToast({ kind: result.toast, eyebrow: "Match Theater", title: result.title, message: result.detail, duration: 3000, variant: toastVariant });
  };
  const finishMatch = () => {
    setCaseClosed(true);
    setLastAction("Case closed. The confetti cannon has been authorized.");
    recordEvent("Match closed", "The result was stamped before anyone could appeal.", "brass");
    triggerConfetti("win");
  };
  const resetMatch = () => {
    clearConfetti();
    setPlayerHp(8);
    setOpponentHp(8);
    setFocus(2);
    setCaseClosed(false);
    setSelectedCard(0);
    setActiveZone("Center");
    referee.restart("Match reopened", "The mat has been cleared. Please keep elbows inside the filing.", "blue");
  };
  const playTheaterCard = (index: number) => {
    setSelectedCard(index);
    const card = THEATER_CARDS[index];
    recordEvent(`${card.name} played`, `${card.type} card committed in the ${activeZone.toLowerCase()} zone.`, card.type === "Defense" ? "guard" : "action");
    if (card.type === "Defense") triggerImpact("block");
    else if (card.type === "Combo") triggerImpact("combo");
    else triggerImpact("hit");
  };
  return { impact, matchMode, setMatchMode, activeZone, setActiveZone, playerHp, opponentHp, focus, selectedCard, setSelectedCard, caseClosed, setCaseClosed, triggerImpact, finishMatch, resetMatch, playTheaterCard };
}

/** The lab's own modal, drawer and popover, their close buttons, and the keys they answer. */
export function useLabSheets() {
  const [activeModal, setActiveModal] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const modalCloseRef = useRef<HTMLButtonElement>(null);
  const drawerCloseRef = useRef<HTMLButtonElement>(null);
  useLabDialogKeys({ activeModal, drawerOpen, popoverOpen, setActiveModal, setDrawerOpen, setPopoverOpen }, modalCloseRef, drawerCloseRef);
  return { activeModal, setActiveModal, drawerOpen, setDrawerOpen, popoverOpen, setPopoverOpen, modalCloseRef, drawerCloseRef };
}

type DialogState = { activeModal: boolean; drawerOpen: boolean; popoverOpen: boolean; setActiveModal: (open: boolean) => void; setDrawerOpen: (open: boolean) => void; setPopoverOpen: (open: boolean) => void };

/** The lab's own modal, drawer and popover: Escape closes the top one, Tab stays inside a modal or drawer, the page holds still behind it. */
function useLabDialogKeys({ activeModal, drawerOpen, popoverOpen, setActiveModal, setDrawerOpen, setPopoverOpen }: DialogState, modalCloseRef: RefObject<HTMLButtonElement | null>, drawerCloseRef: RefObject<HTMLButtonElement | null>) {
  useEffect(() => {
    if (!activeModal && !drawerOpen && !popoverOpen) return;
    const dialogSelector = activeModal ? "[data-lab-modal]" : drawerOpen ? "[data-lab-drawer]" : "[data-lab-popover]";
    const focusables = () => Array.from(document.querySelectorAll<HTMLElement>(`${dialogSelector} button, ${dialogSelector} input, ${dialogSelector} select, ${dialogSelector} textarea, ${dialogSelector} [tabindex]:not([tabindex=\"-1\"])`)).filter((element) => !element.hasAttribute("disabled"));
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (activeModal) setActiveModal(false);
        else if (drawerOpen) setDrawerOpen(false);
        else setPopoverOpen(false);
        return;
      }
      if (event.key !== "Tab" || !activeModal && !drawerOpen) return;
      const items = focusables();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.body.style.overflow = activeModal || drawerOpen ? "hidden" : "";
    if (activeModal) modalCloseRef.current?.focus();
    if (drawerOpen) drawerCloseRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = "";
    };
  }, [activeModal, drawerOpen, popoverOpen]); // eslint-disable-line react-hooks/exhaustive-deps
}
