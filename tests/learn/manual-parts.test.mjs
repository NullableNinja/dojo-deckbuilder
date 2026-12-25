// Parts of a Field Manual entry (the Manual on phones, app-feel audit, Dec 22): a folded term (the Timesheet and Paid
// Time Off in Merit, the Diploma in Clearance Level, NM-1 and NM-10) keeps its own name and gist on a term slip, and
// its link opens the entry at that paragraph (#manual/rewards/merit/timesheet), marked by a brass rule and its name.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MANUAL_ENTRIES, manualEntry } from "../../app/learn/field-manual.ts";
import { parseRoute, serializeRoute } from "../../app/shell/routing.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("a part is a view of its entry under the part's own name and gist", () => {
  const timesheet = manualEntry("merit/timesheet");
  assert.equal(timesheet.id, "merit");
  assert.equal(timesheet.tab, "rewards");
  assert.equal(timesheet.term, "Timesheet");
  assert.equal(timesheet.gist, "How much unattended play pays each day");
  assert.equal(timesheet.part, "timesheet");
  assert.equal(manualEntry("merit").part, undefined, "the entry itself names no part");
  assert.equal(manualEntry("merit/no-such-part"), null, "an unknown part is no link at all");
  assert.equal(manualEntry("clearance-level/diploma").term, "Diploma");
  assert.equal(manualEntry("merit/paid-time-off").term, "Paid Time Off");
});

test("every part opens at a paragraph its entry really has", () => {
  const withParts = MANUAL_ENTRIES.filter((entry) => entry.parts?.length);
  assert.ok(withParts.length >= 2);
  for (const entry of withParts) {
    const paragraphs = entry.meaning.split(/\n\n+/);
    for (const part of entry.parts) assert.ok(paragraphs.some((paragraph) => paragraph.startsWith(part.starts)), `${entry.id}/${part.id}`);
  }
});

test("a part has its own address, and it round-trips", () => {
  const route = { page: "manual", tab: "rewards", entry: "merit", part: "timesheet" };
  assert.equal(serializeRoute(route), "#manual/rewards/merit/timesheet");
  assert.deepEqual(parseRoute("#manual/rewards/merit/timesheet"), route);
  assert.deepEqual(parseRoute("#manual/rewards/merit"), { page: "manual", tab: "rewards", entry: "merit" });
});

test("the slip's Open keeps the part, the payroll's Timesheet and Paid Time Off rows link their parts, and the sheet marks it", () => {
  assert.match(read("app/ui/term.tsx"), /entry: entry\.id, \.\.\.\(entry\.part \? \{ part: entry\.part \} : \{\}\)/);
  assert.match(read("app/career/career-payroll.tsx"), /\{ timesheet: "merit\/timesheet", "timesheet-exempt": "merit\/timesheet", "paid-time-off": "merit\/paid-time-off" \}/);
  const page = read("app/learn/field-manual-page.tsx");
  assert.match(page, /className=\{`manual-meaning\$\{isPart \? " is-part" : ""\}`\}>\{isPart && <b className="manual-part-name">/);
  assert.match(read("app/learn/field-manual-page.css"), /\.manual-meaning\.is-part \{ padding-left: 12px; border-left: 4px solid var\(--pf-brass\);/, "a rule and a name, not colour alone");
});

test("closing a linked entry's sheet brings its row into view and focuses it", () => {
  const page = read("app/learn/field-manual-page.tsx");
  assert.match(page, /if \(id\) requestAnimationFrame\(\(\) => returnToRow\(id\)\);/);
  assert.match(page, /row\.scrollIntoView\(\{ block: "center", behavior: "auto" \}\);\n  row\.focus\(\{ preventScroll: true \}\);/);
  assert.equal((page.match(/data-manual-entry=\{entry\.id\}/g) ?? []).length, 2, "rows and chips both carry it");
});

test("two parts of one entry each keep their own ⓘ in a scope, and Copy link keeps the open part (review, #495)", () => {
  const term = read("app/ui/term.tsx");
  assert.match(term, /const termKey = \(entry: ReturnType<typeof manualEntry>, id: string\) => \(entry \? \(entry\.part \? `\$\{entry\.id\}\/\$\{entry\.part\}` : entry\.id\) : id\);/);
  assert.equal((term.match(/useFirstUse\(termKey\(entry, id\)\)/g) ?? []).length, 2, "the word and the chip both key by part");
  assert.doesNotMatch(term, /useFirstUse\(entry\?\.id \?\? id\)/);
  assert.match(read("app/learn/field-manual-page.tsx"), /serializeRoute\(\{ page: "manual", tab: entry\.tab, entry: entry\.id, \.\.\.\(opened\.named \? \{ part: opened\.named\.id \} : \{\}\) \}\)/);
});

test("a linked part is scrolled to before the sheet is painted, never a frame late, and never smoothly", () => {
  // Test integrity's #669 trace: the part was painted 980px down, off screen, for a frame, then jumped into place.
  const page = read("app/learn/field-manual-page.tsx");
  const hook = page.slice(page.indexOf("function useOpenPart("), page.indexOf("function EntrySheet("));
  assert.match(hook, /const showPart = \(\) => ref\.current\?\.scrollIntoView\(\{ block: "start", behavior: "instant" \}\);/);
  assert.match(hook, /useLayoutEffect\(\(\) => \{ if \(named && ref\.current\?\.closest\("dialog"\)\?\.open\) showPart\(\); \}, \[named\]\);/, "a sheet already open: before paint");
  assert.match(hook, /useEffect\(\(\) => \{ if \(named\) showPart\(\); \}, \[named\]\);/, "a sheet opening: right after its dialog opens, in the same task");
  assert.doesNotMatch(hook, /requestAnimationFrame/, "no frame's delay");
  assert.doesNotMatch(hook, /smooth/, "an instant jump under any motion setting");
  // FileSheet opens its dialog in its own effect, which runs before the page's (a child's effects run first).
  assert.match(read("app/ui/modal-dialog.ts"), /export function useModalDialog\(ref: RefObject<HTMLDialogElement \| null>, open: boolean\) \{\n  useEffect\(\(\) => \{\n    if \(open\) openModal\(ref\.current\); else closeModal\(ref\.current\);/);
});
