// The Design Lab's overlays (app/labs/design-lab.tsx, the internal #lab page): the impact word and the confetti, drawn over
// the page in its own top-level layer, and the live modal and drawer it tests its interactive messages with.
import { type CSSProperties, type RefObject } from "react";
import { createPortal } from "react-dom";
import type { ToastInput } from "../ui/paper-toast-context";
import { CONFETTI_EFFECTS, IMPACT_WORDS, type ConfettiEffect, type ImpactKind } from "./lab-model.ts";

/** An impact's word over the page (a preview, read once by a screen reader). */
export function ImpactOverlay({ impact }: { impact: { kind: ImpactKind } }) {
  return typeof document !== "undefined" ? createPortal(<div className={`lab-impact-overlay lab-impact-overlay--${impact.kind}`} role="status" aria-live="polite" aria-label={`${IMPACT_WORDS[impact.kind]} impact preview`}><strong>{IMPACT_WORDS[impact.kind]}</strong><span>{impact.kind === "block" ? "BLOCK CONFIRMED" : impact.kind === "combo" ? "COMBO WITNESSED" : impact.kind === "boss" ? "PHASE CHANGE" : "DIRECT HIT"}</span></div>, document.body) : null;
}

type Confetti = { mode: "round" | "win"; effect: ConfettiEffect; pattern: number };

/** The confetti preview: its effect, the picked look, and how much of it the intensity setting throws. */
export function ConfettiOverlay({ confetti, look, reducedMotion, effectIntensity }: { confetti: Confetti; look: number; reducedMotion: boolean; effectIntensity: string }) {
  return typeof document !== "undefined" ? createPortal(<div className={`lab-confetti-layer lab-confetti-layer--${confetti.effect} lab-confetti-layer--${look} lab-confetti-layer--pattern-${confetti.pattern}${confetti.mode === "win" ? " lab-confetti-layer--win" : ""}${reducedMotion ? " lab-confetti-layer--reduced" : ""}`} role="status" aria-live="polite" aria-label={confetti.mode === "win" ? "Victory confetti celebration" : `${CONFETTI_EFFECTS.find((effect) => effect.id === confetti.effect)?.label ?? "Confetti"} celebration preview`}>{confetti.effect === "cannon" && <div className="lab-confetti-cannon-mouth" aria-hidden="true" />}<strong>{confetti.mode === "win" ? "VICTORY FILED" : "ROUND CLEARED"}</strong>{Array.from({ length: effectIntensity === "high" ? 42 : 28 }, (_, index) => <i key={`${confetti.effect}-${confetti.pattern}-${index}`} style={{ "--left": `${(index * 37 + confetti.pattern * 11) % 96}%`, "--x": `${-46 + ((index * (13 + confetti.pattern * 4)) % 92)}vw`, "--y": `${12 + ((index * (19 + confetti.pattern * 5)) % 78)}vh`, "--drift": `${-14 + ((index * (17 + confetti.pattern * 3)) % 28)}vw`, "--r": `${(index * (47 + confetti.pattern * 23)) % 240}deg`, "--delay": `${index * 18}ms`, "--duration": `${1.7 + ((index + confetti.pattern) % 6) * .18}s` } as unknown as CSSProperties} />)}</div>, document.body) : null;
}

type LabSheet = { look: number; closeRef: RefObject<HTMLButtonElement | null>; onClose: () => void };

/** The live interactive message: a question with two answers, each confirmed by a toast. */
export function LabModal({ look, closeRef, onClose, onAnswer }: LabSheet & { onAnswer: (kind: ToastInput["kind"], title: string, message: string) => void }) {
  return <div className={`lab-modal-overlay lab-modal-overlay--${look}`} role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><section className="lab-live-modal" data-lab-modal role="dialog" aria-modal="true" aria-labelledby="lab-live-modal-title"><button ref={closeRef} className="modal-close" type="button" onClick={onClose} aria-label="Close interactive message">×</button><span className="eyebrow">Design Lab / live message</span><h2 id="lab-live-modal-title">The mat requests a decision.</h2><p className="modal-lede">This is the interactive message surface. It should be clear enough for a first-time player, dramatic enough for a fight, and short enough that nobody starts a second game while reading it.</p><div className="lab-live-choice"><span>Question</span><strong>Do you spend 2 Focus to keep the filing open?</strong></div><div className="revision-actions"><button className="button primary" type="button" onClick={() => { onClose(); onAnswer("success", "Choice accepted", "Two Focus spent. The paperwork continues."); }}>Approve & continue</button><button className="button ghost" type="button" onClick={() => { onClose(); onAnswer("warning", "Choice declined", "The filing was closed with dignity."); }}>Decline</button></div></section></div>;
}

/** The side drawer: a secondary surface beside the board, with one action and a close. */
export function LabDrawer({ look, closeRef, onClose, onAccept }: LabSheet & { onAccept: () => void }) {
  return <><button className="lab-drawer-scrim" type="button" onClick={onClose} aria-label="Close lab drawer" /><aside className={`lab-drawer lab-drawer--${look}`} data-lab-drawer role="dialog" aria-modal="true" aria-label="Design lab drawer"><div><span className="eyebrow">Drawer variant 0{look}</span><h2>Side filing</h2><p>A drawer is useful when the mat needs a secondary surface without abandoning the current board state.</p></div><button className="button primary" type="button" onClick={() => { onClose(); onAccept(); }}>Accept drawer action</button><button ref={closeRef} className="button ghost" type="button" onClick={onClose}>Close drawer</button></aside></>;
}
