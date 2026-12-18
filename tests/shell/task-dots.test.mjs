// Design study W1-26: one dot per destination, on the icon, never on a label; a tile whose caption already says the state
// carries no dot; Settings' calm "Saved" is a brass check, not the ember task dot; and the tab that owns the Collection
// counts the packs waiting (once, there, not as a second dot on the Field Agent badge).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { placeById } from "../../app/shell/site-navigation.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the bar's pack count sits on the tab's icon; its work dot in the tab's own corner, one rule for every tab", () => {
  const bar = read("app/shell/shell-bar.tsx");
  assert.match(bar, /<span className="shell-tab-icon"><ShellIcon name=\{tab\.icon\} \/>\{count > 0 && <PackCount count=\{count\} \/>\}<\/span><b>\{tab\.label\}<\/b>\{tab\.icon === tab\.id && <TaskDot tasks=\{dots\(`tab:\$\{tab\.id\}`\)\} className=\{tab\.id === EMBER_TAB \? "task-dot--on-action" : undefined\} \/>\}/, "the dot is the tab's child, inside its link, so its words stay in the tab's name");
  assert.match(bar, /const EMBER_TAB = "play";/);
  assert.match(read("app/ui/task-dot.css"), /\.task-dot--on-action \.task-dot-mark \{ background: var\(--pf-on-action\); box-shadow: 0 0 0 2px var\(--pf-action-deep\); \}/, "on the ember tab the dot is paper ringed in deep ember, not ember on ember (review V1)");
  const css = read("app/shell/shell.css");
  assert.match(css, /\.shell-tab-icon \{ position: relative;/);
  assert.doesNotMatch(css, /\.shell-tab-icon \.task-dot|\.shell-tab--\w+ \.task-dot/, "no icon offset and no per-tab offset: the dot's own corner rule (app/ui/task-dot.css) places it");
  assert.match(css, /  \.shell-tab \{\s*position: relative;/, "the tab is the dot's corner");
  assert.match(read("app/ui/task-dot.css"), /\.task-dot \{ position: absolute; inset-block-start: 4px; inset-inline-end: 4px;/);
  assert.match(css, /\.shell-tab-count \{[^}]*background: var\(--pf-brass\);/, "a pack count is brass, not ember");
  assert.doesNotMatch(css, /agent-badge-dot/);
  assert.doesNotMatch(read("app/platform/agent-badge-button.tsx"), /agent-badge-dot/, "no second ticket dot on the badge");
});

test("the pack count goes to the tab that owns the Collection, read from the place list", () => {
  const app = read("app/shell/companion-app.tsx");
  assert.match(app, /packs=\{\{ tab: placeById\("collection"\)\?\.owner \?\? "", count: ticketsWaiting \}\}/);
  assert.equal(placeById("collection")?.owner, "cards");
});

test("folder tabs use the inline dot; Home's tiles that already say their state carry none; Saved is a brass check", () => {
  assert.match(read("app/ui/page-tabs.tsx"), /<b>\{entry\.label\}\{entry\.tasks && <TaskDot tasks=\{entry\.tasks\} className="task-dot--inline" \/>\}<\/b>/, "beside the label, never a row of its own");
  const home = read("app/home/mobile-dojo-home.tsx");
  assert.doesNotMatch(home, /dot\("review"\)|dot\("jobs"\)/, "\"N attempts left\" and \"N of M open\" already say it");
  // The Settings hero owns its stylesheet (app/shell/settings-hero.css): the check is drawn in the notice's own brass.
  const css = read("app/shell/settings-hero.css");
  const notice = css.match(/\.settings-saved \{[^}]*\}/)[0];
  const check = css.match(/\.settings-saved i \{[^}]*\}/)[0];
  assert.match(notice, /color: var\(--pf-brass-on-ink\)/);
  assert.match(check, /currentColor/);
  for (const rule of [notice, check]) assert.doesNotMatch(rule, /--pf-action/);
});

test("Play's Daily, Jobs and Review links carry their place's dot, so following PLAY's dot lands on one (review V2)", () => {
  const specials = read("app/play/play-setup-specials.ts");
  for (const [id, place] of [["daily", "daily"], ["jobs", "jobs"], ["weekly", "review"]]) assert.match(specials, new RegExp(`id: "${id}", group: "today", place: "${place}",`));
  assert.match(read("app/play/play-phone.tsx"), /\{special\.place && <TaskDot tasks=\{dots\(special\.place\)\} \/>\}<\/button>/);
  assert.match(read("app/play/play-stepper.tsx"), /\{special\.place && <TaskDot className="task-dot--inline" tasks=\{dots\(special\.place\)\} \/>\}<\/button>/);
  assert.match(read("app/shell/companion-app.tsx"), /<TaskDotsContext\.Provider value=\{openWork\.at\}>/);
});
