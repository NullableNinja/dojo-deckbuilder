// One rule for full-screen overlays (owner, Dec 12: a card opened from the phone's Ascend desk opened BEHIND it). A
// modal <dialog> (the Ascend desk, the ID card, the Desk, a sheet) lives in the browser's top layer, above any z-index,
// so every modal overlay renders inside <TopLayer> (app/shell/top-layer.tsx), a bare modal dialog that opens above whatever
// opened it. Only the portals listed here may skip it, each for a stated reason.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const appFiles = (dir = "app") => readdirSync(new URL(`../../${dir}`, import.meta.url), { withFileTypes: true })
  .flatMap((entry) => entry.isDirectory() ? appFiles(`${dir}/${entry.name}`) : entry.name.endsWith(".tsx") ? [`${dir}/${entry.name}`] : []);

/** Portals that are not modal overlays, or already find the top layer themselves. */
const OWN_PORTALS = {
  "app/shell/top-layer.tsx": "the top layer itself",
  "app/ui/file-sheet.tsx": "a native modal dialog already",
  "app/ui/term.tsx": "a non-modal slip that portals into the open dialog it sits in",
  "app/ui/paper-confetti.tsx": "decoration, aria-hidden and click-through, that portals into the top modal dialog (topModalDialog)",
  "app/learn/tour/spotlight-overlay.tsx": "portals into the top modal dialog (topModalDialog)",
  "app/story/story-stopbar.tsx": "a non-modal bar that portals into the top modal dialog (topModalDialog) so Stop stays reachable",
  "app/mat/boss-v3-strip.tsx": "the non-modal, click-through between-stage heal card (role=status) over the mat; an open modal dialog stays above it",
  "app/mat/reveal-flash.tsx": "the non-modal, click-through, aria-hidden \"Revealed by\" flash over the mat; it waits while any sheet or dialog is open",
  "app/mat/live-bout-mount.tsx": "the non-modal live bout pop-up, drawn in a host that moves into the top modal dialog (app/mat/live-bout-host.ts)",
  "app/labs/lab-overlays.tsx": "the internal Design Lab's impact and confetti previews, never in production",
  "app/career/fighter-track-panel.tsx": "not an overlay: the track's File and Return buttons, moved into a phone screen's action row (app/forge/forge-gold-stars.tsx)",
  "app/play/friends-screen.tsx": "not an overlay: Fight a Friend's way tabs and its one action, moved into a phone screen's head and action rows",
  "app/ui/host-portal.tsx": "not an overlay: a piece of a page shown in a phone screen's own row (the Quarterly Review's Start)",
  "app/learn/fundamentals-page.tsx": "not an overlay: an exhibit's Take the exam, moved into the phone screen's action row",
  "app/career/away-lane.tsx": "not an overlay: the \"While you were out\" slip, moved into Story's board or dock slot (app/career/away-slot.tsx)",
};

test("every modal overlay opens in the top layer, through TopLayer", () => {
  const portals = appFiles().filter((file) => read(file).includes("createPortal("));
  const strays = portals.filter((file) => !(file in OWN_PORTALS));
  assert.deepEqual(strays, [], `render these through <TopLayer>: ${strays.join(", ")}`);
  for (const file of ["app/cards/card-inspector.tsx", "app/ui/detail-modal.tsx", "app/collection/pack-ceremony.tsx", "app/result/match-result.tsx", "app/mat/ko-beat.tsx", "app/play/loadout-panel.tsx", "app/career/level-up-ceremony.tsx", "app/shell/unlock-reveal.tsx", "app/collection/series-celebration-host.tsx", "app/story/scene-reveal.tsx", "app/career/personnel-page.tsx"]) {
    assert.match(read(file), /<TopLayer[ >]/, `${file} opens in the top layer`);
  }
});

test("confetti falls over the pop-up it celebrates, not behind it (owner, Dec 12: on the phone it fell behind)", () => {
  const source = read("app/ui/paper-confetti.tsx");
  assert.match(source, /requestAnimationFrame\(\(\) => setHost\(topModalDialog\(\) \?\? document\.body\)\)/, "one frame after mount it moves into the top modal dialog");
  assert.match(source, /createPortal\([\s\S]*, host\);/, "it renders into that host, not straight into the body");
  assert.match(read("app/ui/paper-confetti.css"), /dialog\.top-layer > \.paper-confetti \{ z-index: 2147483647; \}/, "inside the layer it sits over the pop-up's content");
  assert.doesNotMatch(read("app/career/level-up-ceremony.css"), /\.level-up \.paper-confetti/, "no rule for confetti nested in the ceremony: it never is");
});

test("overlays keep their old order: an unlock over the level-up over the payroll over a sheet over the page", async () => {
  const source = read("app/shell/top-layer.tsx");
  const ranks = Object.fromEntries([...source.match(/export const LAYER = \{([^}]*)\}/)[1].matchAll(/(\w+): (\d+)/g)].map(([, name, rank]) => [name, Number(rank)]));
  assert.ok(ranks.page < ranks.sheet && ranks.sheet < ranks.celebration && ranks.celebration < ranks.payroll && ranks.payroll < ranks.levelUp && ranks.levelUp < ranks.unlock);
  assert.match(read("app/shell/unlock-reveal.tsx"), /rank=\{LAYER\.unlock\}/);
  assert.match(read("app/career/level-up-ceremony.tsx"), /rank=\{LAYER\.levelUp\}/);
  // The payroll is a sheet of the match result now (the pop-up that opened by itself is gone): above the result, under celebrations.
  assert.match(read("app/result/match-result.tsx"), /<TopLayer rank=\{LAYER\.sheet\}>/);
  assert.doesNotMatch(read("app/career/career-payroll.tsx"), /PayrollDialog/);
  assert.match(source, /onCancel=\{\(event\) => event\.preventDefault\(\)\}/, "the overlay, not the dialog, decides how Escape closes it");
  assert.match(read("app/ui/globals.css"), /dialog\.top-layer::backdrop \{ background: none; \}/, "the layer adds no scrim of its own");
});

test("the two-printings explainer and the printing badge under every card are gone (owner, Dec 12)", () => {
  for (const file of appFiles()) assert.doesNotMatch(read(file), /PrintingBanner|PrintingBadge|printing-badge|printing-banner/, file);
  assert.doesNotMatch(read("app/cards/card-library.css"), /printing-badge/);
  assert.doesNotMatch(read("app/cards/printing-page.css"), /printing-badge/);
});
