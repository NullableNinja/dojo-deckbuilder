// Mutation sweep 2 (docs/decisions/test-integrity-mutation-sweep-2.md): the Internal Audit's own notice path
// (app/platform/internal-audit.ts showNotice), which the other audit tests replace with a watcher. Outside a browser a
// report shows nothing and records no failure; in a browser the rule's toast reaches the page's toast event.
import test from "node:test";
import assert from "node:assert/strict";
import { PAPER_FU_TOAST_EVENT } from "../../app/platform/paper-fu-events.ts";
import { softFailureCounts } from "../../app/platform/soft-failure.ts";

/** A copy of the module of its own, so its notice path is the real one (no watcher installed). */
const freshAudit = (tag) => import(`../../app/platform/internal-audit.ts?${tag}`);
/** Lets the notice's lazy copy load and its promise chain settle. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 200));
// A rule whose notice names no title, so showing it touches no save.
const RULE = "audit-ledger-mismatch";

test("outside a browser a report shows nothing and records no failure", async () => {
  assert.equal(typeof globalThis.window, "undefined", "this test runs without a page");
  const { reportAudit } = await freshAudit("no-window");
  reportAudit(RULE);
  await settle();
  assert.equal(softFailureCounts().get("audit-notice-load") ?? 0, 0, "no page: the notice is not even loaded");
});

test("in a browser a report's notice reaches the page's toast event", async () => {
  const page = new EventTarget();
  const heard = [];
  page.addEventListener(PAPER_FU_TOAST_EVENT, (event) => heard.push(event.detail));
  globalThis.window = page;
  try {
    const { reportAudit } = await freshAudit("browser");
    reportAudit(RULE);
    for (let wait = 0; wait < 20 && !heard.length; wait += 1) await settle();
    assert.equal(heard.length, 1, "one toast");
    assert.match(heard[0].eyebrow, /^Internal Audit · /);
    assert.equal(softFailureCounts().get("audit-notice-load") ?? 0, 0);
  } finally {
    delete globalThis.window;
  }
});
