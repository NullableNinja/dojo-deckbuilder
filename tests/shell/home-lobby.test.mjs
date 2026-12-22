// Design study W2-03: Home on a phone is a game lobby. A resource strip says the player's standing above the lead (seal
// and Merit, a brass packs chip, the Daily streak), and "Today's work" is one rail of state medallions chained in the
// order the day is worked, each saying its state in words.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dailyState, jobsState, packChipLabel, reviewState } from "../../app/home/home-lobby-words.ts";
import { dailyNumber } from "../../app/today/daily-bout.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the packs chip counts packs to open, or tickets saved until the level that opens the counter, and hides at zero", () => {
  assert.equal(packChipLabel(28, null), "packs to open");
  assert.equal(packChipLabel(1, null), "pack to open");
  assert.equal(packChipLabel(1, 2), "ticket · opens L2");
  assert.equal(packChipLabel(0, null), null);
});

test("each medallion says its state in words; a filed Daily names tomorrow's bout", () => {
  const today = 20_500;
  assert.equal(dailyState(today, false), `Bout #${dailyNumber(today)}`);
  assert.equal(dailyState(today, true), `Back tomorrow · Bout #${dailyNumber(today) + 1}`);
  assert.deepEqual([jobsState(2), jobsState(1), jobsState(0)], ["2 jobs left", "1 job left", "All done today"]);
  assert.deepEqual([reviewState(3), reviewState(1), reviewState(0)], ["3 tries left", "1 try left", "Back tomorrow"]);
});

test("the strip sits above the lead, in brass, and every part is one 44px link", () => {
  const home = read("app/home/mobile-dojo-home.tsx");
  assert.match(home, /<section className="mobile-dojo-home shell" aria-label="Dojo home"><PfScreen head=\{<><HomeStrip \/><NextGoal \/><\/>\}>\s*<section className="mobile-dojo-feature"/, "the strip, then its goal line (x-factor proposal 5), as the screen's head that stays put; then the lead");
  const css = read("app/home/home-strip.css");
  assert.match(css, /\.home-strip-record \{[^}]*min-height: 44px;/);
  assert.match(css, /\.home-strip-chip \{[^}]*min-width: 44px;[^}]*min-height: 44px;[^}]*border: 2px solid var\(--pf-brass\);/);
  assert.doesNotMatch(css, /--pf-action\b|--pf-guard|#[0-9a-f]{3,8}\b/i, "brass and tokens only: not the ember action, never green");
  assert.match(read("app/home/home-strip.tsx"), /\{streak > 0 && <StatChip/, "never a 0-day streak");
});

test("Today's work is one chained rail in the order the day is worked, a filed medallion carries a brass check", () => {
  const work = read("app/home/home-work.tsx");
  const order = ["label=\"Daily Bout\"", "label=\"Job Board\"", "label={REVIEW.title}", "label=\"Story Mode\""].map((label) => work.indexOf(label));
  assert.ok(order.every((at, index) => at > 0 && (index === 0 || at > order[index - 1])), `order: ${order}`);
  assert.match(work, /<ol className="home-work-chain">/);
  assert.match(work, /\{done && <i className="home-medallion-check">✓<\/i>\}/);
  const css = read("app/home/home-work.css");
  assert.match(css, /\.home-medallion \+ \.home-medallion::before \{[^}]*background: var\(--pf-brass\);/, "the chain is a brass line between discs");
  assert.match(css, /\.home-medallion > a \{[^}]*min-height: 44px;/);
  assert.match(css, /\.home-medallion\[data-done\] \.home-medallion-disc \{ border-color: var\(--pf-brass\); \}/);
  assert.doesNotMatch(css, /--pf-guard|#[0-9a-f]{3,8}\b/i);
});

test("the old record rows and the orange ticket ribbon are gone from Home", () => {
  assert.doesNotMatch(read("app/shell/companion-app.tsx"), /HomeRecord|home-record/);
  assert.doesNotMatch(read("app/career/career-stamp.tsx") + read("app/career/career-stamp.css"), /BoosterTicketNote|ticket-note/);
});
