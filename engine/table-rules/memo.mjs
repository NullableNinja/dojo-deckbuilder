// Office Memos (backlog 6): house memos a table agrees on before a game. A memo adds no rule of its own: it is a
// title, a line and a `table` of existing table options (the boolean switches and house rules that
// definition.tableOptions declares), plus an optional `goal`, a clause of the scoring vocabulary (content/scoring.json
// clauses, judged by engine/scoring.mjs) that is read at the end and never paid. Applying a memo is setting those table
// options, so a memo table is exactly the table the same options make by hand (tests/engine/office-memos.test.mjs).
//
// The Memo of the Day is one preset (`daily`): the building's memo for the local day (engine/run/memo.mjs) on the
// preset's table, with a goal picked from `dailyGoals` by a stable hash of the day. Memos come from content/memos.json,
// from this device's saved memos and from friends' invite links, so every memo from outside is sanitised here before a
// table sees it. Nothing here names a card. Not a hook rule: it is not listed in ./index.mjs.
import memosJson from "../../content/memos.json" with { type: "json" };
import scoringJson from "../../content/scoring.json" with { type: "json" };
import { judgeClause } from "../scoring.mjs";
import { resolveTableOptions } from "../table-options.mjs";
import { memoOfTheDay } from "../run/memo.mjs";
import { hashText } from "../run/seeds.mjs";
import { localDateKey } from "../run/twists.mjs";
import { STAKES_HOUSE_RULE } from "./stakes.mjs";

export const MEMO_TITLE_MAX = 40;
export const MEMO_LINE_MAX = 140;
/** House rules a table rule plays (engine/table-options.mjs switches them on from `houseRules`). */
const TABLE_RULE_HOUSE_RULES = /* @__PURE__ */ Object.freeze([STAKES_HOUSE_RULE]);

/** The boolean switches a memo may set: every boolean table option the rules declare, in their order. */
export const memoSwitches = (definition) => (definition?.tableOptions ?? []).filter((option) => option.type === "boolean").map(({ id, label, default: fallback }) => ({ id, label, default: Boolean(fallback) }));

/**
 * The house rules a memo may choose in an edition: the engine variants that fit it, less assists (a memo is a table
 * everyone plays alike), then the table rules' house rules.
 */
export function memoHouseRules(definition, edition = memosJson.edition) {
  const variants = (definition?.tableOptions ?? []).find((option) => option.id === "houseRules")?.variants ?? [];
  const fits = (variant) => !variant.assist && (!variant.editions || variant.editions.includes(edition));
  return [...variants.filter(fits).map((variant) => variant.id), ...TABLE_RULE_HOUSE_RULES];
}

/** Every clause a memo may set as its goal (the scoring vocabulary's objective clauses). */
export const memoGoals = (scoring = scoringJson) => scoring.clauses ?? [];

/** The goal clause a memo names, or null. */
export const memoGoal = (memo, scoring = scoringJson) => memoGoals(scoring).find((clause) => clause.id === memo?.goal) ?? null;

/** The table options a memo asks for: only the switches and house rules it sets (the rest keep their defaults). */
export function memoTableOptions(memo) {
  const table = memo?.table ?? {};
  const options = {};
  for (const [id, value] of Object.entries(table)) if (id === "houseRules" ? Array.isArray(value) && value.length : typeof value === "boolean") options[id] = id === "houseRules" ? [...value] : value;
  return options;
}

/** A table option set by a memo over a base table (Quick Duel's or a friendly's own switches). */
export const tableWithMemo = (base, memo) => ({ ...base, ...memoTableOptions(memo) });

const plainText = (value, max) => (typeof value === "string" ? [...value.replace(/\s+/g, " ").trim()].slice(0, max).join("") : "");

/**
 * A memo from outside (a saved memo, a friend's link) as a clean memo, or null when it cannot be one: a title, a line,
 * only declared switches and house rules of this edition, and a goal from the scoring vocabulary (or none).
 */
export function sanitizeMemo(value, definition, edition = memosJson.edition, scoring = scoringJson) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const title = plainText(value.title, MEMO_TITLE_MAX);
  if (!title) return null;
  const switches = new Set(memoSwitches(definition).map((option) => option.id));
  const allowed = new Set(memoHouseRules(definition, edition));
  const table = {};
  for (const [id, setting] of Object.entries(value.table ?? {})) {
    if (switches.has(id) && typeof setting === "boolean") table[id] = setting;
    else if (id === "houseRules" && Array.isArray(setting)) {
      const ids = [...allowed].filter((rule) => setting.includes(rule));
      if (ids.length) table.houseRules = ids;
    }
  }
  const memo = { id: plainText(value.id, 40) || "house-memo", title, line: plainText(value.line, MEMO_LINE_MAX), table };
  return memoGoal(value, scoring) ? { ...memo, goal: value.goal } : memo;
}

/** The preset memos on file (content/memos.json), the daily one included as filed (see dailyMemo for today's). */
export const MEMO_PRESETS = memosJson.presets;

/**
 * The Memo of the Day as a memo: the day's building memo by title, the daily preset's line and table, and the day's
 * goal. The day's seat twist (HP, Focus) is a Ladder twist, not a table option, so it stays with Ladder runs.
 */
export function dailyMemo(date = new Date(), doc = memosJson, scoring = scoringJson) {
  const preset = doc.presets.find((entry) => entry.daily);
  const day = memoOfTheDay(date);
  const goals = doc.dailyGoals.filter((id) => memoGoals(scoring).some((clause) => clause.id === id));
  const goal = goals.length ? goals[hashText(`memo-goal:${localDateKey(date)}`) % goals.length] : undefined;
  return { ...preset, title: day.title || preset.title, line: preset.line, table: { ...preset.table }, ...(goal ? { goal } : {}) };
}

/** Every preset as offered today: the daily preset replaced by today's Memo of the Day. */
export const presetsOn = (date = new Date(), doc = memosJson) => doc.presets.map((preset) => (preset.daily ? dailyMemo(date, doc) : preset));

/** A memo's goal judged for one seat over a finished match (engine/scoring.mjs judgeClause), or null without a goal. */
export function judgeMemoGoal(memo, record, seat, scoring = scoringJson) {
  const clause = memoGoal(memo, scoring);
  return clause ? judgeClause(clause, record, seat) : null;
}

/**
 * Every problem with a memos file, as plain sentences: unique ids, exactly one daily preset, each table accepted by the
 * engine's own table options (resolveTableOptions, the same check every table gets) with no assist and nothing
 * undeclared, and every goal a clause of the scoring vocabulary.
 */
export function memoFileProblems(doc, definition, scoring = scoringJson) {
  const problems = [];
  const ids = new Set();
  const allowed = new Set(memoHouseRules(definition, doc.edition));
  for (const preset of doc.presets) {
    if (ids.has(preset.id)) problems.push(`Memo id "${preset.id}" is used twice.`);
    ids.add(preset.id);
    try { resolveTableOptions(definition, memoTableOptions(preset), doc.edition); } catch (error) { problems.push(`Memo "${preset.id}": ${error.message}.`); }
    for (const id of Object.keys(preset.table ?? {})) if (!memoSwitches(definition).some((option) => option.id === id) && id !== "houseRules") problems.push(`Memo "${preset.id}" sets ${id}, which is not a memo switch.`);
    for (const id of preset.table?.houseRules ?? []) if (!allowed.has(id)) problems.push(`Memo "${preset.id}" chooses house rule "${id}", which a memo may not choose in the ${doc.edition}.`);
    if (preset.goal !== undefined && !memoGoal(preset, scoring)) problems.push(`Memo "${preset.id}" names goal "${preset.goal}", which is not a scoring clause.`);
    if (!plainText(preset.title, MEMO_TITLE_MAX) || preset.title.length > MEMO_TITLE_MAX) problems.push(`Memo "${preset.id}" needs a title of at most ${MEMO_TITLE_MAX} characters.`);
  }
  if (doc.presets.filter((preset) => preset.daily).length !== 1) problems.push("Exactly one memo must be the daily preset.");
  for (const id of doc.dailyGoals ?? []) if (!memoGoals(scoring).some((clause) => clause.id === id)) problems.push(`Daily goal "${id}" is not a scoring clause.`);
  return problems;
}
