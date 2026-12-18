// A first-visit hero card (content/hero-cards.json, Overhaul v2): a paper card that says what a mode is and offers
// its first step, shown once until the player takes the step or sets it aside. Presentation only.
import type { ReactNode } from "react";
import { useShellHold } from "../shell/shell-busy-hooks";
import "./hero-card.css";

export function HeroCard({ id, title, body, action, onAction, onDismiss, children }: { id: string; title: string; body: string; action: string; onAction: () => void; onDismiss: () => void; children?: ReactNode }) {
  // While the card is up it is the page's introduction: cosmetic news waits (app/shell/shell-busy.ts toastWaits).
  useShellHold("intro");
  return <section className="hero-card" aria-labelledby={`${id}-title`}>
    <span className="eyebrow">First visit</span>
    <h2 id={`${id}-title`}>{title}</h2>
    <p>{body}</p>
    {children}
    <div className="hero-card__actions action-pair">
      <button type="button" className="button primary" onClick={onAction}>{action}</button>
      <button type="button" className="button ghost" onClick={onDismiss}>Not now</button>
    </div>
  </section>;
}
