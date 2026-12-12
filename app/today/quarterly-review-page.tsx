// The Quarterly Review (#review): the weekly boss on its own page in the Today hub, beside the Daily Bout and the
// Job Board. The panel (app/today/quarterly-review-panel.tsx) holds this week's Manager, milestones and attempts.
import { QuarterlyReview } from "./quarterly-review-panel";

export default function QuarterlyReviewPage() {
  return <main className="page-shell shell review-page" aria-labelledby="review-title">
    <QuarterlyReview />
  </main>;
}
