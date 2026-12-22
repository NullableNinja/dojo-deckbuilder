// The Story board's focus guard (A11Y-D26): focus a closed sheet or a finished reel drops goes to the dock's next move,
// never to the Autopilot control (keyboard focus there holds Auto). The shell check (scripts/check/reel-watch.mjs)
// plays it in a browser; this pins the wiring.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the board lands dropped focus on its next move, never on the Autopilot control", () => {
  const guard = read("app/story/board-focus.ts");
  assert.match(guard, /root\.querySelector<HTMLElement>\(NEXT_MOVE\) \?\? root\.querySelector<HTMLElement>\(STOP\) \?\? \(last \? root\.querySelector<HTMLElement>\(DOCK_CONTROL\) : null\)/, "the next move, then Stop; the rest only after a frame's retry");
  assert.match(guard, /if \(!target && !retried\) \{ retried = true; frame = window\.requestAnimationFrame\(check\); return; \}/, "Stop may still be leaving a closing reel");
  assert.match(guard, /STOP = "\.saga-stopbar-button:not\(\[aria-disabled='true'\]\)"/, "never a Stop already pressed (#502's status)");
  assert.match(guard, /DOCK_CONTROL = "[^"]*:not\(\[role='radio'\]\):not\(\[aria-pressed\]\):not\(\.saga-autopilot \*\):not\(\.saga-continue \*\)"/, "never a setting: Autopilot holds Auto while it has keyboard focus, and Watch/Brief is a choice");
  assert.doesNotMatch(guard, /saga-autopilot-cue/);
  assert.match(guard, /document\.querySelector\("dialog:modal"\)\) return;/, "an open modal keeps its own focus");
  assert.match(guard, /landFocus\(target\)/, "only on a page the player has used (app/ui/focus-landing.ts)");
  assert.match(read("app/story/story-play.tsx"), /useBoardFocusGuard\(frameRef, onBoard\);/);
});

test("Not now on a first-visit card lands focus on the page's heading, never on <body>", () => {
  const card = read("app/ui/hero-card.tsx");
  assert.match(card, /const heading = card\.current\?\.closest\("\.view-stage"\)\?\.querySelector<HTMLElement>\("h1"\) \?\? null;\s*onDismiss\(\);/, "the heading is found before the card goes");
  assert.match(card, /landFocus\(heading\?\.isConnected \? heading : null\)/);
  assert.match(card, /onClick=\{notNow\}>Not now/);
  assert.match(read("scripts/check/shell-check.mjs"), /checkHeroDismiss\(browser, server\.base, failures\)/, "the shell check presses it on Story and the Ladder");
});
