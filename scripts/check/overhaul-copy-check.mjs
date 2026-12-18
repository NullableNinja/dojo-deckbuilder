// The Overhaul v2 copy files under content/ (docs/overhaul-v2/README.md): reminders, Ladder floors and dice, loss lines,
// hero cards, item plain words and the Daily Climb. checkOverhaulCopy() reports each file's problems through the same
// `report(path, level, text, fix)` that npm run content:check uses, so a broken copy file fails the check.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const read = (root, rel) => JSON.parse(readFileSync(join(root, rel), "utf8"));
const isText = (value) => typeof value === "string" && value.trim().length > 0;
const placeholders = (text) => [...String(text).matchAll(/\{(\w+)\}/g)].map((match) => match[1]);

const WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

/** The checks, one per file: each returns a list of problems (empty when the file is right). */
const FILE_CHECKS = {
  "content/reminders.json": (data, { taskIds }) => {
    const problems = [];
    if (!Array.isArray(data.reminders) || !data.reminders.length) return ["has no \"reminders\" list."];
    data.reminders.forEach((entry, index) => { if (!isText(entry.id) || !isText(entry.title) || !isText(entry.body)) problems.push(`reminder ${index + 1} needs an id, a title and a body.`); });
    for (const id of [...taskIds, "generic"]) if (!data.reminders.some((entry) => entry.id === id)) problems.push(`has no reminder for "${id}".`);
    return problems;
  },
  "content/ladder-floors.json": (data, { floors }) => {
    if (!Array.isArray(data) || data.length !== floors.length) return [`must list the ${floors.length} Ladder floors in order.`];
    return data.flatMap((entry, index) => {
      const problems = [];
      if (entry.floor !== index + 1) problems.push(`entry ${index + 1} has floor ${entry.floor}.`);
      if (entry.name !== floors[index].name) problems.push(`floor ${index + 1} is named "${entry.name}"; content/field-test.json names it "${floors[index].name}".`);
      for (const field of ["briefing", "bossTitle", "bossDossier", "clearedLine"]) if (!isText(entry[field])) problems.push(`floor ${index + 1} has no ${field}.`);
      for (const kind of ["fight", "elite", "event", "rest", "shop", "boss"]) if (!isText(entry.tileNames?.[kind])) problems.push(`floor ${index + 1} has no tile name for "${kind}".`);
      return problems;
    });
  },
  "content/ladder-dice.json": (data) => {
    const problems = [];
    if (!(data.corridorOutcomeLines ?? []).length) problems.push("has no corridor outcome lines.");
    if (!(data.gamblePrompts ?? []).length) problems.push("has no gamble prompts.");
    for (const line of data.corridorOutcomeLines ?? []) if (!placeholders(line).includes("die") || !placeholders(line).includes("stop")) problems.push(`the corridor line "${line}" needs {die} and {stop}.`);
    for (const gamble of data.gamblePrompts ?? []) {
      if (!(gamble.costHpMin >= 1 && gamble.costHpMax <= 6 && gamble.costHpMin <= gamble.costHpMax)) problems.push(`the gamble "${gamble.id}" must cost 1 to 6 HP.`);
      if (gamble.declineCostHp !== 0 || !/walk away/i.test(gamble.declineLabel ?? "")) problems.push(`the gamble "${gamble.id}" needs a free "Walk away".`);
      if (!placeholders(gamble.costFirst).includes("costHp")) problems.push(`the gamble "${gamble.id}" must show its {costHp} first.`);
    }
    return problems;
  },
  "content/loss-lines.json": (data) => [
    ...(data.nearMissLines ?? []).filter((line) => !placeholders(line).includes("gap")).map((line) => `the near-miss line "${line}" needs {gap}.`),
    ...(data.nearMissLines?.length ? [] : ["has no near-miss lines."]),
  ],
  "content/hero-cards.json": (data) => {
    const problems = [];
    for (const key of ["storyFirstVisit", "ladderFirstVisit"]) if (!isText(data[key]?.title) || !isText(data[key]?.body) || !isText(data[key]?.button)) problems.push(`"${key}" needs a title, a body and a button.`);
    if (!placeholders(data.ladderFirstVisit?.button ?? "").includes("fighter")) problems.push("the Ladder button needs {fighter}.");
    for (const entry of data.mapLegendTooltips ?? []) if (!isText(entry.id) || !isText(entry.label) || !isText(entry.tooltip)) problems.push("every map legend entry needs an id, a label and a tooltip.");
    return problems;
  },
  "content/item-plain-words.json": (data, { itemIds }) => (Object.keys(data).length ? Object.entries(data).flatMap(([id, text]) => [
    ...(isText(text) ? [] : [`"${id}" has no wording.`]),
    ...(itemIds.has(id) ? [] : [`"${id}" is no Desk Item, Liability, curse or Ladder boon.`]),
  ]) : ["has no wording at all."]),
  "content/daily-climb.json": (data) => {
    const problems = [];
    if (!isText(data.name) || !isText(data.description)) problems.push("needs a name and a description.");
    const missing = WEEKDAYS.filter((day) => !isText(data.weekdayFlavour?.[day]));
    if (missing.length) problems.push(`has no weekday line for ${missing.join(", ")}.`);
    const notices = data.buildingNoticeHeadlines ?? [];
    if (!notices.length) problems.push("has no Building Notice headlines.");
    else if (notices.some((notice) => !isText(notice.id) || !isText(notice.headline))) problems.push("every Building Notice needs an id and a headline.");
    return problems;
  },
};

/** The live ids the plain-words file may name: Saga Desk Items and Liabilities, Story curses, Ladder boons. */
function liveItemIds(root) {
  const ids = new Set(read(root, "content/field-test.json").boons.map((boon) => boon.id));
  const saga = "content/story/packages/act-one-invoices";
  for (const entry of read(root, `${saga}/deskItems.json`)) ids.add(entry.id);
  for (const id of Object.keys(read(root, `${saga}/package.json`).curses ?? {})) ids.add(id);
  const story = readFileSync(join(root, "content/story/story-mode.json"), "utf8");
  for (const match of story.matchAll(/"id":\s*"([\w-]+)"/g)) ids.add(match[1]);
  return ids;
}

export function checkOverhaulCopy(root, report) {
  const context = {
    floors: read(root, "content/field-test.json").floors,
    taskIds: ["daily-bout", "job-board", "quarterly-review", "night-shift"],
    itemIds: liveItemIds(root),
  };
  let checked = 0;
  for (const [path, check] of Object.entries(FILE_CHECKS)) {
    // A missing copy file is an error: skipping it would let the check pass with nothing checked.
    if (!existsSync(join(root, path))) { report(path, "error", "is missing.", "Restore it, or take it out of FILE_CHECKS if it was retired on purpose."); continue; }
    checked += 1;
    let problems;
    try { problems = check(read(root, path), context); } catch (error) { problems = [`could not be read (${error.message}).`]; }
    for (const problem of problems) report(path, "error", problem, "See docs/overhaul-v2/README.md.");
    if (!problems.length) report(path, "ok", "Overhaul copy is ready.");
  }
  return checked;
}
