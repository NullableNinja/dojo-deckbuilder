// Confetti when a campaign (a Ladder run or a Story arc) is finished; nothing when motion is reduced or effects are
// quiet.
import { lazy, Suspense } from "react";
import { cardMotionDisabled } from "../cards/card-motion";

const Confetti = lazy(() => import("./paper-confetti").then(({ CampaignConfetti }) => ({ default: CampaignConfetti })));

export function CampaignCelebration({ seed }: { seed: number }) {
  if (cardMotionDisabled() || document.documentElement.dataset.effectIntensity === "quiet") return null;
  return <Suspense fallback={null}><Confetti key={seed} seed={seed} /></Suspense>;
}
