// useFx(): the live effect tier (app/ui/fx/fx-tier.ts) from the player's Motion and Impact intensity settings (the
// shell writes them on <html> as data-motion and data-effect-intensity) and the system's prefers-reduced-motion.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { fxFor, type EffectIntensity, type Fx } from "./fx-tier.ts";

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(listener: () => void) {
  const media = window.matchMedia(REDUCED_QUERY);
  const observer = new MutationObserver(listener);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-motion", "data-effect-intensity"] });
  media.addEventListener("change", listener);
  return () => { observer.disconnect(); media.removeEventListener("change", listener); };
}

/** "reduced|standard": one string, so useSyncExternalStore compares by value. */
function snapshot() {
  const root = document.documentElement.dataset;
  const reduced = root.motion === "reduced" || window.matchMedia(REDUCED_QUERY).matches;
  return `${reduced ? "reduced" : "full"}|${root.effectIntensity ?? "standard"}`;
}

export function useFx({ autopilot = false, fast = false }: { autopilot?: boolean; fast?: boolean } = {}): Fx {
  const live = useSyncExternalStore(subscribe, snapshot, () => "reduced|standard");
  return useMemo(() => {
    const [motion, intensity] = live.split("|");
    return fxFor({ reduced: motion === "reduced", intensity: (["quiet", "standard", "high"].includes(intensity) ? intensity : "standard") as EffectIntensity, autopilot, fast });
  }, [live, autopilot, fast]);
}

/** A key that changes only after `value` changes once mounted: the first render (opening a page) slams nothing. */
export function useLandingKey(value: string | number | null | undefined): string | null {
  const first = useRef(value);
  const [count, setCount] = useState(0);
  useEffect(() => { if (value !== first.current && value != null) { first.current = value; setCount((n) => n + 1); } }, [value]);
  return count ? `${value}:${count}` : null;
}
