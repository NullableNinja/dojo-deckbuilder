// A place one component offers on screen and another renders into (createPortal): the Story dock offers places for
// the "While you were out" slip (app/career/away-slot.tsx) and for Stop autopilot on a phone (app/story/story-stopbar.tsx).
// The place is registered while it is on screen, so a component reading it renders nowhere when no page offers one.
import { useSyncExternalStore } from "react";

export type PortalSlot = {
  /** The element on offer now, or null. */
  useSlot: () => HTMLElement | null;
  /** Offers `element` (from an effect); the returned cleanup withdraws it, unless another place took over since. */
  offer: (element: HTMLElement | null) => () => void;
};

export function portalSlot(): PortalSlot {
  let slot: HTMLElement | null = null;
  const listeners = new Set<() => void>();
  const set = (element: HTMLElement | null) => { slot = element; for (const listener of listeners) listener(); };
  const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
  return {
    useSlot: () => useSyncExternalStore(subscribe, () => slot, () => null),
    offer: (element) => { set(element); return () => { if (slot === element) set(null); }; },
  };
}
