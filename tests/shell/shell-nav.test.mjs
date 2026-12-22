// The shell (docs/design/nav-shell/plan.md, M3): the top bar's back arrow and brand, the badge's account words, and
// the clean-up of the old header, drawer and thumb-bar styles. The in-browser checks (aria-current, 44px targets, no
// sideways scroll at 320/390/820/1440 in both themes) are scripts/check/shell-check.mjs, run against a build.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { badgeAccount, badgeSentence, badgeWord } from "../../app/platform/agent-badge.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the badge says where the file lives, in words, for every cloud state", () => {
  assert.equal(badgeAccount({ configured: false, framed: false, state: "off" }), "local");
  assert.equal(badgeAccount({ configured: true, framed: true, state: "signed-out" }), "framed");
  assert.equal(badgeAccount({ configured: true, framed: false, state: "signed-out" }), "out");
  assert.equal(badgeAccount({ configured: true, framed: false, state: "synced" }), "in");
  assert.equal(badgeAccount({ configured: true, framed: false, state: "working" }), "in");
  assert.equal(badgeAccount({ configured: true, framed: false, state: "offline" }), "attention");
  assert.equal(badgeAccount({ configured: true, framed: false, state: "attention" }), "attention");
  assert.equal(badgeWord("out", "signed-out"), "Not on file");
  assert.equal(badgeWord("in", "synced"), "On file");
  assert.equal(badgeWord("local", "off"), "Saved here");
  assert.equal(badgeWord("attention", "offline"), "Offline");
  assert.equal(badgeWord("attention", "attention"), "Needs a look");
  for (const account of ["local", "framed", "out", "in", "attention"]) assert.ok(badgeSentence(account, "attention").length > 10, account);
});

test("the back arrow goes to the tab that owns the page; a tab's own page shows the brand", async () => {
  const { backRoute: back, isTabRoot: root } = await import("../../app/shell/site-navigation.ts");
  assert.equal(back({ page: "fieldtest" }).page, "playtest");
  assert.equal(back({ page: "collection" }).page, "cards");
  assert.equal(back({ page: "personnel" }).page, "campaigns");
  assert.equal(back({ page: "daily" }).page, "today", "Today's desks go back to Today");
  assert.equal(back({ page: "today" }).page, "playtest", "Today is Play's (Dec 18): its back arrow goes to Play");
  assert.equal(back({ page: "rules" }).page, "home", "the Desk's pages go Home");
  assert.equal(back({ page: "settings" }).page, "home", "the ID card's pages go Home");
  for (const page of ["home", "campaigns", "playtest", "cards"]) assert.ok(root({ page }), page);
  assert.ok(!root({ page: "fieldtest" }));
});

const CSS_FILES = [...readdirSync(new URL("../../app", import.meta.url), { recursive: true }).filter((name) => name.endsWith(".css")).map((name) => `app/${name}`)];
const OLD_SHELL = /\.(site-header|header-inner|header-actions|header-tool|header-play|profile-menu-button|header-career-[\w-]+|index-button[\w-]*|reading-progress|gameplay-menu-tab|thumb-bar[\w-]*|dojo-index[\w-]*|dojo-directory[\w-]*|dojo-floor[\w-]*|mobile-menu[\w-]*|menu-scrim|search-palette[\w-]*|global-results?)(?![\w-])|data-menu-state/;

test("the old header, profile button, thumb bar, Index drawer and search palette styles are gone from every stylesheet", () => {
  for (const file of CSS_FILES) {
    const hits = read(file).split("\n").filter((line) => OLD_SHELL.test(line));
    assert.deepEqual(hits, [], file);
  }
  const app = read("app/shell/companion-app.tsx");
  for (const gone of ["site-header", "thumb-bar", "reading-progress", "gameplay-menu-tab", "header-play", "index-button"]) assert.ok(!app.includes(gone), gone);
});

test("the shell styles use tokens and one cascade layer", () => {
  const css = read("app/shell/shell.css").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(read("app/ui/globals.css"), /^@layer reset, tokens, base, components, utilities, responsive, shell;/m);
  assert.equal((css.match(/@layer /g) ?? []).length, 1, "one shell layer block");
  assert.match(css, /^@layer shell \{/m);
  const hex = css.split("\n").filter((line) => /#[0-9a-f]{3,8}\b/i.test(line));
  assert.deepEqual(hex.map((line) => line.trim().split(":")[0]), ["--pf-shell-on-stage"], "colours come from tokens");
  assert.doesNotMatch(css, /green|#0[0-9a-f]{2}[0-9a-f]0/i, "green stays a guard semantic, never chrome");
  // Layers on the page use the one scale; a single digit only orders the parts inside one component.
  for (const value of css.matchAll(/z-index:\s*([^;]+);/g)) assert.match(value[1], /var\(--pf-z-|^\d$|^100$/, value[0]);
});

test("Settings stays behind the Field Agent badge: no standalone Settings control in the shell", () => {
  for (const file of ["app/shell/shell-bar.tsx", "app/shell/shell-top.tsx"]) assert.doesNotMatch(read(file), /settings/i, file);
});

test("the open ID card sits over the auto-battle pop-up and under the Thumb Tabs bar", () => {
  const shell = read("app/shell/shell.css");
  const z = (name) => Number(shell.match(new RegExp(`--pf-z-${name}: (\\d+);`))[1]);
  const dock = Number(read("app/mat/live-bout.css").match(/\.live-dock \{[^}]*?z-index: (\d+);/)[1]);
  assert.match(shell, /\.shell-top:has\(\.agent-card\[open\]\) \{ z-index: var\(--pf-z-top-open\); \}/);
  assert.ok(z("top-open") > dock && z("top-open") < z("bar"), `top bar while open ${z("top-open")}, pop-up ${dock}, bar ${z("bar")}`);
});

// M8: quiet page tabs and the two lanes (docs/design/nav-shell/plan.md, M8).
const rule = (css, selector) => { const start = css.indexOf(`${selector} {`); return start < 0 ? "" : css.slice(start, css.indexOf("}", start)); };

test("page tabs are quiet: plain labels with an ink-blue underline, no folder tabs or ember edges", () => {
  const globals = read("app/ui/globals.css");
  const tab = rule(globals, "  .page-tabs button");
  assert.match(tab, /background: transparent/);
  assert.match(tab, /border-bottom: 3px solid transparent/);
  assert.doesNotMatch(tab, /border-radius: 8px 8px 0 0|--pf-action/);
  assert.match(rule(globals, "  .page-tabs button.is-on"), /border-bottom-color: var\(--pf-blue-line\)/, "the ink-blue rule, blue at night too (W2-24)");
  assert.doesNotMatch(rule(globals, "  .page-tabs button.is-on"), /--pf-action/, "no ember edge on the open tab");
  const tabs = read("app/ui/page-tabs.tsx");
  // An overflowing row pages anywhere. On phones, sticky and explicitly named strips also page from five topics.
  assert.match(tabs, /const steps = pager && showsSteps\(tabs\.length, overflowing, \(sticky \|\| Boolean\(nameCurrent\)\) && phoneStrip\)/);
  assert.match(read("app/shell/shell.css"), /\.page-tabs--desk \.page-tabs \[role="tab"\]/, "only the Desk keeps the paper-tab look");
});

test("one toast lane at the top under the top bar; the bottom belongs to the bar and the pop-up", () => {
  const shell = read("app/shell/shell.css");
  assert.match(shell, /\.paper-toast-stack \{\s*z-index: var\(--pf-z-toasts\); top: calc\(var\(--pf-mobile-header-space\) \+ 8px\)/);
  assert.match(shell, /\.site-frame--match \.paper-toast-stack \{ top: auto;/, "in a live match notes keep to the bottom, clear of the HUD");
  // Outside a live mat no stylesheet sends the toasts back to the bottom lane.
  for (const file of CSS_FILES.filter((path) => path !== "app/shell/shell.css" && path !== "app/ui/globals.css")) {
    for (const line of read(file).split("\n").filter((text) => text.includes(".paper-toast-stack {"))) assert.match(line, /playtest-shell|site-frame--match|data-shows-(live|engine)-mat\]/, `${file}: ${line.trim()}`);
  }
  assert.match(shell, /\.site-frame \{ padding-bottom: calc\(var\(--pf-thumb-bar-space\) \+ var\(--pf-fab-overhang\) \+ var\(--pf-dock-space, 0px\)\); \}/, "the page foot clears the bar and the pop-up");
  assert.match(read("app/mat/live-bout.css"), /@media \(max-width: 1099px\) \{\s*\/\*[^*]*\*\/\s*\.live-dock \{[^}]*var\(--pf-thumb-bar-space/, "the pop-up stands above the bar wherever the bar shows");
  assert.match(read("app/mat/live-bout-dock.tsx"), /querySelector<HTMLElement>\("\.shell-bar"\)/, "the pop-up measures the shell's bar");
});

test("the Card Forge builder puts the Thumb Tabs bar and its space aside on phones, as it did the old bar", () => {
  const forge = read("app/forge/card-forge.css");
  const phoneMedia = "@media (max-width: 860px), (max-width: 1000px) and (max-height: 500px) and (orientation: landscape) {";
  const phone = forge.slice(forge.lastIndexOf(phoneMedia, forge.indexOf(".forge-dock.is-fixed {")));
  assert.match(phone, /:root\[data-shows-forge-builder\] \{ --pf-shell-bar: 0px; \}/);
  assert.match(phone, /\.site-frame\[data-shows-forge-builder\] \.shell-bar, body\[data-shows-forge-builder\] \.back-to-top \{ display: none; \}/);
});

test("the site footer is drawn only at desktop width; on phones its lines close the Desk (decision 271)", async () => {
  const { COLOPHON, SHELL_DESKTOP_QUERY } = await import("../../app/shell/site-navigation.ts");
  const app = read("app/shell/companion-app.tsx");
  const desk = read("app/shell/desk.tsx");
  const shell = read("app/shell/shell.css");
  const styles = read("app/ui/globals.css");
  // One breakpoint: the width where the shell's desktop styles start is the width where the footer appears.
  const rail = SHELL_DESKTOP_QUERY.match(/min-width: (\d+)px/)[1];
  assert.match(shell, new RegExp(`Desktop \\(${rail}\\+\\)[^\\n]*\\n(?:\\s*[^@\\n]*\\n)*?\\s*@media \\(min-width: ${rail}px\\)`), "desktop starts at the footer's width");
  // Phone width: not rendered at all. Desktop width: rendered, as before.
  assert.match(app, /const footer = useMediaQuery\(SHELL_DESKTOP_QUERY\);/);
  assert.match(app, /\{footer && <footer className="site-footer">/);
  assert.equal((app.match(/<footer className="site-footer"/g) ?? []).length, 1, "one footer, behind the desktop query");
  // Everything the footer carried is reachable on a phone: it has no links, and its words are on the Desk.
  const footer = app.slice(app.indexOf('<footer className="site-footer"'), app.indexOf("</footer>"));
  assert.doesNotMatch(footer, /<a |href=|onClick=/, "the footer carries no links that a phone would lose");
  assert.match(footer, /\{COLOPHON\.motto\}[\s\S]*\{COLOPHON\.filing\}/);
  assert.match(desk, /const wide = useMediaQuery\(SHELL_DESKTOP_QUERY\);/);
  assert.match(desk, /!wide && <p className="desk-colophon">[^\n]*\{COLOPHON\.motto\}[^\n]*\{COLOPHON\.filing\}/);
  assert.ok(COLOPHON.motto.length > 10 && COLOPHON.filing.length > 10);
  // No page padding left over for a phone footer; the page foot still clears the bar and the auto-battle lane.
  const narrowFooter = /@media \(max-width: (\d+)px\)[^@]*?\.(site-footer|footer-inner)\b/g;
  for (const match of styles.matchAll(narrowFooter)) assert.ok(Number(match[1]) >= Number(rail), `a phone-only footer rule is dead at ${match[1]}px`);
  assert.match(shell, /\.site-frame \{ padding-bottom: calc\(var\(--pf-thumb-bar-space\) \+ var\(--pf-fab-overhang\) \+ var\(--pf-dock-space, 0px\)\); \}/);
});

test("closing the Desk puts focus back on a control at once, at every width", () => {
  const app = read("app/shell/companion-app.tsx");
  assert.match(app, /useLayoutEffect\(\(\) => \{\s*if \(desk \|\| !deskFocusReturn\.current\) return;/, "in the commit that removes the Desk, not a later frame");
  assert.doesNotMatch(app, /requestAnimationFrame\(\(\) => \(opener\?\.isConnected/, "no frame-late focus return");
  assert.match(app, /element !== document\.body && element\.getClientRects\(\)\.length > 0/, "never back to the page body or a hidden control");
  assert.match(app, /querySelectorAll<HTMLElement>\("\.shell-tab--desk, \.shell-match-tab"\)\]\.find\(shown\)/, "else the Desk tab on screen");
});

test("Escape closes the Desk wherever focus is, but never under a sheet or dialog open above it", () => {
  const desk = read("app/shell/desk.tsx");
  assert.match(desk, /window\.addEventListener\("keydown", listen\)/, "listens on the window, not only inside the Desk");
  assert.match(desk, /event\.defaultPrevented \|\| document\.querySelector\("dialog\[open\]"\)\) return;/, "a sheet or dialog above it handles its own Escape");
  assert.doesNotMatch(desk, /onKeyDown=\{onKeyDown\}/);
});

test("raised PLAY is never covered by the open Desk sheet (the bar stacks over it while the Desk is open)", () => {
  const css = read("app/shell/shell.css");
  assert.match(css, /:root\[data-shows-desk\] \.shell-bar \{ z-index: calc\(var\(--pf-z-desk\) \+ 1\); \}/);
  assert.match(css, /\.shell-tab--play \{\s*height: calc\(var\(--pf-shell-bar\) - 4px\); transform: translateY\(calc\(-1 \* var\(--pf-fab-rise\)\)\);/, "PLAY is the one raised tab (its 12px rise is tests/shell/dock-rule.test.mjs')");
  assert.match(read("scripts/check/shell-check.mjs"), /PLAY covered at/, "the browser check samples PLAY's top edge at 360, 390 and 430");
});

test("the phone's Back closes the Desk and the ID card instead of changing the page behind them (mobile audit shell-1)", () => {
  // The steps themselves run against a stand-in history in tests/shell/overlay-history.test.mjs.
  const hook = read("app/shell/overlay-history.ts");
  assert.match(hook, /const state = \{ \.\.\.\(window\.history\.state \?\? \{\}\), \[OVERLAY_STATE_KEY\]: id \};/, "an open overlay owns one entry at the same address");
  assert.match(hook, /if \(holds\.get\(id\) !== hold \|\| !marked\(\)\) \{ end\(\); return; \}\s*stepBack\(end\);/, "closing in place drops that entry, StrictMode-safe");
  assert.match(hook, /if \(popIsOwn\) \{ mark\(\); return; \}/, "a late step back from the last close never closes an overlay opened since");
  assert.match(hook, /openOverlays\.size === 0\) stepBack\(\)/, "an entry left behind is stepped over");
  assert.match(read("app/shell/use-back-closes.ts"), /return holdOverlayEntry\(id, \(\) => closeRef\.current\(\)\);/);
  assert.match(read("app/shell/routing.ts"), /const \{ \[OVERLAY_STATE_KEY\]: _overlay, \.\.\.rest \}/, "a page reached from an open sheet does not inherit its mark");
  const app = read("app/shell/companion-app.tsx");
  assert.match(app, /useBackCloses\("desk", deskOpen, closeDesk\);/);
  assert.match(app, /useBackCloses\("agent-card", userMenuOpen && cardHoldsBack, closeCard\);/, "held unless a sign-in's arrival opened it (tests/shell/back-closes-sheets.test.mjs)");
  assert.match(app, /useEffect\(\(\) => skipStaleOverlayEntries\(\), \[\]\);/);
});

test("the shell only renders the ID card's lazy boundary when the badge is open", () => {
  const app = read("app/shell/companion-app.tsx");
  assert.match(app, /const AgentCard = .*=> props\.open \? <Suspense fallback=\{null\}><LazyAgentCard \{\.\.\.props\} \/><\/Suspense> : null;/);
  assert.match(app, /<AgentCard open=\{userMenuOpen\}/);
});

test("automatic reprint and series notices stay quiet after a failed import", () => {
  const app = read("app/shell/companion-app.tsx");
  assert.match(app, /catch \(error\) \{\s*softFailure\(label, error\);\s*return \{ default: \(\) => null \};/);
  assert.match(app, /lazyOptional\("reprinted-cards-load", async \(\) => \(await import\("\.\.\/cards\/reprinted-cards"\)\)/);
  assert.match(app, /lazyOptional\("series-celebration-load", async \(\) => \(await import\("\.\.\/collection\/series-celebration-host"\)\)/);
  assert.match(read("app/shell/routes.ts"), /id: "cards", loading: "page", page: lazyWithRetry\(/);
});

// Owner, Dec 17: "I like the mobile look and hate that sidebar." Desktop keeps the phone's shell: the Thumb Tabs bar
// at every width, no left rail and no second nav bar, and the tablet's team sheet on the desktop mat (decision SN-10).
test("desktop keeps the phone's shell: the Thumb Tabs bar at every width, no rail, and the tablet's team sheet", () => {
  const shell = read("app/shell/shell.css");
  const bar = read("app/shell/shell-bar.tsx");
  assert.doesNotMatch(shell, /shell-rail|--pf-shell-rail/, "no rail styles or rail width left in the shell");
  assert.doesNotMatch(bar, /shell-rail|ClearanceFoot/, "the bar draws the five tabs only");
  const desktop = shell.slice(shell.indexOf("@media (min-width: 1100px)"));
  assert.doesNotMatch(desktop.slice(0, desktop.indexOf("\n  }\n")), /--pf-shell-bar: 0px|\.shell-bar \{/, "desktop never hides or moves the bar");
  assert.match(shell, /\.back-to-top \{ bottom: calc\(var\(--pf-thumb-bar-space\)/, "Top clears the bar at every width");
  assert.match(read("app/mat/live-bout.css"), /\.live-dock \{[^}]*bottom: calc\(var\(--pf-thumb-bar-space, 0px\) \+ 22px/, "the Auto pop-up stands above the bar on desktop too");
  const mat = read("app/mat/tablet-mat.css");
  const sheet = mat.slice(mat.indexOf(".roster-sheet-open { display: none; }"));
  assert.match(sheet, /^\.roster-sheet-open \{ display: none; \}\n@media \(min-width: 761px\) \{/, "the Team button shows from tablet width up, desktop included");
});

test("A11Y-K1: focus clears a pinned dock through one token each dock sets, never a repeated number", () => {
  assert.match(read("app/shell/shell.css"), /scroll-padding-bottom: calc\(var\(--pf-thumb-bar-space\) \+ var\(--pf-fab-overhang\) \+ var\(--pf-pinned-dock-height, 0px\) \+ min\(var\(--pf-pinned-dock-height, 0px\) \* 1000, var\(--pf-pinned-bottom\) - var\(--pf-thumb-bar-space\)\)\);/);
  for (const [file, dock] of [["app/ui/globals.css", "[data-shows-pinned-cta]"], ["app/play/friends.css", "[data-shows-friend-start-dock][data-shows-friend-start-dock]"], ["app/play/play-phone.css", "[data-shows-play-phone-launch]"], ["app/forge/card-forge.css", "[data-shows-forge-gold-actions]"], ["app/replay/replay-page.css", "[data-shows-replay-transport]"]]) {
    assert.ok(read(file).includes(`:root${dock} { --pf-pinned-dock-height:`), `${dock} sets the token`);
  }
  assert.doesNotMatch(read("app/play/friends.css"), /scroll-margin-bottom: calc\(var\(--pf-pinned-bottom\)/, "no per-field workaround");
  assert.match(read("scripts/check/shell-check.mjs"), /const otherPhases = Promise\.all\(\[[^\]]*phase\("pinned docks", checkPinnedDocks\)[^\]]*\]\);[\s\S]*\[stands, idleHands, phoneScreens, termChips, dockControls, liveBoutViews, routeMoves, payoffReels\] = await otherPhases;/, "shell:check runs the pinned-dock check and waits for it");
});
