// The crash listener that lives in the shell (docs/decisions/crash/crash-reports.md): it only notices an unhandled
// error and hands it to the reporter (app/platform/crash-reporter.ts), which downloads on the first crash, so a page
// that never crashes never pays for it. Nothing here may throw.
import { cloudConfig } from "./cloud-config.ts";
import type { CrashSource } from "./crash-payload.ts";
import { softFailure } from "./soft-failure.ts";

const production = () => Boolean((import.meta as ImportMeta & { env?: { PROD?: boolean } }).env?.PROD);
/** Whether this build sends reports at all (the crash memo says so only when it does). */
export const crashReportsLeaveDevice = Boolean(cloudConfig) && production();

/** Hand one crash to the reporter. A reporter that cannot load (offline, a stale build) is named, never thrown. */
export function reportCrash(source: CrashSource, error: unknown) {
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
