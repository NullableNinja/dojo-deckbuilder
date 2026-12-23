// One worker of the Job Board floor check (check-job-floor.mjs): it plays the contract bouts it is sent and posts each
// result back. A job may carry a `contract` to play in place of the board's own (a retune being tried).
import { parentPort } from "node:worker_threads";
import { playContractBout } from "./job-floor-bout.mjs";

parentPort.on("message", ({ contract, ...job }) => parentPort.postMessage(playContractBout(job, contract)));
