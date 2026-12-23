// Pinned docks at every width they pin (A11Y-K1 follow-up): the check reaches the tablet and wider screens where docks
// still pin, opens the film room's viewer from a seeded replay, and holds each dock's height token to its real height.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DOCK_PAGES, DOCK_SIZES, dockThemes } from "../../scripts/check/pinned-docks.mjs";
import { seededReplayCode } from "../../scripts/lib/replay-fixture.mjs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the replay fixture is one finished seeded duel, the same code every run", async () => {
  const code = await seededReplayCode();
  assert.match(code, /^PFR1\./);
  assert.equal(await seededReplayCode(), code);
});

test("the dock check covers the wider screens and every page that pins a dock", () => {
  for (const size of [[820, 1180], [1024, 640], [1280, 800]]) assert.ok(DOCK_SIZES.some(([width, height]) => width === size[0] && height === size[1]), `${size.join("x")}`);
  for (const page of ["#replay", "#ladder"]) assert.ok(DOCK_PAGES.includes(page), page);
  for (const phone of [[360, 800], [390, 844], [412, 915], [844, 390]]) assert.deepEqual(dockThemes(phone), ["light", "dark"], `${phone.join("x")} runs both themes`);
  for (const wide of [[820, 1180], [1024, 640], [1280, 800]]) assert.deepEqual(dockThemes(wide), ["light"], `${wide.join("x")} runs one theme: geometry is layout`);
  const check = read("scripts/check/pinned-docks.mjs");
  assert.match(check, /token < height - 1/, "a dock taller than its token fails");
  assert.match(check, /Tab did not reach/, "a control Tab skips fails");
  assert.match(check, /#replay\/\$\{replayCode\}/, "#replay opens the viewer from the seeded code");
});

test("docks pinned past 760px set their height through page flags, never :has()", () => {
  assert.match(read("app/play/cases.css"), /@media \(min-width: 761px\) and \(max-width: 860px\) \{\n  :root\[data-shows-pinned-fight\] \{ --pf-pinned-dock-height: 56px; \}/);
  assert.match(read("app/ladder/ladder.css"), /:root\[data-shows-field-pinned-cta\] \{ --pf-pinned-dock-height: 96px; \}/);
  assert.match(read("app/ladder/ladder.css"), /@media \(min-width: 861px\) \{\n  :root\[data-shows-clock-in-pinned\] \{ --pf-pinned-dock-height: 72px; \}/);
  assert.match(read("app/play/play-stepper.css"), /:root\[data-shows-play-ready\] \{ --pf-pinned-dock-height: 80px; \}/);
  assert.match(read("app/replay/replay-page.css"), /:root\[data-shows-replay-transport\] \{ --pf-pinned-dock-height: 104px; \}/, "the phone transport's two rows");
  assert.match(read("app/play/friends.css"), /--pf-pinned-dock-height: 88px; \} \/\* its collar too/);
});

test("Daily's fight bar is the fight button alone, pinned or the screen's action row: what a win pays is in the card", () => {
  const ui = read("app/today/daily-bout-ui.tsx");
  const fight = ui.slice(ui.indexOf("function DailyFight("), ui.indexOf("\n}\n", ui.indexOf("function DailyFight(")));
  assert.match(fight, /<div className=\{`daily-hero-fight\$\{pinned \? " pf-pinned-cta" : ""\}`\}>/, "pinned off a phone screen, the action row on one");
  assert.match(fight, /onClick=\{fight\.press\}/, "the launch press stays on Fight");
  assert.doesNotMatch(fight, /daily-win-pay|winPayLine/, "the pay line is in neither the pinned bar nor the action row");
  assert.match(ui, /<\/header>\n      <DailyWinPay bout=\{bout\} result=\{result\} \/>/, "it follows the heading in the card");
  const css = read("app/today/daily-bout.css");
  assert.match(css, /grid-template-areas: "heading" "pay" "ring" "challenge" "fight" "actions";/, "one column: right under the heading, on the first screen");
  assert.match(css, /\.daily-win-pay \{ grid-area: pay;/);
  // The phone screen redefines the poster's areas; one missing "pay" opens an implicit column and squeezes the heading.
  assert.match(read("app/today/daily-bout-phone.css"), /\.daily-page\.is-screen \.daily-hero \{ grid-template-areas: "heading" "pay" "ring" "challenge" "actions"; \}/);
  assert.doesNotMatch(css, /daily-fight-pinned/, "the bar fits the shared token");
});
