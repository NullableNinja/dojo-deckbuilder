// The Quarterly Review (#review): the weekly boss on its own page in the Today hub, beside the Daily Bout and the
// Job Board. The panel (app/today/quarterly-review-panel.tsx) holds this week's Manager, milestones and attempts.
// On a phone held upright it is one screen (APP-FEEL): the panel scrolls in its body, and Start, with what it costs and
// what it pays next, is the action row (a host the panel portals into; wider screens keep it in the panel).
import { useState } from "react";
import { PfScreen, usePfScreen } from "../ui/pf-screen";
import { QuarterlyReview } from "./quarterly-review-panel";
import "./quarterly-review-phone.css";

export default function QuarterlyReviewPage() {
  const screen = usePfScreen();
  const [actionRow, setActionRow] = useState<HTMLDivElement | null>(null);
  return <main className={`page-shell shell review-page${screen ? " is-screen" : ""}`} aria-labelledby="review-title">
    <PfScreen action={screen ? <div ref={setActionRow} className="qr-actions qr-screen-action" /> : undefined}>
      <QuarterlyReview actionRow={screen ? actionRow : null} />
    </PfScreen>
  </main>;
}
