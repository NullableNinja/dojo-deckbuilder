// The Fundamentals' intro line (P2-10, and the copy half of P2-04): exams pay Merit from the round the payroll needs, and
// Kata Problems are called optional only once they are open.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fundamentalsIntro } from "../../app/learn/fundamentals-intro.ts";

test("the intro names the rounds an exam needs to pay, from data", () => {
  assert.match(fundamentalsIntro({ rounds: 3, kataLevel: 6, kataOpen: false }), /^Exams earn Merit when the bout goes 3 rounds or more\./);
  assert.match(fundamentalsIntro({ rounds: 4, kataLevel: 6, kataOpen: true }), /goes 4 rounds or more/);
});

test("locked Kata Problems name their level; only open ones are optional practice", () => {
  const locked = fundamentalsIntro({ rounds: 3, kataLevel: 6, kataOpen: false });
  assert.match(locked, /Kata Problems open at Clearance Level 6\./);
  assert.doesNotMatch(locked, /optional/);
  assert.match(fundamentalsIntro({ rounds: 3, kataLevel: 6, kataOpen: true }), /Kata Problems are optional practice\./);
});

test("the page shows the whole intro: no toggle, so a phone never clamps the rounds an exam needs to pay", () => {
  const page = readFileSync(new URL("../../app/learn/fundamentals-page.tsx", import.meta.url), "utf8");
  assert.match(page, /<p className="page-hero-intro">\{fundamentalsIntro\(/);
  assert.doesNotMatch(page, /<HeroIntro>/);
});
