// The sparring report's worker: plays the study off the main thread (app/forge/forge-sparring.ts) and posts its progress,
// then the report. The page loads it only when the player asks for a report, and terminates it to cancel.
import { runSparring, type SparringSpec } from "./forge-sparring";

type Request = { spec: SparringSpec; pairs: number };

self.onmessage = (event: MessageEvent<Request>) => {
  const { spec, pairs } = event.data;
  try {
    const report = runSparring(spec, pairs, (done, total) => self.postMessage({ type: "progress", done, total }));
    self.postMessage({ type: "done", report });
  } catch (error) {
    self.postMessage({ type: "failed", message: error instanceof Error ? error.message : String(error) });
  }
};
