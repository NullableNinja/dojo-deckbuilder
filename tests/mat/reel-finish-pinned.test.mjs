// The bout reel's finish row stays in view (the UX desk, Dec 22): on a short screen the pop-up reel scrolled its row
// (Carry on, See the report) below the fold, and focus landed on Carry on out of sight. The pop-up's footer is pinned;
// the browser check (scripts/check/reel-finish-check.mjs, in the shell check) measures it at every size and theme.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { REEL_FINISH_SIZES } from "../../scripts/check/reel-finish-check.mjs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the pop-up reel's controls (not an inline reel's) are its pinned footer, opaque, above the stage", () => {
  const css = read("app/mat/bout-reel-dialog.css");
  assert.match(css, /\.bout-reel:not\(\.bout-reel--inline\) \.bout-reel__controls \{ position: sticky; bottom: 0; z-index: 2; background: var\(--pf-surface-raised\); border-top: 1px solid var\(--pf-line\); \}/);
  assert.match(css, /\.bout-reel \{[^}]*max-height: calc\(100dvh - 24px\); padding: 0; overflow: auto;/, "the dialog is the box that scrolls, so its footer pins to it");
});

// Mobile-2 (Dec 23): on a short phone the status strip sat under the pinned controls. On an upright phone or a short
// screen nothing is pinned: the heading, both fighters, the strip, the caption and the controls fit at once, the stage
// taking what the rest leaves, and the browser check fails if any covers another, at any beat, playing or in Step mode.
test("an upright phone or short screen fits the heading, both fighters, the status strip, the caption and the controls at once", () => {
  const css = read("app/mat/bout-reel-dialog.css");
  const upright = "(orientation: portrait) and (max-height: 720px), (orientation: portrait) and (max-width: 600px)";
  const short = css.slice(css.indexOf(`@media ${upright}, (orientation: landscape) and (max-height: 420px) {`));
  assert.ok(css.includes(`@media ${upright} {`), "the upright one-column layout has the same reach");
  assert.ok(read("app/mat/bout-reel-dialog.tsx").includes(`const SHORT_UPRIGHT = "${upright}";`), "and so does the hook that sizes its stage");
  assert.match(short, /\.bout-reel:not\(\.bout-reel--inline\) \.bout-reel__controls \{ position: static;/, "nothing is pinned");
  assert.match(short, /\.reel-status__facts \{ display: flex; flex-wrap: wrap;/, "the strip's facts flow in a row");
  assert.match(short, /\.reel-status__facts > div \{ display: flex; flex: 0 1 auto; align-items: baseline;/, "each label beside its value");
  assert.match(short, /\.bout-reel\[open\] :is\(\.bout-reel__stage, \.reel-standee\) \{ grid-template-rows: minmax\(0, 1fr\); \}\n  \.bout-reel\[open\] \.reel-standee img \{ height: 100%; max-height: 100%; \}/, "each standee fills its stage and never more");
  assert.match(short, /\.bout-reel\[open\] > \.bout-reel__stage \{ height: var\(--reel-stage-room, auto\); min-height: 0; \}/, "the stage takes the room the rest leave");
  assert.match(short, /\.bout-reel\[open\] > \.bout-reel__stage \{ grid-area: stage; position: relative;/, "sideways, the stage keeps its floor and stamps inside it");
  assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ""), /\.reel-status dt \{[^}]*font-size: (?:[0-9]|1[01])px/, "no strip label under 12px is added here");
  const check = read("scripts/check/reel-finish-check.mjs");
  assert.match(check, /function watchedParts\(whole = false\)/);
  assert.match(check, /covers the \$\{parts\[first\]\[0\]\}/, "the check fails on any overlap between the parts");
  assert.match(check, /is drawn over by/, "and on paint that spills over a part");
  assert.match(check, /spills out of the stage/, "each fighter stands inside its stage");
  assert.match(check, /in Step mode at beat \$\{beats \+ 1\}/, "measured at every beat in Step mode as well as playing");
  assert.match(check, /the page scrolls \$\{playing\.pageScroll\}px behind the reel/);
  assert.match(check, /\["heading", [^\]]+\], \["HP plate 1", plates\[0\]\], \["HP plate 2", plates\[1\]\], \["fighter 1", fighters\[0\]\], \["fighter 2", fighters\[1\]\],\n    \["status strip", [^\]]+\], \["caption", [^\]]+\], \["controls", [^\]]+\]\]/, "all eight parts are expected by name");
  assert.match(check, /the \$\{name\} is missing or has no box/, "a missing part fails the size, never passes as clear");
  assert.match(check, /image\.complete && image\.naturalHeight > 0/, "the fighters are measured once their images are decoded");
  assert.deepEqual(REEL_FINISH_SIZES.filter((size) => size.short).map((size) => size.name), ["320x568", "360x640", "844x390"], "page scroll is 0 at the three short sizes");
});

// #630: in Story (its Stop bar above the reel, story.css) an upright reel overflowed by Stay and the ticker, and a scroll
// carried its heading and plates under the bar. Upright the reel never scrolls: the stage leaves Stay and the ticker
// their room down to a floor, below which they scroll on their own; the browser check fails on any scroll at every
// upright size and the tablet, at every beat and at the finish.
test("a pop-up reel never scrolls: Stay and the ticker take their room from the stage, and scroll on their own below its floor", () => {
  const css = read("app/mat/bout-reel-dialog.css"), dialog = read("app/mat/bout-reel-dialog.tsx");
  assert.match(css, /\.bout-reel\[open\] > \.bout-reel__after \{ display: flex;[^}]*max-height: var\(--reel-after-room, none\);[^}]*overflow-y: auto;/, "the trailing rows scroll on their own");
  assert.match(css, /\.bout-reel\[open\] > \.bout-reel__after > :is\(\.bout-reel__slot, \.bout-reel__stay, \.bout-reel__ticker\) \{ display: contents; \}/, "the host's control, Stay and the ticker's button share the row");
  assert.match(dialog, /const shared = reel\.clientHeight - flowEnd\(reel\) \+ stage\.offsetHeight/, "the stage's room counts every row in the flow");
  assert.match(dialog, /Math\.min\(stageFloor\(stage\), shared - Math\.min\(needed, firstRow\(after\)\)\)/, "the stage keeps its floor, the trailing rows their first row");
  assert.match(dialog, /Math\.min\(needed, Math\.max\(firstRow\(after\), room - above - Math\.min\(CONTROLS_KEEP, controlsNeed\(controls\)\)\)\)/, "sideways too, beside the controls, which keep what their rows need");
  assert.match(css, /\.bout-reel\[open\] > \.bout-reel__caption \{ display: -webkit-box; overflow: hidden;[^}]*-webkit-line-clamp: 2;/, "sideways the beat's line keeps to two");
  assert.match(read("app/story/story-auto-continue.css"), /@media \(orientation: landscape\) and \(max-height: 500px\) \{ \.bout-reel__after \.saga-continue-stop-rest \{ display: none; \} \}/, "sideways it reads Stop after");
  assert.match(read("app/story/story-auto-continue.tsx"), /aria-label="Stop after this fight"/, "its name stays whole");
  const sidewaysCheck = read("scripts/check/reel-finish-check.mjs");
  assert.deepEqual(REEL_FINISH_SIZES.filter((size) => size.rowShown).map((size) => size.name), ["360x640", "844x390", "932x430"], "on a short phone, upright or on its side, every trailing-row control is whole on screen (no scrolling inside the reel)");
  assert.match(css, /@media \(orientation: portrait\) and \(max-height: 700px\) \{\n  \/\*[^*]*\*\/\n  \.bout-reel\[open\] > \.bout-reel__caption \{ display: -webkit-box;[^}]*-webkit-line-clamp: 2;/, "upright on the shortest phones the beat's line keeps to two");
  assert.match(sidewaysCheck, /in the trailing row is not whole on screen/);
  assert.match(css, /\.bout-reel\[open\]\[data-fit="beside"\] \{ display: grid; width: min\(1120px, calc\(100vw - 24px\)\);/, "a tablet or desktop reel that outgrows its box is laid out beside its stage, its fighters kept (lead, #671)");
  assert.match(dialog, /\{trailing \|\| beside \? \[controls, after, sideways && strip\] : \[after, controls\]\}/, "and its DOM order follows, so Tab does too");
  assert.match(dialog, /return fighters\.length \? stage\.offsetHeight - Math\.min\(\.\.\.fighters\) \+ FIGHTER_FLOOR : 0;/, "upright the stage's floor is a FIGHTER_FLOOR fighter");
  assert.match(dialog, /const FIGHTER_FLOOR = 200;/);
  assert.match(css, /\.bout-reel\[open\] > \.bout-reel__after \{ grid-area: after; \}/, "sideways, the trailing row sits beside the stage under the controls");
  assert.match(dialog, /\{!inline && <div className="bout-reel__slot" \/>\}\n    \{holding && <AutoCloseBar/, "the host's slot comes first in the trailing row, before Stay");
  assert.match(read("app/story/story-stopbar.tsx"), /const reelRow = phone \? host\.querySelector<HTMLElement>\(":scope > \.bout-reel__after > \.bout-reel__slot"\) : null;/, "on a phone Story's Stop autopilot renders into it");
  const check = read("scripts/check/reel-finish-check.mjs");
  assert.match(check, /the reel scrolls: its rows need/);
  assert.match(check, /at its finish the reel scrolls/);
  assert.deepEqual(REEL_FINISH_SIZES.filter((size) => size.rowWhole).map((size) => size.name), ["390x844", "412x915", "820x1180", "1180x820", "1440x900"], "from 390x844 up the trailing row never scrolls in its own box");
  assert.match(check, /the trailing row scrolls \$\{hidden\}px inside its own box/);
  assert.match(check, /a fighter stands \$\{shortestFighter\}px while the reel plays \(needs \$\{size\.fighter\}\)/, "each size has a fighter minimum");
  assert.deepEqual(REEL_FINISH_SIZES.map((size) => [size.name, size.fighter]), [["320x568", 87], ["360x640", 200], ["360x800", 200], ["390x844", 200], ["412x915", 200], ["844x390", 146], ["932x430", 161], ["1024x510", 170], ["820x1180", 250], ["1180x820", 230], ["1440x900", 250]], "200px upright from 360 wide, and never below main elsewhere");
  const watch = read("app/story/story-watch.tsx");
  assert.match(watch, /\{payLine \? <PayNote words=\{payLine\} \/> : null\}/, "the pay note sits behind a ghost button");
  assert.match(read("app/story/story-auto-continue.tsx"), /aria-expanded=\{open\} aria-controls=\{id\} onClick=\{\(\) => setOpen\(!open\)\}>About pay<\/button>\n    <p id=\{id\} className="saga-note" hidden=\{!open\}>/);
  assert.match(check, /Stop autopilot is not the first stop of the reel's trailing row/, "on a phone Stop comes first in the row");
  assert.match(check, /is clipped by its row/, "and is never clipped or scrolled away");
  assert.match(check, /sticks out of its row/, "nor pushed out of it side to side (the wide bar's centring, Codex on #671)");
  assert.deepEqual(REEL_FINISH_SIZES.filter((size) => size.whole).map((size) => size.name), ["320x568", "360x640", "360x800", "390x844", "412x915", "844x390", "932x430", "1024x510", "820x1180", "1180x820", "1440x900"], "every size");
});

// The UX desk (Dec 23): sideways, the finish-it offer grew the column beside the stage and the stage with it, so the
// fighters and the strip went below the fold. The stage keeps the reel's height less the strip; the controls scroll.
test("sideways, the finish-it offer leaves the stage its height and the controls scroll to reach it", () => {
  const css = read("app/mat/bout-reel-dialog.css");
  const rows = css.indexOf(".bout-reel[open] { grid-template-rows: repeat(6, auto) minmax(0, 1fr) max-content;");
  assert.ok(rows > 0, "sideways, the strip's row is sized by its content: a scroll box an auto row could squeeze to nothing");
  const sideways = css.slice(css.lastIndexOf("@media (orientation: landscape) and (max-height: 420px) {", rows));
  assert.match(sideways, /\.bout-reel\[open\] > \.bout-reel__stage \{ grid-area: stage; position: relative; height: var\(--reel-stage-room, auto\);[^}]*align-self: start; \}/);
  assert.match(sideways, /\.bout-reel\[open\] > \.bout-reel__controls \{ grid-area: controls;[^}]*max-height: var\(--reel-controls-room, none\);[^}]*overflow-y: auto;/);
  const hook = read("app/mat/bout-reel-dialog.tsx");
  assert.match(hook, /const room = Math\.max\(0, Math\.floor\(reel\.clientHeight - strip\.getBoundingClientRect\(\)\.height\)\), above = controls\.offsetTop - head\.offsetTop;/, "the stage's height comes from the reel, not the column beside it");
  const check = read("scripts/check/reel-finish-check.mjs");
  assert.ok(REEL_FINISH_SIZES.find((size) => size.name === "844x390").offer, "the offer is stepped to at 844x390");
  assert.match(check, /the stage went from \$\{before\}px to \$\{after\}px/);
  assert.match(check, /cannot be scrolled into view/);
  assert.match(check, /is \$\{Math\.round\(box\.height\)\}px tall, under 44px/);
  assert.match(check, /the reel ended without the finish-it offer/, "a run that never reaches the offer fails, never passes as clear");
  assert.match(check, /is not in view without scrolling/, "the offer is on screen as it fires");
  assert.match(check, /before Take over/, "the browser check reads the tab order while the offer is up");
  assert.match(check, /no finish-it offer within \$\{MAX_BEATS\} beats/);
  assert.match(check, /the reel was still going after \$\{MAX_BEATS\} beats in Step mode/, "a run that never ends fails, never passes as clear");
  assert.match(hook, /\{\[offer \? choiceRow\("choice-first"\) : null, playback, offer \? null : choiceRow\("choice-last"\)\]\}/, "the offer and its choice come first in the DOM, so Tab reaches them in the order they are seen; the playback row never moves (React would refocus a moved Next beat and scroll the reel)");
  assert.doesNotMatch(css, /\.bout-reel__nudge[^{]*\{[^}]*order:/, "no CSS order: what is seen first is what Tab reaches first");
  assert.match(sideways, /\.bout-reel\[open\] > \.bout-reel__controls\.has-more-after \{ mask-image: linear-gradient\(to bottom,/, "a fade marks more below");
  // Politely and without moving focus: with the round-end line while the reel plays, on its own in Step (reel-offer-spoken.test.mjs).
  assert.match(hook, /<p className="sr-only" aria-live="polite">\{speeds && rate === 0 \? offer \|\| "" : ""\}<\/p>/, "the offer is announced politely, focus stays put");
});

// The shortest phones (the lead, Dec 23): the strip is one line that scrolls on its own, the facts that matter most
// first, a fade on the side with more, a tab stop while there is more, and every fact still read out.
test("on the shortest phones, upright or held sideways, the strip is one sideways line, most important facts first", () => {
  const css = read("app/mat/bout-reel-dialog.css");
  // Sideways too: a second line of facts would take the room the controls beside the stage need (Step's two rows).
  const head = "@media (orientation: portrait) and (max-height: 700px), (orientation: landscape) and (max-height: 420px) {\n  .reel-status { padding: 5px 12px; overflow: auto hidden";
  assert.ok(css.includes(head), "one block for the shortest upright phones and a phone held sideways");
  const shortest = css.slice(css.indexOf(head), css.indexOf("\n}\n", css.indexOf(head)));
  assert.match(shortest, /\.reel-status \{[^}]*overflow: auto hidden; overscroll-behavior-x: contain; touch-action: pan-x;/, "the strip scrolls, never the page");
  assert.match(shortest, /\.reel-status__facts \{ flex-wrap: nowrap;/, "its facts keep to one line");
  for (const [fact, order] of [["momentum", 1], ["belt", 2], ["hand", 3], ["location", 4]]) assert.ok(shortest.includes(`.reel-status__facts > [data-fact="${fact}"] { order: ${order}; }`), `${fact} comes at ${order}`);
  assert.match(shortest, /\.reel-status\.has-more-after \{ mask-image:/);
  assert.match(shortest, /\.reel-status\.has-more-before \{ mask-image:/);
  assert.match(shortest, /\.reel-status:focus-visible \{ outline: 3px solid var\(--pf-focus-on-stage\);/);
  const strip = read("app/mat/bout-reel-dialog.tsx");
  assert.match(strip, /role="group" aria-label="Bout status" tabIndex=\{edges\.start \|\| edges\.end \? 0 : undefined\}/, "a keyboard reaches it while there is more to scroll");
  assert.match(strip, /\["round", "Round",[\s\S]*\["hp", "HP",[\s\S]*\["belt", "Belt",[\s\S]*\["momentum", "Momentum",[\s\S]*\["location", "Location",[\s\S]*\["hand", /, "every fact stays in the strip, in reading order");
});

test("the shell check measures the finish row at the six house sizes, 1180x820, the two shortest phones and two wide phones on their side", () => {
  assert.deepEqual(REEL_FINISH_SIZES.map((size) => size.name), ["320x568", "360x640", "360x800", "390x844", "412x915", "844x390", "932x430", "1024x510", "820x1180", "1180x820", "1440x900"]);
  const shell = read("scripts/check/shell-check.mjs");
  assert.match(shell, /reelFinishes = \(await timed\("reel finish", \(\) => checkReelFinish\(browser, server\.base, failures\)\)\)\.filter\(\(row\) => !\("offerBeat" in row\)\)\.length;/);
  const check = read("scripts/check/reel-finish-check.mjs");
  for (const theme of ['"light"', '"dark"']) assert.ok(check.includes(theme), `both themes: ${theme}`);
  assert.match(check, /focus landed on/, "the focused button must be in view too");
});

test("a sideways phone: rows sized to their text, the column scrolls, the stage stays at the reel's height (Story caps it too)", () => {
  const css = read("app/mat/bout-reel-dialog.css");
  const landscape = css.slice(css.indexOf("@media (orientation: landscape) and (max-height: 500px) {"));
  assert.match(landscape, /\.bout-reel__caption \{ min-height: auto;/, "the K.O. line's row is never squeezed below its text");
  assert.doesNotMatch(landscape, /\.bout-reel__caption \{ min-height: 0;/);
  assert.match(landscape, /overflow: hidden auto; --reel-box-height: calc\(100dvh - 20px\); \}/, "the right column scrolls by touch, not only by focus");
  assert.match(landscape, /\.bout-reel > \.bout-reel__stage \{ grid-column: 1; grid-row: 1 \/ -1; align-self: start; position: sticky; top: 0; height: var\(--reel-box-height\);/);
  assert.match(read("app/story/story.css"), /dialog\.bout-reel:has\(> \.saga-stopbar\) \{[^}]*max-height: calc\(100dvh - var\(--pf-mobile-header-space, 0px\) - 87px\); --reel-box-height: calc\(100dvh - var\(--pf-mobile-header-space, 0px\) - 91px\); \}/, "Story's cap, less the reel's 2px borders");
  assert.match(read("scripts/check/reel-finish-check.mjs"), /the reel's rows draw over each other/, "the browser check reads every row's text at the top and scrolled");
});

// The UX desk (Dec 23): on a phone, Stay and the ticker ("Stop after this fight") sat under the controls yet were the
// reel's first Tab stops, and sideways so was the strip. They come after the controls in the DOM where they sit under
// them, and the browser check fails when any Tab stop comes before one it sits wholly below.
test("on a phone, what sits under the controls comes after them in Tab order", () => {
  const reel = read("app/mat/bout-reel-dialog.tsx");
  assert.match(reel, /const trailing = useMediaQuery\(`\$\{SHORT_UPRIGHT\}, \$\{SHORT_SIDEWAYS\}`\) && !inline;/);
  assert.match(reel, /\{trailing \|\| beside \? \[controls, after, sideways && strip\] : \[after, controls\]\}/, "the DOM order, not CSS order: sideways the strip sits under the trailing row");
  assert.doesNotMatch(read("app/mat/bout-reel-dialog.css"), /\.bout-reel__stay, \.bout-reel__ticker[^}]*order:/, "no CSS reordering left behind");
  const check = read("scripts/check/reel-finish-check.mjs");
  assert.match(check, /function tabOrderProblems\(\)/);
  assert.match(check, /Tab reaches "\$\{[^}]+\}" before "\$\{[^}]+\}", which sits above it/);
});
