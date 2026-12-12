// How each guided tour starts from Settings → Play → Guided tours ("Show me again"). The Settings list itself comes from
// the tour files (app/learn/tour/tours.ts); a tour without a starter here has no "Show me again" button.
import { launchOrientation } from "../orientation-launch.ts";
import { navigate } from "../../shell/routing";
import { startTour } from "./tour-progress.ts";
import { tourById } from "./tours.ts";

/** A tour that runs on one page of the site: it starts from its first step there (the Forge's home for the Forge's). */
const onPage = (id: string, page: () => void) => () => {
  const tour = tourById(id);
  if (!tour) return;
  startTour(tour);
  page();
};

export const TOUR_STARTERS: Record<string, () => void> = {
  // The first match is Orientation Day: a fresh seeded match with the tour from its first step.
  "first-match": launchOrientation,
  // The Forge's how-to starts on the Forge's home, at "Start my first card".
  "forge-first-card": onPage("forge-first-card", () => navigate({ page: "forge" })),
};

/** The mode a tour runs in, so Settings offers it only once that mode is open (app/play/mode-unlocks.ts); none: always. */
export const TOUR_MODES: Record<string, string> = {
  "forge-first-card": "forge",
};
