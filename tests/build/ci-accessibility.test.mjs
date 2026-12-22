// CI runs the axe accessibility check (scripts/probes/a11y-axe.mjs, docs/qa/accessibility-2026-12.md) on every pull
// request and push, and the Pages deploy waits for it, so a contrast or keyboard regression fails like a health rise.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const scripts = JSON.parse(read("package.json")).scripts;
const workflow = read(".github/workflows/deploy-pages.yml");

/** One job's block: from its "  name:" line to the next top-level job. */
function job(name) {
  const start = workflow.indexOf(`\n  ${name}:\n`);
  assert.ok(start >= 0, `the workflow has a ${name} job`);
  const next = workflow.slice(start + 1).search(/\n {2}[\w-]+:\n/);
  return next < 0 ? workflow.slice(start) : workflow.slice(start, start + 1 + next);
}

test("npm run a11y:check is the axe probe and fails the run on serious or critical findings", () => {
  assert.equal(scripts["a11y:check"], "node scripts/probes/a11y-axe.mjs");
  const probe = read("scripts/probes/a11y-axe.mjs");
  assert.match(probe, /const FAILING = new Set\(\["serious", "critical"\]\);/);
  assert.match(probe, /if \(failing\) process\.exit\(1\);/);
});

test("npm run a11y:check also checks that card names are read once, as the plain name, in the same browser", () => {
  const probe = read("scripts/probes/a11y-axe.mjs");
  assert.match(probe, /import \{ checkCardNames \} from "\.\.\/check\/card-name-a11y-check\.mjs";/);
  assert.match(probe, /if \(!opts\.only\) failing \+= await checkCardNames\(browser, origin\);/, "a full run counts its findings as failing");
  // Each band card-face.css shows another copy of a name in (under 90 px; 101 to 139 px) is read at a width inside it.
  assert.match(read("scripts/check/card-name-a11y-check.mjs"), /const FORCED_WIDTHS = \[82, 117\];/);
});

test("CI builds the site and runs the accessibility check", () => {
  const steps = job("accessibility");
  assert.match(steps, /playwright install --with-deps chromium/);
  assert.match(steps, /run: npx --no-install vite build/);
  assert.match(steps, /run: npm run a11y:check/);
  assert.doesNotMatch(steps, /continue-on-error/, "a finding fails the job");
});

test("the Pages deploy waits for the accessibility check", () => {
  const needs = job("deploy").match(/needs: \[([^\]]*)\]/)?.[1].split(",").map((name) => name.trim()) ?? [];
  // The deploy waits for verify and the accessibility check (and any other gate, e.g. shell-check since #235).
  assert.ok(needs.includes("verify") && needs.includes("accessibility"), `deploy needs: ${needs.join(", ")}`);
});

test("CI runs the probe at the smallest and widest house sizes (360 and 1440), and others on request", () => {
  const probe = read("scripts/probes/a11y-axe.mjs");
  for (const [key, width] of [["phone-360", 360], ["desktop-1440", 1440], ["tablet", 820]]) assert.match(probe, new RegExp(`"?${key}"?: \\{ viewport: \\{ width: ${width},`));
  assert.match(probe, /const DEFAULT_SIZES = \["phone-360", "desktop-1440"\];/);
  assert.match(probe, /--sizes/);
  assert.doesNotMatch(job("accessibility"), /--sizes/, "CI runs the default sizes");
});

test("the probe audits the Pack Counter (redesigned as a phone game screen in #186)", () => {
  assert.match(read("scripts/probes/a11y-axe.mjs"), /\{ key: "packs", hash: "#collection\/packs", ready: "h1, h2" \}/);
});
