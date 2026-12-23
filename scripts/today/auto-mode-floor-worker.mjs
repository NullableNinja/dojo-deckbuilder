// One worker of the Auto mode floor check (check-auto-mode-floor.mjs): it plays the bouts it is sent and posts each
// result back.
import { parentPort } from "node:worker_threads";
import { playFloorBout } from "./auto-mode-floor-bout.mjs";

parentPort.on("message", (job) => parentPort.postMessage(playFloorBout(job)));
