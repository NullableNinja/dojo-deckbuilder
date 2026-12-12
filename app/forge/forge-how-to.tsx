// The Card Forge's how-to (content/tours/forge-first-card.json) on the Forge page: the run (started by Show me how, the
// first-visit offer or Settings → Guided tours), the Forge's facts for it (app/learn/tour/forge-tour-facts.ts) and the
// spotlight overlay. The guide's portrait is the fighter the tour file names for this run; the guides take turns, one
// per run, as data (owner answer 4, Dec 11). Presentation only: the tour points and waits, the Forge does the work.
import { useEffect, useState } from "react";
import { fighterIllustrationUrl } from "../cards/card-art";
import { prefersReducedMotion } from "../ui/paper-toast-context";
import { forgeTourFacts, type ForgeTourView } from "../learn/tour/forge-tour-facts.ts";
import { SpotlightTour } from "../learn/tour/spotlight-overlay";
import { startTour, tourEntry } from "../learn/tour/tour-progress.ts";
import type { Tour } from "../learn/tour/tour-script.ts";
import { useTour, type TourControls } from "../learn/tour/use-tour.ts";

/** Whether one of the page's sheets (the card big, Why this price?, a pose, a game word) is open: the tour waits for it. */
function useSheetOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const update = () => setOpen(Boolean(document.querySelector(".modal-backdrop")));
    const observer = new MutationObserver(update);
    observer.observe(document.body, { childList: true });
    update();
    return () => observer.disconnect();
  }, []);
  return open;
}

type ForgeHowTo = {
  controls: TourControls;
  /** The builder's One page layout as shown: put aside while the how-to runs, which walks the steps one at a time. */
  onePage: boolean;
  /** Start a fresh run from the first step, here and now. */
  start: () => void;
};

/** `view.onePage` is the player's layout setting; the facts read the layout as shown. */
export function useForgeHowTo(tour: Tour, view: ForgeTourView): ForgeHowTo {
  const [run, setRun] = useState(() => tourEntry(tour.id)?.runs ?? 0);
  const controls = useTour({ tour, active: true, run, facts: (running) => forgeTourFacts({ ...view, onePage: view.onePage && !running }), done: false });
  return { controls, onePage: view.onePage && !controls.running, start: () => setRun(startTour(tour)) };
}

export function ForgeHowToOverlay({ tour, howTo }: { tour: Tour; howTo: ForgeHowTo }) {
  const { controls } = howTo;
  const sheetOpen = useSheetOpen();
  const art = fighterIllustrationUrl({ name: controls.guide.art ?? controls.guide.name, catalogId: "" });
  return <SpotlightTour view={controls.view} title={tour.title} guide={{ name: controls.guide.name, art }} hold={sheetOpen} still={prefersReducedMotion()} chipPlace="bottom"
    onNext={controls.next} onPause={controls.pause} onResume={controls.resume} onSkip={controls.skip} onFinish={controls.finish}
    returnFocus={() => document.querySelector<HTMLElement>("#forge-builder-title, #forge-card-title, #forge-title")} />;
}
