// Reserved words (docs/cleanup/story-ladder-overlap.md §4, plan.md §2.6): Story Mode and the Corporate Ladder keep
// their own vocabulary so the two modes stay distinct. `npm run story:check` keeps the Ladder's words out of Story data;
// `npm run ladder:check` keeps Story's words out of Ladder data. Game-wide words (Take over, Hand back, Spare Uniform,
// Merit, the result page, Watch speeds) are shared on purpose and never listed here.
//
// A word is matched as a whole word, in any case (Receipts only capitalised: the currency, not a till slip). Keys
// starting with "$" are comments and are not read. An exception is a deliberate, reviewed use (a fork at a dinner table is cutlery, not a
// route card): it names the file and the exact text, so a new use still fails. A `pending` exception is a known hit
// someone else is already renaming (it names who): the checks print it as a warning, not an error, until it is gone.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

/** Words only Story Mode may print. */
export const STORY_ONLY = Object.freeze([
  { word: "Desk Item", pattern: /\bdesk items?\b/i },
  { word: "level-up", pattern: /\blevel[- ]?ups?\b/i },
  { word: "perk", pattern: /\bperks?\b/i },
  { word: "dice", pattern: /\bdice\b/i },
  { word: "World Change", pattern: /\bworld changes?\b/i },
  { word: "Gold Star", pattern: /\bgold stars?\b/i },
  { word: "Receipts", pattern: /\bReceipts\b/ },
]);

/** Words only the Corporate Ladder may print. */
export const LADDER_ONLY = Object.freeze([
  { word: "Petty Cash", pattern: /\bpetty cash\b/i },
  { word: "Standing Orders", pattern: /\bstanding orders?\b/i },
  { word: "Timesheet", pattern: /\btimesheets?\b/i },
  { word: "fork", pattern: /\bforks?\b/i },
  { word: "grudge match", pattern: /\bgrudge match(?:es)?\b/i },
  { word: "Pay Grade", pattern: /\bpay grades?\b/i },
  { word: "Infirmary", pattern: /\binfirmary\b/i },
]);

/** Reviewed uses that are not the other mode's word. Each names the file and the exact text it allows. */
export const EXCEPTIONS = Object.freeze([
  { file: "content/story/packages/act-one-invoices/chapters/parry-4/events.json", word: "fork", text: "Forks on the left. Knives on the right.", why: "table cutlery, not a route fork" },
  { file: "content/story/packages/act-one-invoices/chapters/parry-4/board.json", word: "grudge match", text: "Grudge match at the hatch", pending: "renamed in Story round 2 (docs/for-chatgpt/story-round-2.md, Batch 2)" },
  { file: "content/field-test.json", word: "Desk Item", text: "win for a Desk Item.", pending: "Performance Bonus copy is the owner's one-at-a-time pass (docs/ladder-balance.md §5)" },
]);

/** Every string in a JSON value with its path; "$" keys are comments. */
function* stringsOf(value, path) {
  if (typeof value === "string") yield { path, text: value };
  else if (Array.isArray(value)) for (const [index, item] of value.entries()) yield* stringsOf(item, `${path}[${index}]`);
  else if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) if (!key.startsWith("$")) yield* stringsOf(item, path ? `${path}.${key}` : key);
  }
}

const exceptionFor = (file, word, text) => EXCEPTIONS.find((entry) => entry.file === file && entry.word === word && text.includes(entry.text));

/**
 * The reserved words a piece of data uses, one line each: `file: path uses "word", a <owner> word`. `words` is
 * STORY_ONLY or LADDER_ONLY; `owner` names the mode that owns them. Hits with a pending exception are `warnings`.
 */
export function reservedWordProblems(file, data, words, owner) {
  const errors = [], warnings = [];
  for (const { path, text } of stringsOf(data, "")) {
    for (const { word, pattern } of words) {
      if (!pattern.test(text)) continue;
      const exception = exceptionFor(file, word, text);
      const line = `${file}: ${path || "(root)"} uses "${word}", a ${owner} word (docs/cleanup/story-ladder-overlap.md §4)`;
      if (!exception) errors.push(line);
      else if (exception.pending) warnings.push(`${line}; pending: ${exception.pending}`);
    }
  }
  return { errors, warnings };
}

/** Every .json file under the given files and folders, sorted, as repository paths. */
export function jsonFilesUnder(paths, root = ".") {
  const walk = (path) => {
    const full = join(root, path);
    if (!existsSync(full)) return [];
    if (!statSync(full).isDirectory()) return path.endsWith(".json") ? [path] : [];
    return readdirSync(full).sort().flatMap((name) => walk(`${path}/${name}`));
  };
  return paths.flatMap(walk);
}

/** reservedWordProblems over every .json file under `paths` (repository paths, read from `root`). */
export function reservedWordProblemsIn(paths, words, owner, root = ".") {
  const found = jsonFilesUnder(paths, root).map((file) => reservedWordProblems(file, JSON.parse(readFileSync(join(root, file), "utf8")), words, owner));
  return { errors: found.flatMap((each) => each.errors), warnings: found.flatMap((each) => each.warnings) };
}
