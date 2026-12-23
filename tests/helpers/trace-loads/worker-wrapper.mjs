// Loads one worker module in its thread for tests/helpers/trace-loads/run.mjs, then says so: the module's top-level
// awaits (its data loads) are done, so every file it depends on has been traced.
import { parentPort, workerData } from "node:worker_threads";

await import(workerData);
parentPort.postMessage("loaded");
