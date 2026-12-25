// Pins this test process's clock to one fixed moment, for a test whose answers depend on what "today" is: imported
// first, before any module that reads the date, so every `new Date()` and `Date.now()` in the process gives FIXED_TODAY
// (a dated argument still makes its own date). The game's day state remembers the latest day it has read (the day
// floor, app/today/local-day.ts), so a test that reads the real clock once can find a fixed earlier day refused as past
// for the rest of the run, but only once the real date has moved on (the test-integrity lane, Dec 24). A test that calls
// a day-reading API without a date must import this (tests/build/pinned-days.test.mjs).

/** Noon on Dec 22, 2026 in the machine's own time zone, so it is Dec 22 by the local calendar the game's days read
 *  everywhere (noon UTC is already Dec 23 at UTC+12 to +14): the day before the probe's fixed run of days begins. */
export const FIXED_TODAY = new Date(2026, 11, 22, 12).getTime();

const RealDate = globalThis.Date;
globalThis.Date = class FixedDate extends RealDate {
  constructor(...args) { super(...(args.length ? args : [FIXED_TODAY])); }
  static now() { return FIXED_TODAY; }
};
