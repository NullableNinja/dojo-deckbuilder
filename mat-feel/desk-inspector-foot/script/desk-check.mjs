// Serves a dist on a random port and runs a worktree's desk-market check against it:
//   node desk-check.mjs <check-worktree> <dist>
import { resolve } from "node:path";
const [WT, dist] = process.argv.slice(2);
const { serveDist, loadPlaywright } = await import(`${WT}/scripts/measure/perf-audit.mjs`);
const { checkDeskMarket } = await import(`${WT}/scripts/check/desk-market.mjs`);
const server = await serveDist(resolve(dist));
const { chromium } = loadPlaywright();
const browser = await chromium.launch();
const failures = [];
const measured = await checkDeskMarket(browser, `${server.origin}${server.base}`, failures).finally(() => browser.close());
server.close();
console.log(failures.join("\n"));
console.log(`${measured} cards measured, ${failures.length} problems`);
