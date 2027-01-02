// BoutReelDialog's host (app/mat/bout-reel-dialog.tsx), mounted with the real react-dom/client on the small fake document
// (tests/helpers/fake-dom.mjs). The default stays the pop-up every reel uses today: a modal <dialog>, Escape skips then
// closes, the finish button takes focus. host="inline" (the Ladder's auto-continue split, built next) plays the same
// reel in the page: no modal, Escape only from inside it (skip, close, nothing on a coaching break), the finish button
// never takes focus from a control beside the reel, and closeAfterMs closes it once.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { importTranspiled } from "../helpers/import-transpiled.mjs";
import { dirname, join } from "node:path";
import test, { after } from "node:test";
import v8 from "node:v8";
import vm from "node:vm";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import ts from "typescript";
import { installFakeDom } from "../helpers/fake-dom.mjs";
import { transpiledStub } from "../helpers/transpiled-stub.mjs";
import { virtualClock } from "../helpers/virtual-clock.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const stub = (source) => `data:text/javascript,${encodeURIComponent(source)}`;
const REACT = pathToFileURL(createRequire(import.meta.url).resolve("react")).href;
// The reel's neighbours, cut down to what the host behaviour needs: beats a few milliseconds long, a stage that shows
// the finish stamp, and a modal door that records what it was asked to do.
const STUBS = {
  "../ui/modal-dialog": stub("export const openModal = (dialog) => globalThis.__modal.push(['open', dialog?.tagName]); export const closeModal = (dialog) => globalThis.__modal.push(['close', dialog?.tagName]);"),
  "../cards/card-motion": stub("export const cardMotionDisabled = () => false;"),
  "../ui/paper-foley": stub("export const playFoley = () => {};"),
  "./bout-reel": stub("export const BEAT_MS = new Proxy({}, { get: () => 4 }); export const blockedRun = () => 0; export const spokenLine = () => null;"),
  "./bout-reel-stage": stub(`import { createElement as h } from '${REACT}'; export const posesFor = () => []; export const captionFor = () => 'caption'; export const ReelPayoff = () => null; export const BoutReel = ({ stamp, children }) => h('div', { className: 'stage' }, stamp, children);`),
  "./reel-timing": stub("export const reelBeatMs = () => 4; export const reelLandsAtMs = () => 2; export const REEL_OPENING_MS = 700;"),
  "./impact": stub("export const KO_HOLD_MS = 5; export const KO_WORD = 'K.O.!';"),
  "../career/reel-payoff-model.ts": stub("export const payoffSentence = () => '';"),
  "./commentary": stub("export const ANNOUNCERS = {};"),
  "../platform/avatar-catalog": stub("export const AVATAR_IMAGES = {};"),
  // The real auto-close (Stay, the one-time notice): the behaviour under test (A11Y-D26).
  "./reel-auto-close": transpiledStub(join(root, "app/mat/reel-auto-close.tsx")),
  "./reel-fighter-floors": transpiledStub(join(root, "app/mat/reel-fighter-floors.ts")),
  "./reel-clipped-line": transpiledStub(join(root, "app/mat/reel-clipped-line.tsx")),
  "../ui/radio-keys": stub("export const radioArrowKeys = () => {};"),
  // No screen to match: the reel lays out as on a tall screen, Stay and the ticker before the controls.
  "../ui/use-media-query": stub("export const useMediaQuery = () => false;"),
  // Records the shell holds the reel takes while it is mounted (app/shell/shell-busy.ts): the sign-in memo waits on them.
  "../shell/shell-busy-hooks": stub(`import { useEffect } from '${REACT}'; export const useShellHold = (reason, active = true) => useEffect(() => { if (!active) return undefined; globalThis.__holds.push(reason); return () => { globalThis.__holds.splice(globalThis.__holds.indexOf(reason), 1); }; }, [reason, active]);`),
};

async function loadReel() {
  const source = readFileSync(join(root, "app/mat/bout-reel-dialog.tsx"), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
  const js = outputText
    .replace(/^import\s+["']\.\/bout-reel-dialog\.css["'];?$/m, "")
    .replace(/from\s+["'](\.{1,2}\/[^"']+)["']/g, (whole, specifier) => {
      if (!STUBS[specifier]) throw new Error(`bout-reel-host test: unstubbed import ${specifier}`);
      return `from "${STUBS[specifier]}"`;
    });
  return importTranspiled("bout-reel-host-test", "bout-reel-dialog", js);
}

// The reel's timers run on a clock this file moves by hand, and every React update is flushed inside act(): wall-clock
// waits here once lost the race on a busy machine, and the failed focus assertion then printed two fake-DOM nodes (with
// React's fibers on them) big enough to get the file killed for memory.
const dom = installFakeDom();
const clock = virtualClock();
Object.assign(dom.window, clock.window);
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { createElement: h, act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { BoutReelDialog } = await loadReel();

/** The reel opens on a 700ms face-off before its first beat; beats here are a few milliseconds each. */
const PAST_OPENING = 900;
/** Plays `ms` of the reel's time, each timer that falls due flushed through React before the next. */
const play = (ms) => clock.advance(ms, (fire) => act(fire));
/** Does `work` (a click, a key, a focus) as React would see it from the browser, updates flushed; returns its result. */
const user = (work) => act(work);
/** Names a node in a failure message: assert.equal on fake-DOM nodes themselves diffs every fiber on the page. */
const nameOf = (node) => (node ? `<${node.tagName.toLowerCase()}> "${node.textContent.slice(0, 40)}"` : String(node));
/** Focus is on exactly `expected` (the same node, not one that looks like it). */
function assertFocused(expected, message = "focus moved") {
  const focused = dom.document.activeElement;
  assert.ok(focused === expected, `${message}: focus is on ${nameOf(focused)}, not ${nameOf(expected)}`);
}
const fighters = [{ name: "Auntie Parry", maxHp: 28, card: {} }, { name: "Librarian Lin", maxHp: 9, card: {} }];
const attack = (round, hp) => ({ kind: "attack", round, hp, attacker: 0, card: "x", damage: 2, blocked: false, at: round });
const FOUGHT = [attack(1, [28, 7]), attack(2, [28, 5]), attack(3, [28, 3]), attack(4, [28, 1]), { kind: "finish", round: 4, winner: 0, reason: "knockout", hp: [28, 0] }];
const COACHED = [attack(1, [28, 7]), { kind: "break", round: 2, hp: [28, 7] }];

/** The reels still mounted: a subtest that fails before its own unmount leaves its reel here for after(). */
const live = new Set();
// Teardown even after a mid-way failure: a reel left mounted keeps its beat timers (and React's work) alive, and this file
// was killed under memory pressure in full runs after its subtests passed (lead, Dec 22).
after(async () => { for (const unmount of [...live]) await unmount(); });

/** Mounts a reel (and an outside button, standing in for a control beside an inline reel); resolves to handles once rendered. */
async function mount(props) {
  globalThis.__modal = [];
  globalThis.__holds = [];
  const container = dom.document.body.appendChild(dom.document.createElement("div"));
  const outside = dom.document.body.appendChild(dom.document.createElement("button"));
  const calls = { close: 0, skip: 0 };
  const root = createRoot(container);
  const reel = () => container.findAll((node) => (node.attributes.class ?? "").split(" ").includes("bout-reel"))[0];
  const button = (text) => container.findAll((node) => node.tagName === "BUTTON" && node.textContent.includes(text))[0];
  let mounted = true;
  // Idempotent, so the file's after() can unmount whatever a failed subtest left on the page.
  const unmount = async () => {
    if (!mounted) return;
    mounted = false;
    live.delete(unmount);
    await act(() => root.unmount());
    container.parentNode?.removeChild(container);
    outside.parentNode?.removeChild(outside);
  };
  live.add(unmount);
  await act(() => root.render(h(BoutReelDialog, { beats: FOUGHT, fighters, start: [28, 9], place: "The Mailroom", cardName: (id) => id, onClose: () => { calls.close += 1; }, onSkip: () => { calls.skip += 1; }, ...props })));
  return { container, outside, calls, reel, button, unmount };
}

/** Escape pressed on `target`, bubbling to React's root listener; returns whether something prevented its default. */
function pressEscape(target) {
  const event = new Event("keydown", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "key", { value: "Escape" });
  Object.defineProperty(event, "target", { value: target });
  for (let node = target; node; node = node.parentNode) node.dispatchEvent(event);
  return event.defaultPrevented;
}

/** The modal dialog's own cancel (what the browser fires on Escape). */
function cancelDialog(dialog) {
  const event = new Event("cancel", { cancelable: true });
  Object.defineProperty(event, "target", { value: dialog });
  dialog.dispatchEvent(event);
  return event.defaultPrevented;
}

test("by default the reel is the pop-up it always was: a modal <dialog>, opened and closed through modal-dialog", async () => {
  const view = await mount({});
  assert.equal(view.reel().tagName, "DIALOG");
  assert.equal(view.reel().getAttribute("aria-labelledby"), "bout-reel-title");
  assert.deepEqual(globalThis.__modal, [["open", "DIALOG"]]);
  await view.unmount();
  assert.deepEqual(globalThis.__modal, [["open", "DIALOG"], ["close", "DIALOG"]]);
});

test("the modal's Escape (its cancel) skips to the end mid-bout, then closes once finished; the finish button takes focus", async () => {
  const view = await mount({ beats: [...Array(40)].map((_, index) => attack(index + 1, [28, 9])).concat(FOUGHT.at(-1)) });
  await play(5);
  await user(() => view.outside.focus());
  assert.equal(await user(() => cancelDialog(view.reel())), true, "the browser's own close is held back");
  await play(PAST_OPENING);
  assert.equal(view.calls.skip, 1, "the first Escape skipped to the end");
  assert.equal(view.calls.close, 0);
  assertFocused(view.button("See the report"), "the pop-up's finish button takes focus");
  await user(() => cancelDialog(view.reel()));
  assert.equal(view.calls.close, 1, "the second Escape closed it");
  await view.unmount();
});

test("host=\"inline\" plays the same reel in the page: a <section>, never opened as a modal, with its own title id", async () => {
  const view = await mount({ host: "inline" });
  const reel = view.reel();
  assert.equal(reel.tagName, "SECTION");
  assert.ok(reel.getAttribute("class").split(" ").includes("bout-reel--inline"));
  assert.notEqual(reel.getAttribute("aria-labelledby"), "bout-reel-title", "an inline reel never clashes with a pop-up's title id");
  assert.ok(reel.findAll((node) => node.tagName === "H2" && node.getAttribute("id") === reel.getAttribute("aria-labelledby")).length === 1);
  assert.deepEqual(globalThis.__holds, ["reel"], "a bout playing in the page holds the shell, so the sign-in memo waits");
  await view.unmount();
  assert.deepEqual(globalThis.__holds, [], "and lets go when it leaves");
  assert.deepEqual(globalThis.__modal, [], "modal-dialog is never asked to open or close it");
});

test("inline, Escape from inside the reel skips mid-bout, then closes once finished", async () => {
  const view = await mount({ host: "inline", beats: [...Array(40)].map((_, index) => attack(index + 1, [28, 9])).concat(FOUGHT.at(-1)) });
  await play(5);
  const skip = view.button("Skip to the end");
  assert.equal(await user(() => pressEscape(skip)), true, "Escape is handled (and stops there)");
  await play(PAST_OPENING);
  assert.ok(view.button("See the report"), "the reel skipped to its finish");
  assert.equal(view.calls.skip, 1);
  assert.equal(view.calls.close, 0);
  await user(() => pressEscape(view.button("See the report")));
  assert.equal(view.calls.close, 1);
  await view.unmount();
});

test("inline, Escape on a coaching break does nothing and is left to the page", async () => {
  const view = await mount({ host: "inline", beats: COACHED, between: h("p", null, "Make your call") });
  await play(PAST_OPENING);
  const call = view.container.findAll((node) => node.tagName === "P" && node.textContent === "Make your call")[0];
  assert.ok(call, "the break shows the host's call");
  assert.equal(await user(() => pressEscape(call)), false, "nothing handled it");
  assert.equal(view.calls.close, 0);
  assert.equal(view.calls.skip, 0);
  await view.unmount();
});

test("inline, the finish button never takes focus from a control beside the reel", async () => {
  const view = await mount({ host: "inline" });
  await user(() => view.outside.focus());
  await play(PAST_OPENING);
  assert.ok(view.button("See the report"), "the reel finished");
  assertFocused(view.outside, "focus stays on the control beside the reel");
  await view.unmount();
});

test("inline, the finish button takes focus when focus was inside the reel, or nowhere (the page body)", async () => {
  const inside = await mount({ host: "inline", beats: [...Array(30)].map((_, index) => attack(index + 1, [28, 9])).concat(FOUGHT.at(-1)) });
  await play(5);
  await user(() => inside.button("Skip to the end").focus());
  await play(PAST_OPENING);
  assertFocused(inside.button("See the report"));
  await inside.unmount();
  dom.document.focused = null;
  const nowhere = await mount({ host: "inline" });
  await play(PAST_OPENING);
  assertFocused(nowhere.button("See the report"));
  await nowhere.unmount();
});

test("inline, closeAfterMs closes the finished reel once, on its own", async () => {
  const view = await mount({ host: "inline", closeAfterMs: 20 });
  await play(PAST_OPENING + 200);
  assert.equal(view.calls.close, 1);
  await view.unmount();
});

test("the reel reports the seconds it has played on screen, and nothing more once skipped", async () => {
  const reports = [];
  const view = await mount({ host: "inline", beats: [...Array(40)].map((_, index) => attack(index + 1, [28, 9])).concat(FOUGHT.at(-1)), onWatched: (seconds) => reports.push(seconds) });
  await play(710);
  assert.ok(reports.length >= 2, "the opening and a beat each reported");
  assert.ok(reports.at(-1) >= 0.7, "the opening face-off and the first beats count");
  await user(() => view.button("Skip to the end").click());
  await play(60);
  const atSkip = reports.at(-1);
  await play(200);
  assert.equal(reports.at(-1), atSkip, "Skip stops the count");
  assert.ok(reports.every((value, index) => index === 0 || value >= reports[index - 1]), "it only grows");
  await view.unmount();
});

/** A full collection, through the engine's own gc() (v8 exposes it on request; node:test passes no flags per file). */
function collect() {
  v8.setFlagsFromString("--expose-gc");
  vm.runInNewContext("gc")();
}

test("teardown leaves nothing behind: no timers running, and the heap does not grow with every reel mounted and unmounted", async () => {
  const cycle = async () => { const view = await mount({ host: "inline", closeAfterMs: 5 }); await play(PAST_OPENING / 3); await view.unmount(); };
  for (let warm = 0; warm < 3; warm += 1) await cycle();
  collect();
  const before = process.memoryUsage().heapUsed;
  for (let round = 0; round < 25; round += 1) await cycle();
  await play(50);
  collect();
  const grown = (process.memoryUsage().heapUsed - before) / 1024 / 1024;
  // Measured: about 0.1 MB when every reel is unmounted, about 4 MB when none is.
  assert.ok(grown < 2, `the heap grew ${grown.toFixed(1)} MB over 25 reels`);
  assert.equal(live.size, 0, "every reel was unmounted");
  assert.equal(clock.pending, 0, "no reel timer is left waiting after the last reel");
  const lingering = process.getActiveResourcesInfo().filter((kind) => kind === "Timeout" || kind === "Immediate");
  assert.deepEqual(lingering, [], "no timer or immediate is left running after the last reel");
});

test("the stylesheet sets the inline reel in the page (no scrim, no margin) and keeps the reel rules on both hosts", () => {
  const css = readFileSync(join(root, "app/mat/bout-reel-dialog.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(css, /\.bout-reel--inline \{ width: 100%; max-height: none; margin: 0; box-shadow: none; \}/);
  assert.doesNotMatch(css, /(^|[\s,}])dialog\.bout-reel\b/m, "no reel rule is left that only the pop-up gets");
});
