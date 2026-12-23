// The nightly Auto soak's player (docs/decisions/soak/auto-soak.md): plays one page on Auto the way the owner does,
// answering only the stops Auto leaves to a person, by keyboard, and fails on what a player would call stuck:
//   - no visible progress (the page's words and focus unchanged) for more than STUCK_MS;
//   - focus left on <body> at a stop;
//   - a stop that never resolves: the same stop answered MAX_ANSWERS times in a row and still there.
// A page error is recorded by the caller (auto-soak.mjs), which owns the page. Pure apart from the page it drives.

/** Unchanged this long, the page is at a stop (Auto is waiting for the player), not between two beats. */
export const STOP_MS = 2500;
/** No visible progress for longer than this is a stuck screen (the lead's brief: 60 s). */
export const STUCK_MS = 60_000;
/** The same stop answered this many times in a row and still on screen never resolves. */
export const MAX_ANSWERS = 5;
const POLL_MS = 400;

/** What the player sees, sampled in the page: its words and focus (progress), and the stop's name and its buttons. */
function viewOf() {
  const shown = (node) => { const box = node.getBoundingClientRect(); return box.width > 0 && box.height > 0; };
  const active = document.activeElement;
  const focusLost = !active || active === document.body || !active.isConnected;
  const dialogs = [...document.querySelectorAll("dialog[open]")].filter(shown);
  const top = dialogs.at(-1);
  const heading = (top ?? document.querySelector(".view-stage"))?.querySelector("h1, h2, h3")?.textContent.trim() ?? "";
  const buttons = [...(top ?? document).querySelectorAll("button:not(:disabled)")].filter(shown).map((button) => button.textContent.trim().replace(/\s+/g, " ").slice(0, 40));
  const focus = focusLost ? "<body>" : `${active.tagName.toLowerCase()} "${(active.textContent || active.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ").slice(0, 40)}"`;
  return { words: document.body.innerText, focus, focusLost, stop: `${top ? "sheet" : "page"} "${heading.slice(0, 60)}": ${buttons.slice(0, 12).join(" · ")}` };
}

/** The first visible, enabled button in `scope` whose words match `pattern`, pressed by keyboard (focus, then Enter). */
export async function press(page, pattern, scope = "body") {
  const button = page.locator(`${scope} button:visible:not(:disabled)`, { hasText: pattern }).first();
  if (!(await button.count())) return false;
  await button.focus();
  await page.keyboard.press("Enter");
  return true;
}

/** As press, once the button shows (a page still loading its desk or mat); throws when it never does. */
export async function pressWhenShown(page, pattern, scope = "body", timeoutMs = 30_000) {
  await page.locator(`${scope} button:visible:not(:disabled)`, { hasText: pattern }).first().waitFor({ state: "visible", timeout: timeoutMs });
  return press(page, pattern, scope);
}

/**
 * Plays until `done(page)` or `limitMs`. `answers` are the player's replies to Auto's stops, tried in order: each
 * `{ name, reply(page) }` returns true when it answered. Focus on <body> is recorded once per stop and play goes on;
 * a stuck screen, a stop that never resolves or the time limit ends the run. Returns its time, stops and failures.
 */
export async function playOnAuto(page, { done, answers, limitMs, log = () => {} }) {
  const started = Date.now();
  const run = { ms: 0, stops: 0, answered: {}, failures: [] };
  let last = null, movedAt = started, waitFrom = started, repeat = { words: null, times: 0 }, lostAt = null;
  for (let ended = false; !ended;) {
    await page.waitForTimeout(POLL_MS);
    if (await done(page)) break;
    const now = Date.now();
    const view = await page.evaluate(viewOf);
    if (view.words !== last?.words || view.focus !== last?.focus) { last = view; movedAt = waitFrom = now; continue; }
    if (now - started > limitMs) { run.failures.push(`did not finish within ${Math.round(limitMs / 1000)} s (at ${view.stop})`); break; }
    if (now - waitFrom < STOP_MS) continue;
    if (now - movedAt > STUCK_MS) { run.failures.push(`no visible progress for ${Math.round((now - movedAt) / 1000)} s at ${view.stop}`); break; }
    if (view.focusLost && lostAt !== movedAt) { lostAt = movedAt; run.failures.push(`focus was left on <body> at ${view.stop}`); }
    const answer = await answerStop(page, answers);
    if (!answer) continue;
    run.stops += 1;
    run.answered[answer] = (run.answered[answer] ?? 0) + 1;
    log(`  stop ${run.stops} (${Math.round((now - started) / 1000)} s): ${answer} at ${view.stop}, focus ${view.focus}`);
    // The same words as at the last answer: nothing moved in between, so the answer did not take.
    repeat = repeat.words === view.words ? { words: view.words, times: repeat.times + 1 } : { words: view.words, times: 1 };
    if (repeat.times >= MAX_ANSWERS) { run.failures.push(`a stop never resolved: answered "${answer}" ${repeat.times} times at ${view.stop}`); ended = true; }
    waitFrom = Date.now();
  }
  run.ms = Date.now() - started;
  return run;
}

/** Tries each answer in order; the name of the one that answered, or null when none applies (Auto is still busy). */
async function answerStop(page, answers) {
  for (const { name, reply } of answers) if (await reply(page)) return name;
  return null;
}
