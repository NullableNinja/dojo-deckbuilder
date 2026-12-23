// Today's Daily Bout on a phone held upright is a screen (mobile app-feel #1, the lead's layout calls of Dec 22): the
// head is one line (the date, what is open, Reward history as a 44px chip) with the tabs under it; the day's house rule
// folds away at the end of the body with the note and the rest of today; Fight is the action row, never pinned. A player
// without Story has no Night Shift, so the Daily Bout (and the screen) stays theirs on weekends too, as intended.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(path, "utf8");
const page = read("app/today/today-page.tsx"), css = read("app/today/today-page.css");

test("the Daily Bout's weekday contract is a screen (and the Jobs and Schedule tabs), only where screens are", () => {
  assert.match(page, /const contractScreen = phoneScreen && tab === "contract" && contractOfTheDay\(date, open\("campaigns"\)\) === "daily-bout";/);
  assert.match(page, /screen=\{contractScreen\}/, "the contract's own screen is the Daily Bout's alone");
  assert.match(page, /\? <PfScreen head=\{head\} action=\{fightRow\}>\{body\}\{actions\}\{recordFold\}\{extras\}<\/PfScreen>/);
  assert.match(page, /className=\{`today-fight\$\{screen \? "" : " pf-pinned-cta"\}`\}/, "never pinned on a screen");
});

test("the head is one line with a Reward history chip; the house rule and the rest of today fold into the body", () => {
  assert.match(page, /<a className="today-rewards-chip" href=\{serializeRoute\(\{ page: "today", schedule: "rewards" \}\)\} aria-label="Reward history"><RewardsIcon \/><\/a>/);
  assert.match(page, /\{memoOfTheDay\(date\)\.id && <details className="reference-disclosure today-memo-fold" onToggle=\{showOpenedFold\}><summary>House rules today<\/summary>\{memo\}<\/details>\}/, "only when there is a memo");
  assert.match(page, /fold\.scrollIntoView\(\{ block: "nearest", behavior: still \? "auto" : "smooth" \}\)/, "an opened fold is brought into the body's view, smooth only where motion is welcome");
  assert.match(page, /<span aria-hidden="true">\{SHORT_DAY\.format\(date\)\}<\/span><span className="sr-only">\{LONG_DAY\.format\(date\)\}<\/span>/, "a short date on the one-line head, the full one for screen readers");
  assert.match(page, /\{remaining \? `\$\{remaining\} open` : "All done"\}<\/span><span className="sr-only">\{openSentence\}<\/span>/);
  assert.match(css, /\.today-page\.is-screen \.today-head \.eyebrow \{ flex: none; margin: 0; white-space: nowrap; \}/, "the date never wraps");
  assert.match(page, /\{!screen && memo\}\n\s*\{!screen && alsoToday\}/, "elsewhere the memo and the list stay where they were");
  assert.match(css, /\.today-page\.is-screen \.today-head \{ display: flex;/);
  assert.match(css, /\.today-rewards-chip \{[^}]*width: 44px; height: 44px;/);
});
