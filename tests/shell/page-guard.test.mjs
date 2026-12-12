// A page that throws while rendering must not take the whole app down with it (before this guard, React unmounted the
// root and every later in-app route rendered nothing until a full reload). The guard catches the fault for the current
// page only, shows a lazily loaded notice, and resets on the next page because the page stage is keyed by route.
import "../helpers/tsx-hooks.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const { PageGuard } = await import("../../app/shell/page-guard.tsx");

test("a page fault is caught: the guard swaps the page for the notice, and passes children through otherwise", () => {
  assert.deepEqual(PageGuard.getDerivedStateFromError(new Error("Unknown fighter undefined")), { failed: true });
  const guard = new PageGuard({ children: "the page" });
  assert.equal(guard.render(), "the page");
  guard.state = { failed: true };
  const notice = guard.render();
  assert.notEqual(notice, "the page");
  assert.ok(notice && typeof notice === "object", "the notice element replaces the page");
});

test("the shell guards each page inside the route-keyed stage, so the next page starts clean", () => {
  const shell = readFileSync(new URL("../../app/shell/companion-app.tsx", import.meta.url), "utf8");
  assert.match(shell, /<div key=\{routeKey\}[^>]*className="view-stage"><PageGuard[^>]*><ModeGate route=\{route\}>/);
  assert.match(shell, /<\/ModeGate><\/PageGuard><\/div>/);
  const guard = readFileSync(new URL("../../app/shell/page-guard.tsx", import.meta.url), "utf8");
  assert.match(guard, /lazyWithRetry\(\(\) => import\("\.\/page-trouble"\)\)/, "the notice is its own chunk, not shell weight");
});

test("a fault on #play clears the pending launch request, so Reload starts clean", () => {
  let faults = 0;
  const guard = new PageGuard({ children: "the mat", onFault: () => { faults += 1; } });
  guard.componentDidCatch(new Error("Unknown fighter nope"));
  assert.equal(faults, 1);
  const shell = readFileSync(new URL("../../app/shell/companion-app.tsx", import.meta.url), "utf8");
  assert.match(shell, /<PageGuard onFault=\{route\.page === "playtest" \? clearLaunch : undefined\}>/);
});
