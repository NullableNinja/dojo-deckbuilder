// Internal Audit (app/platform/internal-audit.ts, app/platform/audit-notice.ts, content/audit-notices.json): a guard
// that refuses or corrects an attempt reports its rule; the shell shows that rule's notice, once a visit, and the notice
// never grants or takes anything.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import notices from "../../content/audit-notices.json" with { type: "json" };
import { AUDIT_RULES, reportAudit, watchAudit } from "../../app/platform/internal-audit.ts";
import { auditNoticeFor, auditToast } from "../../app/platform/audit-notice.ts";
import { contractDayForged } from "../../app/result/match-kind-filers.ts";
import { auditRuleForLaunch } from "../../app/play/launch-guard.ts";
import { shellAppSource } from "../helpers/shell-source.mjs";

const read = (file) => readFileSync(new URL(`../../${file}`, import.meta.url), "utf8");

let heard = [];
test.beforeEach(() => { heard = []; watchAudit((rule) => heard.push(rule)); });

test("every rule has three variants of copy, and the copy names no rule the code does not know", () => {
  for (const rule of AUDIT_RULES) assert.deepEqual(notices.notices.filter((n) => n.id === rule).map((n) => n.variant).sort(), [1, 2, 3], rule);
  for (const notice of notices.notices) assert.ok(AUDIT_RULES.includes(notice.id), notice.id);
});

test("each rule is shown once a visit", () => {
  reportAudit("audit-away-clock");
  reportAudit("audit-away-clock");
  reportAudit("audit-seed-rebind");
  reportAudit("audit-seed-rebind");
  assert.deepEqual(heard, ["audit-away-clock", "audit-seed-rebind"]);
});

test("the day picks the variant, so a day always reads the same and the copy rotates", () => {
  const seen = [0, 1, 2, 3].map((day) => auditNoticeFor("audit-clock-rollback", day).variant);
  assert.deepEqual(seen, [1, 2, 3, 1]);
  assert.equal(auditNoticeFor("audit-clock-rollback", 20_000).headline, auditNoticeFor("audit-clock-rollback", 20_000).headline);
});

test("a notice is waiting news: a stamp or a memo, told on a quiet Home, with no action and nothing granted", () => {
  const commendation = auditToast("audit-contract-calendar", 0);
  assert.equal(commendation.kind, "stamp");
  assert.equal(commendation.cosmetic, true);
  assert.match(commendation.eyebrow, /^Internal Audit · /);
  assert.equal(commendation.action, undefined);
  assert.equal(auditToast("audit-overtime", 0).kind, "note", "a memo is a note");
});

test("the Job Board reports only a day it never dealt: not today's, not a bout that crossed midnight", () => {
  assert.equal(contractDayForged("2026-12-18", "2026-12-18"), false);
  assert.equal(contractDayForged("2026-12-17", "2026-12-18"), false);
  assert.equal(contractDayForged("2026-12-16", "2026-12-18"), true);
  assert.equal(contractDayForged("2026-12-19", "2026-12-18"), true, "a day ahead");
  assert.equal(contractDayForged("not-a-day", "2026-12-18"), true);
});

test("a refused launch reports its rule; another day's match does not", () => {
  assert.equal(auditRuleForLaunch("wrong-seed"), "audit-seed-rebind");
  assert.equal(auditRuleForLaunch("unknown-kind"), "audit-launch-paperwork");
  assert.equal(auditRuleForLaunch("locked"), "audit-launch-paperwork");
  assert.equal(auditRuleForLaunch("not-today"), null);
  assert.equal(auditRuleForLaunch(null), null);
});

// Where each rule is reported. Three rules have copy but no guard to report them yet: they are listed, not wired.
const WIRED = {
  "audit-clock-rollback": "app/today/local-day.ts",
  "audit-away-clock": "app/career/away.ts",
  "audit-contract-calendar": "app/result/match-kind-filers.ts",
  "audit-launch-paperwork": "app/play/launch-guard.ts",
  "audit-seed-rebind": "app/play/launch-guard.ts",
  "audit-hiring-tally": "app/ladder/hiring/temp-contract-store.ts",
  "audit-unfiled-bout": "app/ladder/hiring/temp-contract-store.ts",
  "audit-postcard-forgery": "app/play/friend-duel.ts",
};
const NOT_YET_WIRED = ["audit-ledger-mismatch", "audit-receipt-replay", "audit-overtime"];

test("every rule is reported by its guard, or listed as not wired yet", () => {
  assert.deepEqual([...Object.keys(WIRED), ...NOT_YET_WIRED].sort(), [...AUDIT_RULES].sort());
  for (const [rule, file] of Object.entries(WIRED)) assert.match(read(file), new RegExp(`"${rule}"`), `${rule} in ${file}`);
  assert.match(read("app/mat/mat-session.ts"), /reportAudit\(audit\)/, "the mat reports a refused launch");
});

test("the copy stays out of Home's first paint and reaches the page through its toast event", () => {
  const bus = read("app/platform/internal-audit.ts");
  assert.match(bus, /import\("\.\/audit-notice\.ts"\)/, "loaded only when a notice shows");
  assert.doesNotMatch(bus, /^import .*(audit-notice|audit-notices\.json)/m);
  assert.match(bus, /new CustomEvent\(PAPER_FU_TOAST_EVENT/);
  assert.match(shellAppSource(), /addEventListener\(PAPER_FU_TOAST_EVENT/, "the shell shows what the event carries");
});
