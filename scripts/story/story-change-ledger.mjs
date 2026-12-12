// The Story Mode v2 change ledger: docs/story-mode-v2-changes.json is the source of truth, and
// docs/story-mode-v2-changes.md is rendered from it. The milestone sections of docs/story-mode-v2-framework.md (which
// supersedes the Dec 7 plan) list the ledger IDs each milestone delivers.
//
//   node scripts/story/story-change-ledger.mjs           # validate the ledger and the plan's milestone lists
//   node scripts/story/story-change-ledger.mjs --write   # validate, then re-render the Markdown table
//
// tests/story/story-change-ledger.test.mjs runs the same checks and fails when the Markdown is out of date.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = new URL("../../", import.meta.url);
export const LEDGER_JSON = fileURLToPath(new URL("docs/story-mode-v2-changes.json", ROOT));
export const LEDGER_MD = fileURLToPath(new URL("docs/story-mode-v2-changes.md", ROOT));
export const PLAN_MD = fileURLToPath(new URL("docs/story-mode-v2-framework.md", ROOT));

export const MIN_CHANGES = 120;
export const MILESTONES = ["M1", "M1.5", "M2a", "M2b", "M3", "M4"];
export const BASELINE_KINDS = ["measured", "counted from code", "absent"];
/** Where a row stands once its build has run: delivered, partly delivered (the note says what is left), or still open. */
export const STATUSES = ["delivered", "partial", "open"];
/** Areas the owner's briefs name (Dec 7 and the Dec 11 Saga vision); each must carry at least three changes. */
export const REQUIRED_AREAS = [
  "Performance", "Pacing", "Board and dice", "Events", "Growth", "Saga and perspective", "World Changes",
  "Story Package", "Story delivery", "Pop-up cards", "Auto-battle and take-over", "Rewards and meta",
  "Card inspection", "Animation and reduced motion", "Phone and tablet layout", "Accessibility", "Save carry-over",
  "Determinism and fairness", "Second Printing",
];
const FIELDS = ["id", "area", "change", "metric", "baseline", "baselineKind", "baselineSource", "target", "milestone", "verify"];
const SCORECARD = ["Fun and pull", "The map", "Clarity", "Pop-up cards", "Auto-play and take-over", "Card inspection",
  "Roguelike depth", "Pacing", "Animation and juice", "Phone layout", "Accessibility", "Story delivery"];

export const loadLedger = () => JSON.parse(readFileSync(LEDGER_JSON, "utf8"));

/** What a delivered row's check may name: the repository's test files and npm scripts as they are today. */
export const repoChecks = () => ({
  testExists: (file) => existsSync(fileURLToPath(new URL(file, ROOT))),
  scripts: new Set(Object.keys(JSON.parse(readFileSync(fileURLToPath(new URL("package.json", ROOT)), "utf8")).scripts ?? {})),
});

/** The test files and npm scripts a delivered row names that do not exist (a check that has not been written). */
function missingChecks(entry, { testExists, scripts }) {
  const tests = (entry.verify.match(/tests\/[\w.-]+\.test\.mjs/g) ?? []).filter((file) => !testExists(file));
  const npm = [...entry.verify.matchAll(/npm run ([\w:.-]*[\w])/g)].map((match) => match[1]).filter((name) => !scripts.has(name));
  return [...tests, ...npm.map((name) => `npm run ${name}`)];
}

const normal = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Every problem with the ledger, as plain sentences; an empty list means it is valid. */
export function ledgerProblems(ledger, checks = repoChecks()) {
  const problems = [];
  const changes = ledger.changes ?? [];
  if (changes.length < MIN_CHANGES) problems.push(`${changes.length} changes; at least ${MIN_CHANGES} are required`);
  const seen = { change: new Map(), metric: new Map() };
  changes.forEach((entry, index) => {
    const expected = `SM2-${String(index + 1).padStart(3, "0")}`;
    if (entry.id !== expected) problems.push(`entry ${index + 1} has id ${entry.id}, expected ${expected}`);
    for (const field of FIELDS) if (typeof entry[field] !== "string" || !entry[field].trim()) problems.push(`${entry.id}: ${field} is empty`);
    if (!MILESTONES.includes(entry.milestone)) problems.push(`${entry.id}: unknown milestone ${entry.milestone}`);
    if (!BASELINE_KINDS.includes(entry.baselineKind)) problems.push(`${entry.id}: unknown baseline kind ${entry.baselineKind}`);
    if (entry.status !== undefined && !STATUSES.includes(entry.status)) problems.push(`${entry.id}: unknown status ${entry.status}`);
    if (entry.status && entry.status !== "delivered" && !entry.statusNote?.trim()) problems.push(`${entry.id}: a ${entry.status} row needs a statusNote saying what is left`);
    if (!Array.isArray(entry.scorecard) || entry.scorecard.some((n) => !Number.isInteger(n) || n < 1 || n > 12)) problems.push(`${entry.id}: scorecard must list measures 1-12`);
    if (/^\s*(works|looks|is fine) in dark mode/i.test(entry.change ?? "")) problems.push(`${entry.id}: "works in dark mode" alone is not a change`);
    if (!/(tests\/|npm run|audit)/.test(entry.verify ?? "")) problems.push(`${entry.id}: verify must name a test, an npm script or an audit`);
    if (entry.status === "delivered") for (const check of missingChecks(entry, checks)) problems.push(`${entry.id}: delivered, but its check ${check} does not exist`);
    for (const key of ["change", "metric"]) {
      const value = normal(entry[key] ?? "");
      if (seen[key].has(value)) problems.push(`${entry.id}: same ${key} as ${seen[key].get(value)}`);
      seen[key].set(value, entry.id);
    }
  });
  for (const area of REQUIRED_AREAS) {
    const count = changes.filter((entry) => entry.area === area).length;
    if (count < 3) problems.push(`area "${area}" has ${count} changes; at least 3 are required`);
  }
  for (let measure = 1; measure <= 12; measure += 1) {
    const count = changes.filter((entry) => entry.scorecard?.includes(measure)).length;
    if (count < 5) problems.push(`scorecard measure ${measure} is moved by ${count} changes; at least 5 are required`);
  }
  return problems;
}

/** The ledger IDs each milestone section of the plan lists on its "**Ledger" line. */
export function planLedgerIds(plan) {
  const lists = {};
  for (const milestone of MILESTONES) {
    const section = plan.split(/\n### /).find((part) => part.startsWith(`${milestone}:`));
    const line = section?.split("\n").find((text) => text.startsWith("**Ledger"));
    lists[milestone] = line ? expandRanges(line) : null;
  }
  return lists;
}

export function planProblems(ledger, plan) {
  const problems = [];
  const lists = planLedgerIds(plan);
  const listedIn = new Map();
  for (const milestone of MILESTONES) {
    if (!lists[milestone]) { problems.push(`the plan's ${milestone} section has no **Ledger line`); continue; }
    for (const id of lists[milestone]) {
      if (listedIn.has(id)) problems.push(`${id} is listed under ${listedIn.get(id)} and ${milestone}`);
      listedIn.set(id, milestone);
    }
  }
  for (const entry of ledger.changes) {
    if (!listedIn.has(entry.id)) problems.push(`${entry.id} is not listed in any milestone of the plan`);
    else if (listedIn.get(entry.id) !== entry.milestone) problems.push(`${entry.id} is ${entry.milestone} in the ledger but listed under ${listedIn.get(entry.id)} in the plan`);
  }
  for (const id of listedIn.keys()) if (!ledger.changes.some((entry) => entry.id === id)) problems.push(`the plan lists ${id}, which is not in the ledger`);
  return problems;
}

const label = (n) => `SM2-${String(n).padStart(3, "0")}`;

/** Every ID on a plan line, with "SM2-002 to SM2-004" expanded to the three IDs. */
export function expandRanges(text) {
  const ids = [];
  for (const [, from, to] of text.matchAll(/SM2-(\d{3})(?: to SM2-(\d{3}))?/g)) {
    for (let n = Number(from); n <= Number(to ?? from); n += 1) ids.push(label(n));
  }
  return ids;
}

/** "SM2-001, SM2-002 to SM2-004" style ranges for the plan's milestone lines. */
export function idRanges(ids) {
  const numbers = ids.map((id) => Number(id.slice(4))).sort((a, b) => a - b);
  const parts = [];
  for (let i = 0; i < numbers.length; i += 1) {
    let j = i;
    while (j + 1 < numbers.length && numbers[j + 1] === numbers[j] + 1) j += 1;
    parts.push(j > i ? `${label(numbers[i])} to ${label(numbers[j])}` : label(numbers[i]));
    i = j;
  }
  return parts.join(", ");
}

const cell = (text) => String(text).replace(/\|/g, "\\|").replace(/\n/g, " ");
const shortSource = (source) => source
  .replace(/docs\/story-mode-v2-performance\.md/g, "[perf]")
  .replace(/docs\/story-mode-v2-scorecard\.md, measure (\d+)/g, "[SC $1]");

const count = (list, key) => {
  const counts = new Map();
  for (const entry of list) counts.set(entry[key], (counts.get(entry[key]) ?? 0) + 1);
  return counts;
};

/** The owner-readable Markdown, rendered from the JSON. */
export function renderLedger(ledger) {
  const changes = ledger.changes;
  const areas = [...new Set(changes.map((entry) => entry.area))];
  const byMilestone = count(changes, "milestone");
  const byArea = count(changes, "area");
  const byKind = count(changes, "baselineKind");
  const out = [];
  out.push("# Story Mode v2: the change ledger", "");
  out.push("<!-- Rendered from docs/story-mode-v2-changes.json by `node scripts/story/story-change-ledger.mjs --write`. Edit the JSON, not this file. -->", "");
  // The running status: a short list kept in the JSON's `status` (the newest first), so the top of the ledger says where
  // the work stands today.
  if (ledger.status?.length) {
    out.push("## Where it stands", "");
    for (const line of ledger.status) out.push(`- ${line}`);
    out.push("");
  }
  out.push("Owner (Tommy), Dec 7: \"For story mode v2, I want to see at least a hundred measurable changes. This is not a",
    "fix or an update; this is a true v2. It needs to have dramatically improved performance. It needs to be significantly",
    "better in every aspect that's measurable.\"", "");
  out.push("**Version 3, Dec 11: critique folded in.** A playable vertical slice (M1.5) now comes before engine breadth; M2",
    "is split into M2a (the loop is playable, with the hand-off to the second lead) and M2b (polish); new rows cover board",
    "topologies and objectives, pre-roll dice decisions, World Changes outside Story Mode, the Story loan, package format",
    "gaps and save-migration gaps.", "");
  out.push("**Version 2, Dec 11: re-aimed at the owner's Saga vision** (third-person arcs, battling as the protagonist, a real",
    "board per chapter with dice and a travelling peg, lots of events, growth inside a chapter, Gold Stars, World",
    "Changes). The framework is `docs/story-mode-v2-framework.md`, which supersedes the Dec 7 plan where they differ. Rows",
    "that still fit from version 1 are kept with their measured baselines; rows tied to the rejected risky/safe lanes,",
    "Hall Passes and act sheets are gone.", "");
  out.push(`**${changes.length} changes**, each a distinct thing you will see or a number we measure, with today's value (v1), the`,
    "v2 target, the build that delivers it and how we check it. The plan is `docs/story-mode-v2-framework.md`; each milestone",
    "there lists its ledger IDs. The same data is in `docs/story-mode-v2-changes.json` for automated checks", "(`tests/story/story-change-ledger.test.mjs`).", "");
  out.push("## How to read it", "");
  out.push("- **v1** is today's Story Mode: **measured** with `npm run measure:story` ([perf] = `docs/story-mode-v2-performance.md`,",
    "  phone profile: iPhone 13, 4x CPU, Fast 3G, median of 5) or the scorecard rubric ([SC n] = measure n of",
    "  `docs/story-mode-v2-scorecard.md`); **counted** from the v1 code (the file is named); or **absent** when v1 has no such",
    "  feature.",
    "- **Target** is the v2 number. Where a performance budget tightens build by build, the staged budgets are in brackets;",
    "  **M** is the build where the final target is met (M1 engine core and the demo chapter, M1.5 the playable vertical",
    "  slice on a phone, M2a the loop playable across Arc 1 and the hand-off to Arc 2, M2b phone polish, M3 connected arcs",
    "  and World Changes, M4 juice, auto-play and coming back).",
    "- **Checked by** names the test, the npm script or the browser audit. `npm run audit:story` is the scripted browser",
    "  pass added in M2: phones at 360 x 780, 390 x 844 and 430 x 932, phone landscape, tablet portrait (820 x 1180)",
    "  and desktop (1440 x 900), each in light **and** dark, plus phone dark with reduced motion. Test files that do not",
    "  exist yet are written in the build that delivers the change.",
    "- **No padding.** Two views of one change (raw and gzip bytes, open and close, taps and seconds on one path) are one",
    "  row. The scorecard's twelve scores are outcomes of these rows, not rows themselves: the last column says which",
    "  scorecard measures a row moves. \"Works in dark mode\" alone is never a row; every row is verified in both themes.",
    "- **Status** is filled in when a row's build has run: **delivered**, **partial** (the note says what is left) or **open**",
    "  (not built yet, with the reason). A row with no status belongs to a build that has not run.", "");
  out.push("## Totals", "");
  out.push("| Build | Changes |", "|---|---:|");
  for (const milestone of MILESTONES) out.push(`| ${milestone} | ${byMilestone.get(milestone) ?? 0} |`);
  out.push(`| **All** | **${changes.length}** |`, "");
  out.push("| Area | Changes |", "|---|---:|");
  for (const area of areas) out.push(`| ${area} | ${byArea.get(area)} |`);
  out.push("");
  out.push(`v1 baselines: ${byKind.get("measured") ?? 0} measured, ${byKind.get("counted from code") ?? 0} counted from code, ${byKind.get("absent") ?? 0} absent in v1.`, "");
  out.push("| Build | Delivered | Partial | Open | Not yet built |", "|---|---:|---:|---:|---:|");
  for (const milestone of MILESTONES) {
    const rows = changes.filter((entry) => entry.milestone === milestone);
    const counted = (status) => rows.filter((entry) => entry.status === status).length;
    out.push(`| ${milestone} | ${counted("delivered")} | ${counted("partial")} | ${counted("open")} | ${rows.filter((entry) => !entry.status).length} |`);
  }
  out.push("");
  out.push("| Scorecard measure | Rows that move it |", "|---|---:|");
  SCORECARD.forEach((name, index) => out.push(`| ${index + 1}. ${name} | ${changes.filter((entry) => entry.scorecard.includes(index + 1)).length} |`));
  out.push("");
  for (const area of areas) {
    out.push(`## ${area}`, "");
    out.push("| ID | Change | Metric | v1 | v2 target | M | Checked by | SC | Status |", "|---|---|---|---|---|---|---|---|---|");
    for (const entry of changes.filter((item) => item.area === area)) {
      const v1 = `${entry.baseline} (${entry.baselineKind}; ${shortSource(entry.baselineSource)})`;
      const target = entry.interim ? `${entry.target} [${entry.interim}]` : entry.target;
      const status = entry.status ? `${entry.status}${entry.statusNote ? `: ${entry.statusNote}` : ""}` : "-";
      out.push(`| ${entry.id} | ${cell(entry.change)} | ${cell(entry.metric)} | ${cell(v1)} | ${cell(target)} | ${entry.milestone} | ${cell(shortSource(entry.verify))} | ${entry.scorecard.join(", ") || "-"} | ${cell(status)} |`);
    }
    out.push("");
  }
  return out.join("\n");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const ledger = loadLedger();
  const problems = [...ledgerProblems(ledger), ...planProblems(ledger, readFileSync(PLAN_MD, "utf8"))];
  if (process.argv.includes("--write")) writeFileSync(LEDGER_MD, renderLedger(ledger));
  if (process.argv.includes("--ranges")) for (const milestone of MILESTONES) console.log(milestone, idRanges(ledger.changes.filter((entry) => entry.milestone === milestone).map((entry) => entry.id)));
  if (problems.length) { console.error(problems.join("\n")); process.exit(1); }
  console.log(`${ledger.changes.length} changes; ledger and plan agree.`);
}
