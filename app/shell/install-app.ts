// "Install the app" in the Field Agent menu. Chrome and Edge offer an install prompt (beforeinstallprompt), which this
// module keeps until the player asks; iPhone and iPad Safari have no prompt, so the menu explains Share, then Add to
// Home Screen.
import { useSyncExternalStore } from "react";

type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
type InstallOffer = "prompt" | "ios" | "installed" | null;

let deferred: InstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const notify = () => { for (const listener of listeners) listener(); };

const standalone = () => typeof window !== "undefined"
  && (window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
const appleTouchDevice = () => typeof navigator !== "undefined" && /iPhone|iPad|iPod/.test(navigator.userAgent);

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => { event.preventDefault(); deferred = event as InstallPromptEvent; notify(); });
  window.addEventListener("appinstalled", () => { deferred = null; installed = true; notify(); });
}

function offer(): InstallOffer {
  if (installed || standalone()) return "installed";
  if (deferred) return "prompt";
  return appleTouchDevice() ? "ios" : null;
}

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const useInstallOffer = () => useSyncExternalStore(subscribe, offer, () => null);

/** Show the browser's install prompt. Resolves true when the player accepted. */
export async function promptInstall() {
  const event = deferred;
  if (!event) return false;
  deferred = null;
  notify();
  await event.prompt();
  return (await event.userChoice).outcome === "accepted";
}
