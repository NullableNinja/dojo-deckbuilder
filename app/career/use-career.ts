// React binding for the career store: re-renders when the career changes (here or in another tab).
import { useSyncExternalStore } from "react";
import { careerStore, type CareerSnapshot } from "./career";

// The payroll slip files its match while it first renders; React must not be told about that change in the
// middle of a render, so subscribers hear about it a microtask later (the store itself stays synchronous).
const subscribeDeferred = (listener: () => void) => careerStore.subscribe(() => queueMicrotask(listener));

export function useCareer(): CareerSnapshot {
  return useSyncExternalStore(subscribeDeferred, careerStore.get, careerStore.get);
}
