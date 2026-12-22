// The Job Board on an upright phone (APP-FEEL): the board is one screen that scrolls inside itself, and Read brief opens
// the contract as its own sheet with Fight in the sheet's foot. Wider screens keep the brief unfolding under its row.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const page = read("app/today/job-board-page.tsx");
const css = read("app/today/job-board-phone.css");

test("the board is a PfScreen with no action row of its own: each contract's Fight is the action", () => {
  assert.match(page, /const screen = usePfScreen\(\);\n\s*return <main className=\{`page-shell shell jobs-page\$\{screen \? " is-screen" : ""\}`\} aria-labelledby="jobs-title">\n\s*<PfScreen>/);
});

test("an upright phone opens the brief as the contract's sheet, Fight in its foot; wider screens unfold it as before", () => {
  assert.match(page, /const asSheet = usePfScreen\(\);/);
  assert.match(page, /\{asSheet && <FileSheet open=\{open\} onClose=\{\(\) => setOpen\(false\)\} className="job-sheet" eyebrow=\{`\$\{BOARD\.title\} · \$\{tier\.label\} · \$\{feeLabel\(contract\.tier\)\}`\} title=\{contract\.title\} foot=\{start\}>\{brief\}<\/FileSheet>\}/);
  assert.match(page, /\{open && !asSheet && brief\}/);
  assert.match(page, /asSheet \? <button type="button" className="job-more" aria-haspopup="dialog" onClick=\{\(\) => setOpen\(true\)\}>Read brief/, "a door to a dialog, not a disclosure, on a phone");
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
