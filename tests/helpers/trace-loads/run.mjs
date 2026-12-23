// Starts a CI check far enough to load everything it depends on, under tests/helpers/trace-loads/preload.mjs, so a path
// filter that decides whether the check plays can be tested against the files the check really loads
// (tests/build/ci-path-gates.test.mjs). Its worker threads are started too, each until its module has loaded.
//   TRACE_LOADS_FILE=out node --import ./tests/helpers/trace-loads/preload.mjs tests/helpers/trace-loads/run.mjs <check>
import { Worker } from "node:worker_threads";

/** Starts one worker module in a thread and resolves once it has loaded (its top-level awaits included). */
function loadWorker(url) {
  return new Promise((loaded, failed) => {
    const worker = new Worker(new URL("./worker-wrapper.mjs", import.meta.url), { workerData: url.href });
    worker.once("message", () => worker.terminate().then(loaded));
    worker.once("error", failed);
  });
}

const CHECKS = {
  async "auto-floors"() {
    await import("../../../scripts/story/check-auto-floor.mjs");
    const env = await import("../../../scripts/story/auto-floor-env.mjs");
    env.measuredStoryEnv(); env.liveArcs(); await env.storyBoutPlayer();
    await loadWorker(new URL("../../../scripts/story/auto-floor-worker.mjs", import.meta.url));
  },
  async "boss-bands"() {
    await import("../../../scripts/measure/boss-v3-bands.mjs");
    await import("../../../scripts/measure/boss-v3-sim.mjs");
    await loadWorker(new URL("../../../scripts/measure/boss-v3-band-worker.mjs", import.meta.url));
  },
};
const check = CHECKS[process.argv[2]];
if (!check) throw new Error(`trace-loads: no check named ${process.argv[2]} (${Object.keys(CHECKS).join(", ")})`);
await check();
process.exit(0);
