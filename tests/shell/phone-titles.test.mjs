// W1-15, page titles fit on a 360 phone: below 430px the Field Agent badge is its photo with a brass level tab (its
// words cut every title), and below 380px a long title may take two lines instead of losing its end.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const shell = read("app/shell/shell.css");
const narrow = shell.slice(shell.indexOf("@media (max-width: 429px) {"), shell.indexOf("/* ---------- Tablet (700"));

test("below 430px the badge is its photo and level tab, a 44px+ target, with dark-on-brass type in both themes", () => {
  assert.match(narrow, /\.agent-badge \{ min-width: 48px; padding: 4px; \}/);
  assert.match(narrow, /\.agent-badge-text small \{ display: none; \}/);
  assert.match(narrow, /\.agent-badge-text b \{ position: absolute;[^}]*color: var\(--pf-blue-deep\); background: var\(--pf-brass\);/);
});

test("the level and the save state stay in the badge's accessible name", () => {
  const badge = read("app/platform/agent-badge-button.tsx");
  assert.match(badge, /badgeLabel\(\{ name, level, word, sentence: badgeSentence\(account, cloud\.state\), ticketsWaiting, news \}\)/);
  assert.match(badge, /aria-label=\{label\}/);
});

test("below 380px a title wraps to two lines at 17px rather than being cut", () => {
  assert.match(narrow, /@media \(max-width: 379px\) \{\s*\.shell-title b, \.shell-title b\[data-long\] \{ display: -webkit-box; font-size: 17px;[^}]*-webkit-line-clamp: 2;/);
});
