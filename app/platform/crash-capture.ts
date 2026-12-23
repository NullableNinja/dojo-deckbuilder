// The crash listener that lives in the shell (docs/decisions/crash/crash-reports.md): it only notices an unhandled
// error and hands it to the reporter (app/platform/crash-reporter.ts), which downloads on the first crash, so a page
// that never crashes never pays for it. A signed-out player's crash never loads it. Nothing here may throw.
import { cloudConfig } from "./cloud-config.ts";
import type { CrashSource } from "./crash-payload.ts";
import { saveKey, saveStorage } from "./save-store.ts";
import { softFailure } from "./soft-failure.ts";

const production = () => Boolean((import.meta as ImportMeta & { env?: { PROD?: boolean } }).env?.PROD);
/** Whether this build can send reports at all: a production website build with cloud settings. */
const buildSends = Boolean(cloudConfig) && production();

/** A kept cloud-save session: the player chose the cloud (the same check as app/platform/cloud-runtime.ts). */
function signedIn() {
  try { return saveStorage.getItem(saveKey("cloud-session-v1")) !== null; } catch (error) { softFailure("crash-report-signed-in", error); return false; }
}

/**
 * Whether a report may leave this device now. Only a signed-in player's: "Nothing leaves this device until you sign
 * in" stays true. Signed out, a crash still shows the memo and nothing is sent, counted or kept.
 */
export const crashReportsLeaveDevice = () => buildSends && signedIn();

/** Hand one crash to the reporter. A reporter that cannot load (offline, a stale build) is named, never thrown. */
export function reportCrash(source: CrashSource, error: unknown) {
  if (!crashReportsLeaveDevice()) return;
  import("./crash-reporter.ts")
    .then((reporter) => { reporter.reportCrash(source, error); })
    .catch((loadError: unknown) => softFailure("crash-report-load", loadError));
}

/** Listen for errors nothing else caught. Called once, from the entry (src/main.tsx), before the app mounts. */
export function installCrashCapture(target: Pick<Window, "addEventListener"> = window) {
  target.addEventListener("error", (event) => {
    // A failed <img> or <script> load also fires "error" here, with no error object: not a crash.
    if (typeof ErrorEvent === "function" && event instanceof ErrorEvent) reportCrash("error", event.error ?? event.message);
  });
  target.addEventListener("unhandledrejection", (event) => { reportCrash("rejection", event.reason); });
}
