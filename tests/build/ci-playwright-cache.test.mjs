// Every job that drives a browser installs Playwright and Chromium through one action (.github/actions/playwright,
// decision B42), which keeps Chromium and the .deb files of its system packages in a cache keyed on the Playwright
// version and the runner image. A slow Ubuntu mirror then costs a run only when the image or the version changes.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(path, "utf8");
const workflows = readdirSync(".github/workflows").filter((name) => /\.ya?ml$/.test(name)).map((name) => ({ name, text: read(`.github/workflows/${name}`) }));
const ACTION = read(".github/actions/playwright/action.yml");
const SCRIPT = read(".github/actions/playwright/install-chromium.sh");

test("no workflow installs Playwright or Chromium itself: each browser job uses the shared action", () => {
  for (const { name, text } of workflows) {
    assert.doesNotMatch(text, /playwright install|playwright@\d/, `${name} installs through .github/actions/playwright`);
  }
  const users = workflows.filter(({ text }) => /uses: \.\/\.github\/actions\/playwright/.test(text)).map(({ name }) => name).sort();
  assert.deepEqual(users, ["auto-soak.yml", "ci.yml", "mobile-performance.yml"]);
});

test("the cache is keyed on the Playwright version and the runner image, and holds Chromium and its packages", () => {
  const version = ACTION.match(/playwright@(\d+\.\d+\.\d+)/)?.[1];
  assert.ok(version, "the action pins one Playwright version");
  assert.match(ACTION, new RegExp(`key: playwright-${version.replaceAll(".", "\\.")}-chromium-\\$\\{\\{ runner\\.os \\}\\}-\\$\\{\\{ runner\\.arch \\}\\}-\\$\\{\\{ steps\\.image\\.outputs\\.id \\}\\}`));
  // The image's name and version are runner-process variables, which the env context does not hold: a shell reads them.
  assert.match(ACTION, /id: image\n\s+shell: bash\n\s+run: echo "id=\$\{ImageOS:-unknown-image\}-\$\{ImageVersion:-unknown-version\}" >> "\$GITHUB_OUTPUT"/);
  assert.doesNotMatch(ACTION, /env\.Image/);
  assert.match(ACTION, /~\/\.cache\/ms-playwright/);
  assert.match(ACTION, /~\/\.cache\/playwright-debs/);
});

test("the install takes the kept packages first, falls back to apt (keeping its downloads), and fails if any are still missing", () => {
  const dpkg = SCRIPT.indexOf('sudo dpkg -i "$DEBS"/*.deb');
  const apt = SCRIPT.indexOf("sudo apt-get install -y --no-install-recommends -o APT::Keep-Downloaded-Packages=true");
  assert.ok(dpkg > 0 && apt > dpkg, "dpkg from the cache before apt");
  assert.match(SCRIPT, /playwright install-deps --dry-run chromium/, "Playwright itself says what is missing");
  assert.match(SCRIPT, /still missing[^\n]*\n?[^\n]*exit 1/, "a run never starts without Chromium's packages");
  assert.match(SCRIPT, /^set -euo pipefail$/m);
  // A failed check (Playwright's apt simulation erroring) is a failure, never an empty list of missing packages.
  const missing = SCRIPT.slice(SCRIPT.indexOf("missing() {"), SCRIPT.indexOf("\n}\n", SCRIPT.indexOf("missing() {")));
  assert.match(missing, /\[ "\$code" -eq 1 \] && grep -q '\^Missing system dependencies'/);
  assert.match(missing, /return 1$/m);
});
