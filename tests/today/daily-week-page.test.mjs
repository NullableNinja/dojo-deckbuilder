// The Daily Bout's weekly binder page (app/today/daily-week-page.ts, case study proposal 11): a week's pockets filled
// from the day cards a career was paid, certified once at five of seven through the one reward door, and dark (no page,
// no pay) until the owner switches its earn rule on.
import test from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import config from "../../content/daily-bout.json" with { type: "json" };
import packs from "../../content/packs.json" with { type: "json" };
import { createCareerStore } from "../../app/career/career.ts";
import { DAY_MS } from "../../app/today/daily-bout.ts";
import { dailyChallenge, dailyReceiptId, collectionKey, rotationSpan } from "../../app/today/daily-challenge.ts";
import { nextTurn, readWeekPage, returnWords, rotationDays, weekPageOn, weekPageReward } from "../../app/today/daily-week-page.ts";
import { certifyWeekPage, WEEK_DAYS, weekReceiptId, weekStart } from "../../app/today/daily-week-certify.ts";
import { alreadyPaid } from "../../engine/economy/wallet.mjs";

const RULE = config.weekPage.earnRule;
const MONDAY = Date.UTC(2026, 11, 21) / DAY_MS; // Monday 21 December 2026
const withRule = (enabled) => ({ ...packs.earnRules, ideas: { ...packs.earnRules.ideas, rules: packs.earnRules.ideas.rules.map((rule) => (rule.id === RULE ? { ...rule, enabled } : rule)) } });
const paidSet = (days, extra = []) => { const ids = new Set([...days.map(dailyReceiptId), ...extra]); return (id) => ids.has(id); };

test("the page is switched on (WP-5 decided), and its one switch still turns it off", () => {
  assert.deepEqual([WEEK_DAYS, config.weekPage.certifyAt], [7, 5], "a calendar week; five certify it");
  assert.equal(config.weekPage.pockets, undefined, "the week's length is not a content knob");
  assert.equal(weekPageOn(), true, "content switches the rule on");
  assert.deepEqual(weekPageReward(), { "foil-sheet": 1 }, "the decided reward: one Foil Sheet");
  assert.equal(weekPageOn(withRule(false)), false);
  assert.deepEqual(weekPageReward(withRule(false)), {});
});

test("a week runs Monday to Sunday", () => {
  for (let offset = 0; offset < 7; offset += 1) assert.equal(weekStart(MONDAY + offset), MONDAY);
  assert.equal(weekStart(MONDAY + 7), MONDAY + 7);
  assert.equal(weekStart(MONDAY - 1), MONDAY - 7);
});

test("pockets: filed, missed, today, and days ahead left blank so no coming bout is spoiled", () => {
  const page = readWeekPage(paidSet([MONDAY, MONDAY + 1]), MONDAY + 3);
  assert.deepEqual(page.pockets.map((pocket) => pocket.state), ["filed", "filed", "missed", "today", "ahead", "ahead", "ahead"]);
  assert.equal(page.pockets[2].card, dailyChallenge(MONDAY + 2).card.name, "a missed day still names its card");
  assert.equal(page.pockets[4].card, null);
  assert.deepEqual([page.start, page.filed, page.certifyAt, page.certified], [MONDAY, 2, 5, false]);
});

test("the page certifies once, at five of seven, under the week's own receipt", () => {
  const calls = [];
  const career = (days, certified = false) => ({ wasPaid: paidSet(days, certified ? [weekReceiptId(MONDAY)] : []), fileIdeaPay: (...args) => { calls.push(args); return { eligible: true }; } });
  assert.equal(certifyWeekPage(career([MONDAY, MONDAY + 1, MONDAY + 2, MONDAY + 3]), MONDAY + 3), null, "four is not enough");
  assert.deepEqual(calls, []);
  assert.ok(certifyWeekPage(career([MONDAY, MONDAY + 1, MONDAY + 2, MONDAY + 4, MONDAY + 5]), MONDAY + 5), "five certifies, missed days and all");
  assert.deepEqual(calls, [[RULE, `${RULE}:${MONDAY}`, {}]]);
  assert.equal(certifyWeekPage(career([MONDAY, MONDAY + 1, MONDAY + 2, MONDAY + 4, MONDAY + 5, MONDAY + 6], true), MONDAY + 6), null, "certified once a week");
  assert.equal(calls.length, 1);
});

/** A career store on the given earn rules, with the day cards of `days` paid through the real Daily door. */
function careerWithDays(earnRules, days) {
  const memory = new Map();
  const store = createCareerStore({ storage: () => ({ getItem: (key) => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, String(value)), removeItem: (key) => memory.delete(key) }), now: () => new Date("2026-12-27T10:00:00Z"), random: () => 0.5, earnRules });
  store.get();
  for (const day of days) store.fileIdeaPay("daily-bout", dailyReceiptId(day), { card: collectionKey(dailyChallenge(day).card.catalogId) });
  return { store, career: { wasPaid: (id) => alreadyPaid(store.get().state, id), fileIdeaPay: (...args) => store.fileIdeaPay(...args) } };
}

test("switched on, a certified page pays a Foil Sheet once through the reward door", () => {
  const days = [MONDAY, MONDAY + 1, MONDAY + 3, MONDAY + 4, MONDAY + 6];
  const { store, career } = careerWithDays(withRule(true), days);
  const sheets = () => store.get().state.wallet["foil-sheet"] ?? 0;
  const before = sheets();
  assert.equal(certifyWeekPage(career, MONDAY + 6)?.eligible, true);
  assert.equal(sheets(), before + 1);
  assert.equal(readWeekPage(career.wasPaid, MONDAY + 6).certified, true);
  assert.equal(certifyWeekPage(career, MONDAY + 6), null);
  assert.equal(sheets(), before + 1, "never twice");
});

test("on the live config, each certified week pays exactly one Foil Sheet, once", () => {
  const nextMonday = MONDAY + 7;
  const days = [MONDAY, MONDAY + 1, MONDAY + 2, MONDAY + 3, MONDAY + 4, MONDAY + 5, nextMonday, nextMonday + 1, nextMonday + 2, nextMonday + 3];
  const { store, career } = careerWithDays(packs.earnRules, days);
  const sheets = () => store.get().state.wallet["foil-sheet"] ?? 0;
  const before = sheets();
  for (const day of [MONDAY + 4, MONDAY + 5, MONDAY + 6]) certifyWeekPage(career, day);
  assert.equal(sheets(), before + 1, "the first week: five or six filed, certified once, however often it is asked");
  assert.equal(certifyWeekPage(career, nextMonday + 3), null, "the next week has four: not yet");
  assert.equal(sheets(), before + 1);
  store.fileIdeaPay("daily-bout", dailyReceiptId(nextMonday + 4), { card: collectionKey(dailyChallenge(nextMonday + 4).card.catalogId) });
  assert.equal(certifyWeekPage(career, nextMonday + 4)?.eligible, true, "its fifth card certifies it");
  certifyWeekPage(career, nextMonday + 6);
  assert.equal(sheets(), before + 2, "one Foil Sheet a certified week");
});

test("switched off, a full page pays nothing and stays uncertified", () => {
  const days = [MONDAY, MONDAY + 1, MONDAY + 2, MONDAY + 3, MONDAY + 4];
  const { store, career } = careerWithDays(withRule(false), days);
  const before = store.get().state.wallet["foil-sheet"] ?? 0;
  assert.equal(certifyWeekPage(career, MONDAY + 4)?.eligible, false);
  assert.equal(store.get().state.wallet["foil-sheet"] ?? 0, before);
  assert.equal(readWeekPage(career.wasPaid, MONDAY + 4).certified, false);
});

test("a missed card's next turn is a real later day with the same card", () => {
  assert.equal(rotationDays(), rotationSpan().days);
  for (const day of [MONDAY, MONDAY + 3]) {
    const next = nextTurn(day);
    assert.ok(next > day && next - day <= rotationDays());
    assert.equal(dailyChallenge(next).card.catalogId, dailyChallenge(day).card.catalogId);
  }
});

test("a card's wait is said as it really is: days, months or years, never a fixed 'years away'", () => {
  assert.deepEqual([returnWords(0, 1), returnWords(0, 20), returnWords(0, 150), returnWords(0, 365), returnWords(0, 548), returnWords(0, 1002)], ["1 day", "20 days", "5 months", "1 year", "1.5 years", "2.5 years"]);
  // Across the whole rotation some cards come back within weeks, so the page cannot promise "years".
  const waits = Array.from({ length: rotationDays() }, (_, index) => nextTurn(MONDAY + index) - (MONDAY + index));
  assert.ok(Math.min(...waits) < 60, `the shortest wait is ${Math.min(...waits)} days`);
  assert.ok(waits.some((wait) => wait < 365) && waits.some((wait) => wait >= 365));
  assert.doesNotMatch(readFileSync(new URL("../../app/today/daily-week-page-ui.tsx", import.meta.url), "utf8"), /years away/);
});
