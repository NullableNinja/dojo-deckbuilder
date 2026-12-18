// Play's daily-mode chips (design study W1-27): Daily, Jobs and Review carry their live status, and the Daily chip opens
// the VS poster (#today/daily) with its one Fight button instead of starting the official bout straight from Play.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("the Daily chip opens the VS poster, never the mat, and says whether today is filed", () => {
  const specials = read("../../app/play/play-setup-specials.ts");
  const daily = specials.split("\n").find((line) => line.includes('id: "daily"'));
  assert.match(daily, /onSelect: \(\) => navigate\(\{ page: "daily" \}\)/);
  assert.doesNotMatch(specials, /launchDailyBout/);
  assert.match(daily, /kicker: dailyKicker\(dailyFiled\)/);
});

test("today's chips show their live status as a second line; the chip rule needs no !important", () => {
  assert.match(read("../../app/play/play-phone.tsx"), /special\.group === "today" && <small>\{special\.kicker\}<\/small>/);
  const css = read("../../app/play/play-phone.css");
  const chip = css.split("\n").filter((line) => line.includes("play-phone-chip"));
  assert.ok(chip.length > 0);
  for (const line of chip) assert.doesNotMatch(line, /!important/, line.trim().slice(0, 80));
});

test("the poster's one action reads Fight", () => {
  assert.match(read("../../app/today/daily-launch.ts"), /practice \? "Retry for the card" : "Fight"/);
});
