// The receipt copy pass (lead, Dec 22; docs/decisions/pay-stub-names.md): the payroll, Timesheet, Daily, Quarterly and
// away receipts use the rename map's names, the Timesheet's carry-over is never "banked" (the bank is Paid Time Off's),
// and their text labels hold the 12px floor (--pf-text-floor). Decorative glyphs and stamps are named, and only they
// may sit under it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { meterWords, timesheetLineWords } from "../../app/career/timesheet-words.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("payroll lines name Booster Tickets and Ticket Stubs in full, and the old daily cap is the Timesheet", () => {
  const payroll = read("app/career/career-payroll.tsx");
  assert.match(payroll, /plural\(line\.tickets, "Booster Ticket"\).*plural\(line\.stubs, "Ticket Stub"\)/);
  assert.match(payroll, /\(\$\{formatAmount\(line\.counted\)\} toward your level\)/);
  assert.match(payroll, /`Timesheet full · auto battle \(\$\{formatAmount\(line\.cap \?\? 0\)\} Merit\)`/);
  assert.match(payroll, /\{held\}\/\{rate\} Ticket Stubs/);
  assert.doesNotMatch(payroll, /"ticket"\)|"stub"\)|Daily auto-battle limit|toward level\)/);
});

test("the Timesheet's carry-over says carried over, never banked", () => {
  const meter = meterWords({ used: 863, allowance: 750, carried: 37, bankedDays: 0, full: false });
  assert.equal(meter.sentence, "Timesheet 750 / 750 today · 113 from carry-over (+37 carried over)");
  assert.equal(meterWords({ used: 0, allowance: 750, carried: 1500, bankedDays: 2, full: false }).bank, "+2 days carried over");
  const line = timesheetLineWords({ source: "quarterly-review", charged: 10, used: 863, allowance: 750, carried: 37 });
  for (const words of [meter.sentence, meter.bank, line]) assert.doesNotMatch(words, /\bbank/i, words);
});

// Selectors allowed under the floor: icons and stamps, not text a player reads.
const DECORATIVE = [".away-tape", ".daily-legend span", ".daily-assisted", ".daily-assisted-mark"];
const SHEETS = ["app/career/career-payroll.css", "app/career/away-lane.css", "app/today/daily-bout.css", "app/today/quarterly-review.css"];

test("receipt text holds the 12px floor; only named glyphs and stamps sit under it", () => {
  for (const path of SHEETS) {
    const css = read(path).replace(/\/\*[\s\S]*?\*\//g, "");
    for (const [, selector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const size = /font(?:-size)?:[^;]*?\b(\d+(?:\.\d+)?)px/.exec(body)?.[1];
      if (!size || Number(size) >= 12) continue;
      const name = selector.trim().replace(/\s+/g, " ");
      assert.ok(DECORATIVE.includes(name), `${path}: ${name} is ${size}px`);
    }
  }
});

test("the Daily calendar marks today by a heavy solid ring and a brass date, with no word to overflow its cell (lead, Dec 22)", () => {
  const ui = read("app/today/daily-bout-ui.tsx");
  assert.doesNotMatch(ui, /"TODAY"/, "no visible word in the 31px cell");
  assert.match(ui, /aria-current=\{day === today \? "date" : undefined\}/, "the cell is still the current date");
  assert.match(ui, /<span className="sr-only">Today, not filed yet<\/span>/, "and its accessible text says today");
  const css = read("app/today/daily-bout.css");
  assert.match(css, /\.daily-calendar \.is-today \{ outline: 3px solid var\(--pf-brass-text\); outline-offset: 2px;/, "shape and weight, not colour alone");
  assert.match(css, /\.daily-calendar li \{[^}]*border: 1\.5px dashed/, "the other cells are dashed");
});

test("counted Merit reads 'toward your level' everywhere, and the result's meter says Merit, not points (RC-1, A5)", async () => {
  const { readdirSync, statSync } = await import("node:fs");
  const { join } = await import("node:path");
  const root = new URL("../../", import.meta.url).pathname;
  const walk = (dir) => readdirSync(join(root, dir)).flatMap((name) => {
    const path = join(dir, name);
    return statSync(join(root, path)).isDirectory() ? walk(path) : /\.tsx?$/.test(name) ? [path] : [];
  });
  for (const file of walk("app")) assert.doesNotMatch(read(file), /toward Clearance\b(?! Level)/, file);
  assert.match(read("app/result/match-result.tsx"), /Merit toward your level from this match/);
  assert.doesNotMatch(read("app/result/match-result.tsx"), /points from this match/);
});
