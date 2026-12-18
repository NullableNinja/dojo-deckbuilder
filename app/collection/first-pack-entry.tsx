// A way into a new career's first pack from outside Orientation's result (content/packs.json boosterRules.firstPack):
// Home's pack chip and the Collection's early gate. Light on purpose: it only asks whether the pack is on offer (past
// Orientation Day, app/collection/first-pack-offer.ts) and loads the opener and its ceremony on the tap, prefetching
// them while the offer stands, so a screen's first paint carries none of the ceremony.
import { lazy, Suspense, useEffect, useState } from "react";
import { useCareer } from "../career/use-career";
import { needsOrientation } from "../learn/orientation-launch";
import { softFailure } from "../platform/soft-failure";
import { firstPackOfferFor } from "./first-pack-offer";

const FirstPackOpener = lazy(() => import("./first-pack").then((module) => ({ default: module.FirstPackOpener })));

/** Whether the first pack is on offer here, the tap that opens it, and the opener to render while it is open. */
export function useFirstPackEntry(returnFocus: () => HTMLElement | null) {
  const offered = Boolean(firstPackOfferFor(useCareer(), { oriented: !needsOrientation() }));
  const [opening, setOpening] = useState(false);
  useEffect(() => { if (offered) import("./first-pack").catch((error) => softFailure("first-pack-prefetch", error)); }, [offered]);
  return {
    offered,
    open: () => setOpening(true),
    opener: opening ? <Suspense fallback={null}><FirstPackOpener returnFocus={returnFocus} onClosed={() => setOpening(false)} /></Suspense> : null,
  };
}
