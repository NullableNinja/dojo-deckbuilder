// The last guard: a render fault that escaped every page guard (app/shell/page-guard.tsx) would unmount the whole app
// and leave a blank page. This boundary sends the crash report (app/platform/crash-capture.ts) and shows a paper memo
// with a Reload action instead. It is in the shell on purpose, not a lazy chunk: when the app has crashed, a download
// may be the very thing that failed.
import { Component, useEffect, useRef, type ReactNode } from "react";
import { crashReportsLeaveDevice, reportCrash } from "../platform/crash-capture.ts";

export class CrashBoundary extends Component<{ children: ReactNode }, { crashed: boolean }> {
  state = { crashed: false };
  static getDerivedStateFromError() { return { crashed: true }; }
  componentDidCatch(error: unknown) { reportCrash("render", error); }
  render() { return this.state.crashed ? <CrashNotice /> : this.props.children; }
}

/** The memo is an alert, and focus moves to Reload: the page that held focus is gone, and Reload is the one way on. */
export function CrashNotice() {
  const reload = useRef<HTMLButtonElement>(null);
  useEffect(() => { reload.current?.focus(); }, []);
  return <main className="crash-notice">
    <section className="crash-notice-memo paper-stack" role="alert" aria-labelledby="crash-notice-title">
      <p className="eyebrow">Department memo</p>
      <h1 id="crash-notice-title">The game hit a snag</h1>
      <p>Something went wrong and this page stopped. Your career and saved settings are safe on this device.
        {crashReportsLeaveDevice() ? " A short note about the error, with no account or save details, was filed so it can be fixed." : ""}</p>
      <div className="load-failure-actions"><button ref={reload} type="button" className="button primary" onClick={() => window.location.reload()}>Reload</button></div>
    </section>
  </main>;
}
