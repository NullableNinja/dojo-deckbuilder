// A first-visit hero card (content/hero-cards.json, Overhaul v2): a paper card that says what a mode is and offers
// its first step, shown once until the player takes the step or sets it aside. Presentation only.
import { useRef, type ReactNode } from "react";
import { useShellHold } from "../shell/shell-busy-hooks";
import { landFocus } from "./focus-landing";
import "./hero-card.css";

export function HeroCard({ id, title, body, action, onAction, onDismiss, children }: { id: string; title: string; body: string; action: string; onAction: () => void; onDismiss: () => void; children?: ReactNode }) {
  // While the card is up it is the page's introduction: cosmetic news waits (app/shell/shell-busy.ts toastWaits).
  useShellHold("intro");
  const card = useRef<HTMLElement>(null);
  // "Not now" takes the card, and the focused button with it: focus goes to the page's heading, never to <body> (A11Y-D26).
  const notNow = () => {
    const heading = card.current?.closest(".view-stage")?.querySelector<HTMLElement>("h1") ?? null;
    onDismiss();
    window.requestAnimationFrame(() => { if (heading && !heading.hasAttribute("tabindex")) heading.tabIndex = -1; landFocus(heading?.isConnected ? heading : null); });
  };
  return <section className="hero-card" ref={card} aria-labelledby={`${id}-title`}>
    <span className="eyebrow">First visit</span>
    <h2 id={`${id}-title`}>{title}</h2>
    <p>{body}</p>
    {children}
    <div className="hero-card__actions action-pair">
      <button type="button" className="button primary" onClick={onAction}>{action}</button>
      <button type="button" className="button ghost" onClick={notNow}>Not now</button>
    </div>
  </section>;
}
