// The sparring reports' worker: plays reports off the main thread (app/career/away-sim.ts) and posts each one's facts as it
// finishes, so the "While you were out" slip fills in report by report. The slip starts a few of these at once on a
// phone with cores to spare, each with its own share of the sheet, and terminates them if the page goes away.
import { playReport, type ReportSpec } from "./away-sim";

type Request = { specs: ReportSpec[]; saved?: boolean };

self.onmessage = (event: MessageEvent<Request>) => {
  const { specs, saved = false } = event.data;
  for (const spec of specs) {
    try {
      const report = playReport(spec);
      self.postMessage({ type: "report", facts: report.facts, ...(saved ? { saved: report.saved } : {}) });
    } catch (error) {
      self.postMessage({ type: "skipped", n: spec.n, message: error instanceof Error ? error.message : String(error) });
    }
  }
  self.postMessage({ type: "done" });
};
