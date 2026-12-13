// Paper toasts are owned by the app shell; pages raise them through this context.
import { createContext, useContext } from "react";

export type ToastKind = "note" | "success" | "warning" | "stamp" | "critical";
/**
 * `group`: a new toast replaces any earlier one of the same group (a page that wants one toast of its own at a time).
 * `action`: one button on the toast (Undo, Export); pressing it runs `onAct` and dismisses the toast. A page that
 * offers an action this way also offers it on the page itself: a toast is never the only way to it.
 * `cosmetic`: news that can wait (a new look, not a result): the shell holds it while a match owns the screen.
 */
export type ToastInput = { kind?: ToastKind; cosmetic?: boolean; eyebrow?: string; title: string; message?: string; duration?: number; variant?: number; group?: string; action?: { label: string; onAct: () => void } };

export const ToastContext = createContext<(toast: ToastInput) => void>(() => undefined);
export const usePaperToast = () => useContext(ToastContext);

export const prefersReducedMotion = () => typeof window !== "undefined"
  && (document.documentElement.dataset.motion === "reduced" || window.matchMedia("(prefers-reduced-motion: reduce)").matches);
export const paperScrollBehavior = (): ScrollBehavior => prefersReducedMotion() ? "auto" : "smooth";
