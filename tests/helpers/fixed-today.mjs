// Pins this test process's clock to one fixed moment, for a test whose answers depend on what "today" is: imported
// first, before any module that reads the date, so every `new Date()` and `Date.now()` in the process gives FIXED_TODAY
// (a dated argument still makes its own date). The game's day state remembers the latest day it has read (the day
// floor, app/today/local-day.ts), so a test that reads the real clock once can find a fixed earlier day refused as past
// for the rest of the run, but only once the real date has moved on (the test-integrity lane, Dec 24).

/** Noon UTC on Dec 22, 2026: the day before the probe's fixed run of days begins (tests/build/a11y-played-states). */
export const FIXED_TODAY = Date.UTC(2026, 11, 22, 12);

const RealDate = globalThis.Date;
globalThis.Date = class FixedDate extends RealDate {
  constructor(...args) { super(...(args.length ? args : [FIXED_TODAY])); }
  static now() { return FIXED_TODAY; }
};
