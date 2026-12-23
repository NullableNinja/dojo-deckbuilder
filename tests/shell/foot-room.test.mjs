// A phone page that already fits the screen never scrolls only to show its sheet's foot margin (mobile app-feel).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { onlyFootMarginOverflows } from "../../app/shell/foot-room.ts";
import { shellAppSource } from "../helpers/shell-source.mjs";

const read = (path) => readFileSync(path, "utf8");

test("the margin goes only when it is all that overflows, and comes back as soon as content does", () => {
  assert.equal(onlyFootMarginOverflows(70, 68, false), true, "70px past the window with a 68px margin: only the margin");
  assert.equal(onlyFootMarginOverflows(120, 68, false), false, "real content past the window keeps the margin");
  assert.equal(onlyFootMarginOverflows(0, 0, true), true, "marked and fitting: stays marked");
  assert.equal(onlyFootMarginOverflows(2, 0, true), true, "the slack that marked it keeps it marked: no flip-flop");
  assert.equal(onlyFootMarginOverflows(40, 0, true), false, "marked but content grew: unmark (it then overflows by 108)");
});

test("the sheet's foot margin drops on phones only, the frame's bar clearance stays", () => {
  assert.match(read("app/shell/mobile-pages.css"), /@media \(max-width: 760px\) \{\s*\.site-frame > \.view-stage \.page-shell\[data-fits\] \{ margin-block-end: 0; \}/);
  assert.match(shellAppSource(), /useFootRoomTrim\(stageRef, route\);/);
});
