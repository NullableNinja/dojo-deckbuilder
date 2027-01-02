// Every dialog opens before the browser paints it (app/ui/modal-dialog.ts). A dialog opened from a passive effect is in
// time only when React flushes that effect before paint; opened in a layout effect, it is always in the commit that
// renders it. This pins the rule for every opener, the 21 callers of useModalDialog included, and that shell-check
// judges every pop-up's first frame in a browser (scripts/check/dialog-first-frame.mjs).
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(path, "utf8");
const APP = readdirSync("app", { recursive: true }).map(String).filter((name) => /\.(tsx?|mts)$/.test(name)).map((name) => `app/${name}`);

/** The hook a call sits in: the nearest `useLayoutEffect(` or `useEffect(` before it. */
const enclosingEffect = (source, at) => {
  const before = source.slice(0, at);
  return before.lastIndexOf("useLayoutEffect(") > before.lastIndexOf("useEffect(") ? "useLayoutEffect" : "useEffect";
};

test("useModalDialog, and so each of its callers, opens and closes the dialog in a layout effect", () => {
  const modal = read("app/ui/modal-dialog.ts");
  assert.match(modal, /export function useModalDialog\(ref: RefObject<HTMLDialogElement \| null>, open: boolean\) \{\n  useLayoutEffect\(\(\) => \{\n    if \(open\) openModal\(ref\.current\); else closeModal\(ref\.current\);/);
  const calls = APP.filter((file) => file !== "app/ui/modal-dialog.ts").reduce((sum, file) => sum + (read(file).match(/useModalDialog\(/g) ?? []).length, 0);
  assert.ok(calls >= 21, `${calls} calls`);
});

test("every other opener opens in a layout effect too: openModal and showModal are never called from a passive effect", () => {
  const openers = [];
  for (const file of APP) {
    if (file === "app/ui/modal-dialog.ts" || file === "app/shell/top-layer.tsx") continue; // their helpers, pinned below
    const source = read(file);
    for (const call of source.matchAll(/\bopenModal\(|\.showModal\(\)/g)) {
      if (source.slice(Math.max(0, call.index - 30), call.index).includes("typeof")) continue; // a feature test, not a call
      openers.push(file);
      assert.equal(enclosingEffect(source, call.index), "useLayoutEffect", `${file}: ${call[0]} is in a passive effect`);
    }
  }
  assert.deepEqual([...new Set(openers)].sort(), ["app/career/away-lane.tsx", "app/mat/bout-reel-dialog.tsx", "app/replay/ko-comic.tsx"], "the openers outside useModalDialog and TopLayer, each known");
  // TopLayer raises its layer (show, then showModal) in a layout effect.
  assert.match(read("app/shell/top-layer.tsx"), /useLayoutEffect\(\(\) => \{\n    const dialog = ref\.current;\n    if \(!dialog \|\| !open\) return;\n    raise\(dialog\);/);
});

test("what moves into an opening pop-up lands before its first frame: Story's Stop bar, and the reel's own layout", () => {
  // The bout reel on the Story board drew its first frame 34-60px off where it settled, at every tablet and desktop
  // size in both themes: the Stop bar moved into it a task later, and the reel re-laid itself out around it.
  const stopbar = read("app/story/story-stopbar.tsx");
  assert.match(stopbar, /new MutationObserver\(\(\) => \{ const top = topModalDialog\(\); if \(top !== current\) \{ current = top; flushSync\(\(\) => setHost\(top\)\); \} \}\)/);
  const reel = read("app/mat/bout-reel-dialog.tsx");
  const stageRoom = reel.slice(reel.indexOf("function useStageRoom("), reel.indexOf("function fitSideways("));
  assert.match(stageRoom, /useLayoutEffect\(\(\) => \{\n    const reel = reelRef\.current;/);
  assert.match(stageRoom, /new ResizeObserver\(\(\) => flushSync\(measure\)\)/);
  assert.ok(reel.indexOf("openModal(dialog);") < reel.indexOf("const beside = useStageRoom("), "the reel opens before it measures itself");
});

test("shell-check judges every pop-up's first frame (painted in time, in place, focused), opens the common ones at a phone and a desktop size in both themes, and proves itself on a canary", () => {
  const shell = read("scripts/check/shell-check.mjs");
  assert.match(shell, /const dialogFirstFrames = watchDialogFirstFrames\(browser\);/, "every context, from the first phase on");
  assert.match(shell, /\n  firstFrameViews = await timed\([^\n]*checkDialogFirstFrames\(browser, server\.base, failures, dialogFirstFrames\.opens, \{ flows: runs\("pages"\) \}\)\);/, "every part proves its own trace on the canary; the pages part also opens the common pop-ups");
  assert.match(shell, /const dialogs = dialogFirstFrames\.report\(failures\);/);
  const check = read("scripts/check/dialog-first-frame.mjs");
  assert.match(check, /framesLate: inCommit \? 0 : frame - lastCommitFrame/, "late: a frame painted between the commit and the open");
  assert.match(check, /placed: !entry\.reduced \|\| same\(first, settled\)/, "in place: the first frame matches where it settles (under reduced motion, so no slide counts)");
  assert.match(check, /focused: dialog === active \|\| dialog\.contains\(active\)/, "focused: focus is in it on that first frame");
  assert.match(check, /inputs !== inputsAtFirst\) \{ done\(last\); return; \}/, "settling stops at the flow's first input after the open (a Tab scrolling a tall card)");
  for (const problem of ["opened ${open.framesLate} frame(s) after it was rendered", "its first frame was drawn out of place", "its first frame was shown without focus in it"]) assert.ok(check.includes(problem), problem);
  assert.match(check, /for \(const \[width, height\] of \[\[390, 844\], \[1440, 900\]\]\) for \(const theme of \["light", "dark"\]\)/);
  assert.match(check, /the first-frame trace missed \$\{blind\.join\(", "\)\} in its canary dialog/, "a blind trace fails the run");
});
