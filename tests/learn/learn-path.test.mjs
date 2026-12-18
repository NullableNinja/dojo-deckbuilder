// Design study W1-13: the Learn hub is a training path, not a syllabus. One rail of steps (Orientation Day, the four
// exams, the certificate), each with its examiner's portrait and one state drawn by tokens (passed: a brass Certified
// stamp; open: its own button, the next step's the one ember primary with an ember ring; sealed: a dashed rail, a lock,
// muted text), a meter of the five steps, Orientation listed once, and "Take the exam" launching the same fight as the
// case file (shared app/learn/exam-launch.ts), with the case file one link away (decision 228).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const path = read("app/learn/learn-path.tsx");
const page = read("app/learn/learn-page.tsx");
const css = read("app/learn/learn-page.css");

test("one rail: Quick Start, Orientation, the four exams, the certificate; Orientation listed once", () => {
  assert.match(path, /return \[quickStart, orientationStep, \.\.\.exams, certificate\];/, "Quick Start folded into Learn as its first step (Dec 18)");
  assert.doesNotMatch(page, /page: "quickstart"/, "no second Quick Start link under Practice and reference");
  assert.match(page, /<LearnPath examiner=\{examiner\} problem=\{problem\}/);
  assert.doesNotMatch(page, /learn-lessons|Play Orientation|Start Orientation Day/, "the old syllabus cards and the second Orientation card are gone");
  assert.match(page, /function ResumeLesson\(\)[\s\S]*if \(!lesson\) return null;/, "the separate next-lesson card only resumes a saved fight");
});

test("each step has a portrait and one token-drawn state; only the next step is the ember primary", () => {
  assert.match(path, /const portraitOf = \(examiner: Examiner\) => fighterIllustrationUrl\(/);
  assert.match(path, /const next = steps\.find\(\(step\) => step\.state === "open" && !step\.reading\)\?\.id;/, "the reading never takes the ember from the first fight or exam");
  assert.match(path, /\{step\.action && <div className="learn-step-actions">\{step\.action\(step\.id === next\)\}<\/div>\}/);
  assert.match(path, /aria-current=\{step\.id === next \? "step" : undefined\}/);
  assert.match(css, /\.learn-step-stamp \{[^}]*border: 2px solid var\(--pf-brass-text\);/, "passed: a brass stamp");
  assert.match(css, /\.learn-step\.is-next \.learn-step-node \{ border-color: var\(--pf-action\);/, "next: an ember ring");
  assert.match(css, /\.learn-step\.is-sealed::before, \.learn-step:has\(\+ \.is-sealed\)::before \{ border-inline-start-style: dashed;/, "sealed: a dashed rail");
  assert.match(css, /\.learn-step-lock \{/);
  assert.match(css, /\.learn-step\.is-sealed :is\(h3, p\) \{ color: var\(--pf-muted\); \}/);
  assert.doesNotMatch(css.slice(css.indexOf(".learn-path {")), /#[0-9a-f]{3,6}\b/i, "tokens only");
});

test("a meter of the five steps, and Take the exam is the case file's own launch", () => {
  assert.match(path, /const counted = steps\.filter\(\(step\) => !step\.reading\)\.slice\(0, -1\);/, "the meter counts Orientation and the four exams, not the reading");
  assert.match(path, /action: \(\) => <a className="button ghost" href=\{serializeRoute\(\{ page: "quickstart" \}\)\}>Read Quick Start/);
  assert.match(path, /aria-label=\{`\$\{passed\} of \$\{counted\.length\} steps done`\}/);
  assert.match(path, /onClick=\{\(\) => launchExam\(entry, fighterId, edition\)\}/);
  assert.match(path, /<a className="text-link" href=\{serializeRoute\(\{ page: "fundamentals" \}\)\}>Read the case file<\/a>/);
  assert.match(read("app/learn/fundamentals-page.tsx"), /import \{ examFighterId, examRoster, launchExam, rememberExamFighter \} from "\.\/exam-launch";/, "one launch for both pages");
});

test("a skipped Orientation is open and says Skipped: never Certified, never counted (review NAV-3)", () => {
  assert.match(path, /const orientationDone = orientation === "passed";/);
  assert.match(path, /state: orientationDone \? "passed" : "open", word: orientation === "skipped" \? "Skipped" : undefined,/);
  assert.match(path, /const passed = counted\.filter\(\(step\) => step\.state === "passed"\)\.length;/, "only passed steps fill the meter");
});

test("Quick Start is a quiet reading with a book glyph, and turns Reference once Orientation is passed (review V4)", () => {
  assert.match(path, /word: orientationDone \? "Reference" : "A short read",/);
  assert.match(path, /step\.reading \? <ShellIcon name="story" \/> : <b>✓<\/b>/, "the open-book icon, not a step number");
  assert.doesNotMatch(path, /Read first/);
  assert.match(path, /step\.word \?\? \(step\.id === next \? "Next" : STATE_WORDS\[step\.state\]\)/);
});

test("on a landscape phone the reading is one header link and the rail tightens, so the ember next step is on screen 1 (review V3)", () => {
  assert.match(path, /<a className="learn-path-read text-link" href=\{serializeRoute\(\{ page: "quickstart" \}\)\}>Quick Start · a short read<\/a>/);
  const css = read("app/learn/learn-page.css");
  assert.match(css, /\.learn-path-read \{ display: none; \}/, "one Quick Start link at a time");
  assert.match(css, /@media \(max-height: 500px\) \{[^}]*\.learn-path \{ gap: 6px; \}[\s\S]*?\.learn-step\.is-reading \{ display: none; \}\n\}/);
});
