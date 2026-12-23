// The Job Board on an upright phone (APP-FEEL): the board is one screen that scrolls inside itself, and Read brief opens
// the contract as its own sheet with Fight in the sheet's foot. Wider screens keep the brief unfolding under its row.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const page = read("app/today/job-board-page.tsx");
const css = read("app/today/job-board-phone.css");

test("the board is a PfScreen with no action row of its own: each contract's Fight is the action", () => {
  assert.match(page, /const screen = usePfScreen\(\);\n\s*const \[arrival, setArrival\]/);
  assert.match(page, /return <main className=\{`page-shell shell jobs-page\$\{screen \? " is-screen" : ""\}`\} aria-labelledby="jobs-title">\n\s*<PfScreen>/);
});

test("an upright phone opens the brief as the contract's sheet, Fight in its foot; wider screens unfold it as before", () => {
  assert.match(page, /const asSheet = usePfScreen\(\);/);
  assert.match(page, /\{asSheet && <FileSheet open=\{open\} onClose=\{\(\) => setOpen\(false\)\} className="job-sheet" eyebrow=\{`\$\{BOARD\.title\} · \$\{tier\.label\} · \$\{feeLabel\(contract\.tier\)\}`\} title=\{contract\.title\} foot=\{start\} returnFocus=\{fromAddress \? readBrief : undefined\}>\{brief\}<\/FileSheet>\}/);
  assert.match(page, /\{open && !asSheet && brief\}/);
  assert.match(page, /asSheet \? <button type="button" ref=\{readBrief\} className="job-more" aria-haspopup="dialog" onClick=\{\(\) => setOpen\(true\)\}>Read brief/, "a door to a dialog, not a disclosure, on a phone");
  assert.match(page, /aria-expanded=\{open\} aria-controls=\{bodyId\}/, "the disclosure stays on wider screens");
});

test("the hero's rules reach it inside the screen (a descendant, not a child, of the page)", () => {
  assert.doesNotMatch(read("app/today/job-board.css"), /\.jobs-page > \.page-hero/);
});

test("its phone rules are unlayered like job-board.css, loaded after it, upright only, tokens only", () => {
  assert.ok(page.indexOf('import "./job-board-phone.css";') > page.indexOf('import "./job-board.css";'));
  assert.doesNotMatch(css, /@layer/);
  assert.match(css, /@media \(max-width: 760px\) and \(min-height: 501px\)/);
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i);
});

test("shell:check holds the board and its sheet to it", () => {
  const check = read("scripts/check/phone-screens.mjs");
  assert.match(check, /\{ hash: "#today\/jobs" \},/);
  assert.match(check, /checked \+= await checkJobSheet\(browser, base, failures\);/);
  assert.match(check, /Read brief opened no sheet with Fight in its foot/);
  assert.match(check, /closing the sheet did not give focus back to Read brief/);
});

test("a contract's address opens its sheet once, and closing it gives focus to that row's Read brief, in view", () => {
  assert.match(page, /const \[arrival, setArrival\] = useState\(targetId\);/);
  assert.match(page, /expanded=\{titleIdOf\(posting\) === \(screen \? arrival : targetId\)\} onArrived=\{\(\) => setArrival\(undefined\)\}/, "a tab switch remounts the rows: the address is spent by then");
  assert.match(page, /const \[fromAddress\] = useState\(\(\) => Boolean\(expanded\) && asSheet\);/);
  assert.match(page, /returnFocus=\{fromAddress \? readBrief : undefined\}/);
  assert.match(page, /if \(targetId && !screen\) document\.getElementById\(targetId\)\?\.focus\(\);/, "never the row's title, inert under the sheet");
  const sheet = read("app/ui/file-sheet.tsx");
  assert.match(sheet, /const back = returnFocus\?\.current \?\? opener\.current;/);
  assert.match(sheet, /if \(!wasOpen\.current\) return; \/\/ closed from the start: nothing to give focus back to/);
  const check = read("scripts/check/phone-screens.mjs");
  assert.match(check, /checked \+= await checkJobDeepLink\(browser, base, failures\);/);
  assert.match(check, /a tab switch reopened the contract's sheet after it was closed/);
});
