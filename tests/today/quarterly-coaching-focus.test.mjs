// Focus at a Quarterly Review coaching break (app/today/quarterly-coaching-fan.tsx CoachCall inside the bout reel,
// app/mat/bout-reel-dialog.tsx), mounted with the real react-dom/client on the small fake document
// (tests/helpers/fake-dom.mjs). A resumed review opens the reel already on a break, so the call mounts in the same
// commit as the reel: its effect runs before the reel's openModal, which focuses the dialog's first control. The current
// plan must still end up focused, and after a pick focus must stay inside the reel (Skip), never on the inert page
// behind it or <body> (lead review of #370).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import ts from "typescript";
import { installFakeDom } from "../helpers/fake-dom.mjs";
import { transpiledStub } from "../helpers/transpiled-stub.mjs";
import { importTranspiled, transpiledPath } from "../helpers/import-transpiled.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const stub = (source) => `data:text/javascript,${encodeURIComponent(source)}`;
const REACT = pathToFileURL(createRequire(import.meta.url).resolve("react")).href;
const PLANS = JSON.parse(readFileSync(join(root, "content/quarterly-review.json"), "utf8")).coaching.plans;
// The browser's showModal focuses the dialog's first focusable control: the reel's ✕.
const SHOW_MODAL = "export const openModal = (dialog) => { dialog?.querySelector('.bout-reel__close')?.focus(); }; export const closeModal = () => {};";
const REEL_STUBS = {
  "../ui/modal-dialog": stub(SHOW_MODAL),
  "../cards/card-motion": stub("export const cardMotionDisabled = () => false;"),
  "../ui/paper-foley": stub("export const playFoley = () => {};"),
  "./bout-reel": stub("export const BEAT_MS = new Proxy({}, { get: () => 4 }); export const blockedRun = () => 0; export const spokenLine = () => null;"),
  "./reel-timing": stub("export const REEL_OPENING_MS = 0; export const reelBeatMs = () => 4; export const reelLandsAtMs = () => 2;"),
  "./impact": stub("export const KO_HOLD_MS = 0; export const KO_WORD = 'KO';"),
  "../career/reel-payoff-model.ts": stub("export const payoffSentence = () => '';"),
  "./bout-reel-stage": stub(`import { createElement as h } from '${REACT}'; export const posesFor = () => []; export const captionFor = () => 'caption'; export const ReelPayoff = () => null; export const BoutReel = ({ children }) => h('div', { className: 'stage' }, children);`),
  "./commentary": stub("export const ANNOUNCERS = {};"),
  "../platform/avatar-catalog": stub("export const AVATAR_IMAGES = {};"),
  // The real auto-close (Stay, the one-time notice): the behaviour under test (A11Y-D26).
  "./reel-auto-close": transpiledStub(join(root, "app/mat/reel-auto-close.tsx")),
  "./reel-fighter-floors": transpiledStub(join(root, "app/mat/reel-fighter-floors.ts")),
  "./reel-clipped-line": transpiledStub(join(root, "app/mat/reel-clipped-line.tsx")),
  "../ui/radio-keys": stub("export const radioArrowKeys = () => {};"),
  "../ui/use-media-query": stub("export const useMediaQuery = () => false;"),
  // The reel holds the shell's sign-in memo while it runs (#568); the hold is not what this test is about.
  "../shell/shell-busy-hooks": stub("export const useShellHold = () => {};"),
};

/** A module's source transpiled with its relative imports swapped for stubs. */
function transpileWithStubs(path, stubs) {
  const source = readFileSync(join(root, path), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
  return outputText.replace(/^import\s+["'][^"']+\.css["'];?$/m, "").replace(/from\s+["'](\.{1,2}\/[^"']+)["']/g, (whole, specifier) => {
    if (!stubs[specifier]) throw new Error(`coaching focus test: unstubbed import ${specifier} in ${path}`);
    return `from "${stubs[specifier]}"`;
  });
}
const CACHE = "quarterly-coaching-focus-test";
const cacheName = (path) => path.replace(/[/.]/g, "-");

/** A module transpiled with stubs, imported through the shared helper. */
const loadWithStubs = (path, stubs) => importTranspiled(CACHE, cacheName(path), transpileWithStubs(path, stubs));

/** A module transpiled with stubs and written where the shared helper keeps it, as a URL another module can import. */
async function transpiledUrl(path, stubs) {
  const js = transpileWithStubs(path, stubs);
  await importTranspiled(CACHE, cacheName(path), js);
  return pathToFileURL(transpiledPath(CACHE, cacheName(path), js)).href;
}

// The call's neighbours: the real shared card fan (on a flat arc), the content's plans, the review on its opening plan.
const FAN_STUBS = { "./hand-layouts": stub("export const fanSlots = (count) => Array.from({ length: count }, () => ({ x: 0, rotate: 0, drop: 0 }));") };
const CALL_STUBS = {
  "../mat/card-fan": await transpiledUrl("app/mat/card-fan.tsx", FAN_STUBS),
  "./quarterly-coaching": stub(`const PLANS = ${JSON.stringify(PLANS)}; export { PLANS }; export const COACHING = { calls: 4, every: 2 };
    export const planById = (id) => PLANS.find((plan) => plan.id === id) ?? PLANS[0]; export const currentPlan = (review) => review.calls.at(-1); export const reviewDamage = () => 4;`),
};

const dom = installFakeDom();
Object.assign(dom.window, { setTimeout, clearTimeout, requestAnimationFrame: (callback) => setTimeout(callback, 0), cancelAnimationFrame: clearTimeout });
globalThis.IS_REACT_ACT_ENVIRONMENT = false;
const { createElement: h, useState } = await import("react");
const { createRoot } = await import("react-dom/client");
const { BoutReelDialog } = await loadWithStubs("app/mat/bout-reel-dialog.tsx", REEL_STUBS);
const { CoachCall } = await loadWithStubs("app/today/quarterly-coaching-fan.tsx", CALL_STUBS);

/** A node in a failure message (assert would walk the whole fake tree to print it). */
const describe = (node) => `<${node?.tagName?.toLowerCase()} class="${node?.attributes?.class ?? ""}">${(node?.textContent ?? "").slice(0, 24)}`;

async function until(ready, ms = 3000) {
  for (const start = Date.now(); !ready() && Date.now() - start < ms;) await new Promise((resolve) => setTimeout(resolve, 10));
}
const attack = (round, hp) => ({ kind: "attack", round, hp, attacker: 0, card: "x", damage: 2, blocked: false, at: round });
const AT_BREAK = [attack(1, [28, 240]), attack(2, [28, 238]), { kind: "break", round: 3, hp: [28, 236] }];
const PLAYED_ON = [...AT_BREAK, ...[...Array(60)].map((_, index) => attack(3 + index, [28, 236]))];
const fighters = [{ name: "Auntie Parry", maxHp: 28, card: {} }, { name: "The Manager", maxHp: 250, card: {} }];

/** The review page on a resumed attempt: its Resume button had focus, then the reel opens on the saved break. */
function mountResumedBreak() {
  const container = dom.document.body.appendChild(dom.document.createElement("div"));
  const resume = dom.document.body.appendChild(dom.document.createElement("button"));
  resume.focus();
  const picked = [];
  function Review() {
    const [beats, setBeats] = useState(AT_BREAK);
    const review = { calls: ["by-the-book"] };
    const between = h(CoachCall, { review, beats, names: ["Auntie Parry", "The Manager"], milestones: [{ damage: 20 }, { damage: 40 }], onCall: (id) => { picked.push(id); setBeats(PLAYED_ON); }, onTakeOver: () => {} });
    return h(BoutReelDialog, { beats, fighters, start: [28, 250], place: "The Quarterly Review", cardName: (id) => id, onClose: () => {}, onDismiss: () => {}, initialBeat: AT_BREAK.length - 1, between });
  }
  const reactRoot = createRoot(container);
  reactRoot.render(h(Review));
  const reel = () => container.findAll((node) => (node.attributes.class ?? "").split(" ").includes("bout-reel"))[0];
  const plan = (name) => container.findAll((node) => node.tagName === "BUTTON" && (node.attributes.class ?? "").includes("qr-plan") && node.textContent.includes(name))[0];
  return { container, resume, picked, reel, plan, unmount: () => { reactRoot.unmount(); container.parentNode?.removeChild(container); resume.parentNode?.removeChild(resume); } };
}

test("on a resumed break the current plan takes focus after the reel's modal has opened (not the ✕)", async () => {
  const view = mountResumedBreak();
  try {
    await until(() => Boolean(view.plan("By the book")));
    await until(() => dom.document.activeElement === view.plan("By the book"));
    assert.ok(dom.document.activeElement === view.plan("By the book"), `the current plan has focus, not ${describe(dom.document.activeElement)}`);
  } finally { view.unmount(); }
});

test("after a pick focus stays inside the reel, on Skip, never on the page behind or <body>", async () => {
  const view = mountResumedBreak();
  try {
    await until(() => Boolean(view.plan("Cover up")));
    view.plan("Cover up").click();
    assert.deepEqual(view.picked, ["cover-up"]);
    await until(() => !view.plan("Cover up") && dom.document.activeElement !== view.plan("By the book"));
    await new Promise((resolve) => setTimeout(resolve, 30));
    const active = dom.document.activeElement;
    assert.ok(active !== dom.document.body, "not on <body>");
    assert.ok(active !== view.resume, "not on the inert Resume button behind the modal");
    assert.ok(view.reel().contains(active), "inside the reel");
    assert.ok((active.attributes.class ?? "").split(" ").includes("bout-reel__skip"), `on Skip, the reel's next control, not ${describe(active)}`);
  } finally { view.unmount(); }
});
