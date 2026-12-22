// One worker of the Story Auto floor check (check-auto-floor.mjs): it plays the chapter runs it is sent, on the real
// engine at the Story table, and posts each run's bouts back.
import { parentPort } from "node:worker_threads";
import { measureRun } from "./auto-floor.mjs";
import { measuredStoryEnv, storyBoutPlayer } from "./auto-floor-env.mjs";

const env = measuredStoryEnv();
const playBout = await storyBoutPlayer();
parentPort.on("message", (job) => parentPort.postMessage(measureRun(env, job, playBout)));
