// The 30-second sign-in reminder (app/platform/signin-reminder.ts, docs/design/nav-shell/plan.md section 2 and M7), with a fake
// clock: when it may exist at all, the visible-time clock, every blocker, the 5-second settle, the snooze schedule,
// "Don't ask again", once per visit, and copy that never invents numbers for a new player.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  EMPTY_RECORD, INPUT_QUIET_MS, POLL_MS, ReminderTimer, SETTLE_MS, VISIBLE_MS, VisibleClock, dontAskAgain, offersDontAsk, parseReminderRecord,
  reminderAllowed, reminderBlocker, reminderCopy, snoozeNotNow, snoozeSignedOut, snoozeToast,
} from "../../app/platform/signin-reminder.ts";

const DAY = 86_400_000;
const gate = (over = {}) => ({ configured: true, signedIn: false, framed: false, record: { ...EMPTY_RECORD }, shownThisVisit: false, now: 1_000, ...over });

test("it never exists without cloud sign-in, when framed, when signed in, or a second time in a visit", () => {
  assert.equal(reminderAllowed(gate()), true);
  assert.equal(reminderAllowed(gate({ configured: false })), false, "no VITE_SUPABASE_* / offline package / file://");
  assert.equal(reminderAllowed(gate({ framed: true })), false);
  assert.equal(reminderAllowed(gate({ signedIn: true })), false);
  assert.equal(reminderAllowed(gate({ shownThisVisit: true })), false);
  assert.equal(reminderAllowed(gate({ record: null })), true, "storage blocked: still at most once per visit");
});

test("snooze schedule: 3, then 7, then 30 days; Don't ask again is for good", () => {
  let record = { ...EMPTY_RECORD };
  const days = [];
  for (let time = 0; time < 4; time += 1) { const step = snoozeNotNow(record, 0); days.push(step.days); record = step.record; }
  assert.deepEqual(days, [3, 7, 30, 30]);
  const first = snoozeNotNow(EMPTY_RECORD, 5_000).record;
  assert.equal(reminderAllowed(gate({ record: first, now: 5_000 + 3 * DAY - 1 })), false);
  assert.equal(reminderAllowed(gate({ record: first, now: 5_000 + 3 * DAY })), true);
  assert.equal(reminderAllowed(gate({ record: dontAskAgain(EMPTY_RECORD), now: 10 ** 13 })), false);
  const signedOut = snoozeSignedOut(first, 0);
  assert.equal(signedOut.notNow, first.notNow, "signing out is not counted as a Not now");
  assert.equal(signedOut.snoozedUntil, 3 * DAY);
  assert.equal(snoozeToast(3), "Okay. We'll ask again in 3 days. Sign in any time from your ID card, top right.");
});

test("Don't ask again is offered from the second reminder on", () => {
  assert.equal(offersDontAsk(EMPTY_RECORD), false);
  assert.equal(offersDontAsk(null), false);
  assert.equal(offersDontAsk(snoozeNotNow(EMPTY_RECORD, 0).record), true);
});

test("a damaged record reads as a fresh one", () => {
  assert.deepEqual(parseReminderRecord("{"), EMPTY_RECORD);
  assert.deepEqual(parseReminderRecord(null), EMPTY_RECORD);
  assert.deepEqual(parseReminderRecord('{"notNow":-4,"snoozedUntil":"soon","never":"yes"}'), EMPTY_RECORD);
  assert.deepEqual(parseReminderRecord('{"notNow":2,"snoozedUntil":99,"never":true}'), { notNow: 2, snoozedUntil: 99, never: true });
});

test("only visible time counts, and it keeps counting across pages", () => {
  const clock = new VisibleClock();
  let now = 0;
  clock.tick(now, false);
  for (; now < 20_000; ) { now += POLL_MS; clock.tick(now, false); }
  for (; now < 80_000; ) { now += POLL_MS; clock.tick(now, true); }
  assert.equal(clock.elapsed, 20_000, "a hidden tab does not count");
  for (; now < 90_000; ) { now += POLL_MS; clock.tick(now, false); }
  assert.equal(clock.elapsed, 30_000);
  clock.tick(now + 600_000, false);
  assert.ok(clock.elapsed < 32_000, "a long gap (a sleeping laptop) never counts in one jump");
});

const calm = (now) => ({ holds: [], domModal: false, typing: false, hidden: false, lastInputAt: -INPUT_QUIET_MS, now });

test("every blocker in the plan holds it", () => {
  assert.equal(reminderBlocker(calm(10_000)), null);
  for (const reason of ["match", "tour", "builder", "pack", "modal", "desk", "agent-card", "search", "sealed", "reveal"]) assert.equal(reminderBlocker({ ...calm(10_000), holds: [reason] }), reason);
  assert.equal(reminderBlocker({ ...calm(10_000), domModal: true }), "modal", "the DOM safety net");
  assert.equal(reminderBlocker({ ...calm(10_000), typing: true }), "typing");
  assert.equal(reminderBlocker({ ...calm(10_000), lastInputAt: 9_000 }), "input", "a tap in the last 2.5 seconds");
  assert.equal(reminderBlocker({ ...calm(10_000), lastInputAt: 10_000 - INPUT_QUIET_MS }), null);
  assert.equal(reminderBlocker({ ...calm(10_000), hidden: true }), "hidden");
});

test("it waits for 30 seconds of visible time, then 5 calm seconds; it steps aside and comes back 5 seconds later", () => {
  const timer = new ReminderTimer();
  assert.equal(timer.step(VISIBLE_MS - 1, null, 0), "wait");
  assert.equal(timer.step(VISIBLE_MS, null, SETTLE_MS - 1), "wait");
  assert.equal(timer.step(VISIBLE_MS, null, SETTLE_MS), "show");
  assert.equal(timer.step(VISIBLE_MS + 1_000, "modal", SETTLE_MS + 1_000), "hide", "something opened: step aside");
  assert.equal(timer.step(VISIBLE_MS + 2_000, null, SETTLE_MS + 2_000), "wait");
  assert.equal(timer.step(VISIBLE_MS + 6_999, null, SETTLE_MS + 6_999), "wait");
  assert.equal(timer.step(VISIBLE_MS + 7_000, null, SETTLE_MS + 7_000), "show");
  const blocked = new ReminderTimer();
  assert.equal(blocked.step(VISIBLE_MS + 99_000, "match", 0), "hide", "a match holds it however long the visit");
});

test("the memo is honest: numbers only for a player with progress, none for a new one", () => {
  const fresh = reminderCopy({ level: 1, cards: 0, finishedMatches: 0 });
  assert.equal(fresh.title, "Been here before?");
  assert.doesNotMatch(`${fresh.title} ${fresh.body}`, /\d/);
  assert.equal(reminderCopy(null).title, "Been here before?");
  const veteran = reminderCopy({ level: 14, cards: 320, finishedMatches: 212 });
  assert.equal(veteran.title, "Keep your progress safe.");
  assert.equal(veteran.body, "Level 14 and 320 cards live only in this browser. Sign in once and they follow you to every device.");
  assert.doesNotMatch(veteran.body, /days|snooze/i, "the snooze is explained in the toast, not the memo");
});

test("the memo never takes focus, sits at the top, and keeps the cloud rules", () => {
  const view = readFileSync(new URL("../../app/platform/signin-reminder.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(view, /autoFocus|\.focus\(\)[^;]*memo/);
  assert.match(view, /cloudEnabled && framedPage\(\)/, "framed pages never get it");
  assert.match(view, /aria-live="polite"/);
  assert.match(view, /event\.key === "Escape"/);
  const css = readFileSync(new URL("../../app/shell/shell.css", import.meta.url), "utf8");
  assert.match(css, /\.signin-memo \{[^}]*top: calc\(var\(--pf-mobile-header-space\)/, "under the top bar, never in the pop-up's bottom lane");
  const manifest = readFileSync(new URL("../../app/platform/save-manifest.ts", import.meta.url), "utf8");
  assert.match(manifest, /"signin-reminder-v1"/);
  assert.match(manifest, /"signin-reminder-shown"/);
});
