// What Auto pays, said before Fight on the Daily Bout and the Job Board (owner priority B; lead, Dec 22): the Auto pay
// rules stay for these gameplay modes, and the words come from the rules themselves (content/packs.json earnRules).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import packs from "../../content/packs.json" with { type: "json" };
import { autoPayWords } from "../../app/career/auto-pay-words.ts";
import { manualEntry } from "../../app/learn/field-manual.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the words are the live rules: 80% Merit, half the turns for a Booster Ticket, watching for full level credit", () => {
  const { allAutoMeritShare, ticketsNeedSelfShare } = packs.earnRules.autoPlay;
  assert.equal(autoPayWords(), `${Math.round(allAutoMeritShare * 100)}% Merit, no Booster Ticket unless you play ${ticketsNeedSelfShare === 0.5 ? "half the turns" : `${Math.round(ticketsNeedSelfShare * 100)}% of the turns`}. Watch it for full level credit.`);
  assert.equal(autoPayWords({ allAutoMeritShare: 0.8, ticketsNeedSelfShare: 0.5 }, 1), "80% Merit, no Booster Ticket unless you play half the turns. Watch it for full level credit.");
  assert.equal(autoPayWords({ allAutoMeritShare: 0.7, ticketsNeedSelfShare: 0.25 }, 0.5), "70% Merit, no Booster Ticket unless you play 25% of the turns. Watch it for 50% level credit.", "a retune changes the words");
});

test("its ⓘ opens a Manual entry that explains Auto's pay", () => {
  assert.match(read("app/career/auto-pay-line.tsx"), /<Term id="auto-battle"><b>On Auto<\/b><\/Term>/);
  assert.match(manualEntry("auto-battle").meaning, /Tickets and stubs need at least/);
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
