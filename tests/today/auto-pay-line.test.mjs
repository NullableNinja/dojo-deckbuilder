// What Auto pays, said before Fight on the Daily Bout and the Job Board (owner priority B; lead, Dec 22): both are
// bounded by their content, so their Auto always pays in full (content/packs.json earnRules.fullPay), and it is said
// positively, never as "Auto pays X%".
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import packs from "../../content/packs.json" with { type: "json" };
import { autoPayWords } from "../../app/career/auto-pay-words.ts";
import { manualEntry } from "../../app/learn/field-manual.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the words are the live rules: the Daily Bout and the Job Board always pay Auto in full, and say it without a percentage", () => {
  const { boundedEvents, rules } = packs.earnRules.fullPay;
  for (const event of ["daily", "contract"]) assert.ok(boundedEvents.includes(event), `${event} is bounded by its content`);
  assert.equal(rules.autoPlay.allAutoMeritShare, 1);
  assert.equal(rules.autoPlay.ticketsCountWatched, true, "watched turns count for the Booster Ticket");
  assert.equal(autoPayWords(), "Watch it and Auto earns the bout's full pay: Merit, Booster Tickets and full level credit. Play it yourself for a Hands-on bonus on top. Skipped, it still earns its Merit.");
  assert.doesNotMatch(autoPayWords(), /\d|%/, "no percentage");
});

test("its ⓘ opens a Manual entry that explains Auto's pay", () => {
  assert.match(read("app/career/auto-pay-line.tsx"), /<Term id="auto-battle"><b>On Auto<\/b><\/Term>/);
  assert.match(manualEntry("auto-battle").meaning, /Auto you watch earns a bout's full pay, at any speed\./);
});

test("the Daily Bout says it beside its Fight, outside the pinned bar; each open Job Board contract under its fees", () => {
  const daily = read("app/today/daily-bout-ui.tsx");
  assert.ok(daily.indexOf("<DailyFight bout=") < daily.indexOf('<AutoPayLine className="daily-auto-pay"'), "after the fight bar, not inside it");
  assert.doesNotMatch(daily.slice(daily.indexOf("function DailyFight"), daily.indexOf("function AttendanceRecord")), /AutoPayLine/, "the pinned bar stays its height");
  assert.match(read("app/today/job-board-page.tsx"), /<FeeForecast posting=\{posting\} \/>\n\s+\{!posting\.done && <AutoPayLine className="job-auto-pay" \/>\}/);
});

test("the Job Board's bonus clause says 'when you fight it yourself' only while the rule pays it by hand alone", async () => {
  const { BONUS_CLAUSE_BY_HAND_ONLY } = await import("../../app/today/job-pay.ts");
  const page = read("app/today/job-board-page.tsx");
  assert.match(page, /with the fee\$\{BONUS_CLAUSE_BY_HAND_ONLY \? ", when you fight it yourself" : ""\}/);
  assert.equal(BONUS_CLAUSE_BY_HAND_ONLY, false, "today Auto meeting the clause is paid too (owner, Dec 17), so the board does not say otherwise");
});

test("the Daily adds that Auto aims for today's challenge, naming the default style from content", async () => {
  const { dailyAutoNote } = await import("../../app/career/auto-pay-words.ts");
  const styles = JSON.parse(read("content/auto-styles.json"));
  assert.equal(dailyAutoNote(styles), "Auto aims for today's challenge. Balanced is best at it.");
  assert.match(read("app/today/daily-bout-ui.tsx"), /<AutoPayLine className="daily-auto-pay" note=\{dailyAutoNote\(autoStylesJson\)\} \/>/);
  assert.doesNotMatch(read("app/today/job-board-page.tsx"), /dailyAutoNote/, "only the Daily names a goal");
});
