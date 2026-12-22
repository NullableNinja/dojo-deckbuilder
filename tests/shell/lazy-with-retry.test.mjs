// lazyWithRetry (app/shell/lazy-with-retry.tsx) mounted with the real react-dom/client on a small fake document
// (tests/helpers/fake-dom.mjs): a page that failed offline loads by itself when the window says it is online and leaves
// no listener behind; a retry that fails while online reloads the game when the shell is quiet and offers "Reload the
// game" when it is not; a successful retry hands focus to the new page; a page left while it loaded tries again next visit.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { importTranspiled } from "../helpers/import-transpiled.mjs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";
import { installFakeDom } from "../helpers/fake-dom.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const OFFLINE_COPY = "This part needs the network. It will load by itself when you're back online.";

const stub = (source) => `data:text/javascript,${encodeURIComponent(source)}`;
const STUBS = {
  "./routing": stub("export const navigate = (route) => { globalThis.__navigated = route; };"),
  "./shell-busy": stub("export const shellQuiet = () => globalThis.__shellQuiet !== false;"),
  "./saved-activity-links": stub("export const SavedActivityLinks = () => null;"),
};

/** The module as plain JS, its shell neighbours stubbed and its own helpers imported from app/. */
async function loadLazyWithRetry() {
  const source = readFileSync(join(root, "app/shell/lazy-with-retry.tsx"), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
  const js = outputText.replace(/from\s+["'](\.{1,2}\/[^"']+)["']/g, (_, specifier) => {
    if (STUBS[specifier]) return `from "${STUBS[specifier]}"`;
    const file = join(root, "app/shell", specifier.endsWith(".ts") ? specifier : `${specifier}.ts`);
    return `from "${pathToFileURL(file).href}"`;
  });
  return importTranspiled("lazy-with-retry-test", "lazy-with-retry", js);
}

const dom = installFakeDom();
let online = true;
Object.defineProperty(globalThis, "navigator", { value: { userAgent: "node", get onLine() { return online; } }, configurable: true });
globalThis.fetch = () => Promise.reject(new Error("offline")); // the build check: no newer build is known
console.warn = () => {};
globalThis.IS_REACT_ACT_ENVIRONMENT = false;
const React = await import("react");
const { createRoot } = await import("react-dom/client");
const { lazyWithRetry } = await loadLazyWithRetry();
const h = React.createElement;

// React keeps a fallback up for at least 300ms before it shows what loaded, so each step waits that out.
const settle = () => new Promise((resolve) => setTimeout(resolve, 400));
/** Runs `check` until it stops throwing (5s at most): a busy machine can take longer than one settle to commit. */
async function eventually(check) {
  const deadline = Date.now() + 5000;
  for (;;) {
    try { return check(); } catch (error) {
      if (Date.now() > deadline) throw error;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  }
}
const Page = () => h("h1", null, "The page");
/** A load that fails while `failing()` says so, counting its calls. */
const loader = (failing) => {
  const load = () => { load.calls += 1; return failing() ? Promise.reject(new Error("fetch failed")) : Promise.resolve({ default: Page }); };
  load.calls = 0;
  return load;
};

/** Mounts `Component` in a route stage under a Suspense fallback; returns the stage and an unmount. */
async function mount(Component) {
  const stage = dom.document.createElement("div");
  stage.setAttribute("class", "view-stage");
  dom.document.body.appendChild(stage);
  const reactRoot = createRoot(stage);
  reactRoot.render(h(React.Suspense, { fallback: h("p", null, "Opening the file…") }, h(Component)));
  await settle();
  return { stage, unmount: async () => { reactRoot.unmount(); await settle(); stage.parentNode.removeChild(stage); } };
}
// Assertions compare plain values: a failing assert would otherwise print a fake node and every React fiber it holds.
const shown = (stage) => stage.findAll((node) => !node.hidden && node.childNodes.some((child) => child.nodeType === 3)).map((node) => node.textContent).join(" | ");
const button = (stage, label) => stage.findAll((node) => node.tagName === "BUTTON" && !node.hidden && node.textContent === label)[0];

test("failed offline, then the window comes online: the page loads by itself, and unmounting leaves no listener", async () => {
  online = false;
  const load = loader(() => !online);
  const { stage, unmount } = await mount(lazyWithRetry(load));
  await eventually(() => assert.match(shown(stage), /This file couldn't be loaded/));
  assert.ok(shown(stage).includes(OFFLINE_COPY), shown(stage));
  await eventually(() => assert.equal(dom.listeners("online"), 1, "the notice listens for the connection"));
  online = true;
  dom.window.dispatchEvent(new Event("online"));
  await eventually(() => assert.match(shown(stage), /^The page$/));
  await eventually(() => assert.equal(dom.listeners("online"), 0, "the loaded page no longer listens"));
  await unmount();
  await eventually(() => assert.equal(dom.listeners("online"), 0));
});

test("the online event also leaves no listener when the notice is unmounted first", async () => {
  online = false;
  const { stage, unmount } = await mount(lazyWithRetry(loader(() => true)));
  await eventually(() => assert.match(shown(stage), /This file couldn't be loaded/));
  await unmount();
  await eventually(() => assert.equal(dom.listeners("online"), 0));
  online = true;
});

test("a retry that fails while online reloads the game when the shell is quiet", async () => {
  online = true;
  globalThis.__shellQuiet = true;
  const reloadsBefore = dom.window.reloads;
  const { stage, unmount } = await mount(lazyWithRetry(loader(() => true)));
  await eventually(() => assert.match(shown(stage), /The connection dropped while loading/));
  assert.equal(dom.window.reloads, reloadsBefore, "the first failure only shows the notice");
  button(stage, "Try again").click();
  await eventually(() => assert.equal(dom.window.reloads, reloadsBefore + 1, "trying in place failed while online, so the game reloads"));
  await unmount();
});

test("a retry that fails while online offers Reload the game when the shell is busy", async () => {
  online = true;
  globalThis.__shellQuiet = false;
  const reloadsBefore = dom.window.reloads;
  const { stage, unmount } = await mount(lazyWithRetry(loader(() => true)));
  await eventually(() => assert.ok(button(stage, "Try again"), shown(stage)));
  button(stage, "Try again").click();
  const reload = await eventually(() => { const found = button(stage, "Reload the game"); assert.ok(found, shown(stage)); return found; });
  assert.equal(dom.window.reloads, reloadsBefore, "never reloads over a busy shell");
  assert.ok(!button(stage, "Try again"), "trying in place again would fail the same way");
  reload.click();
  assert.equal(dom.window.reloads, reloadsBefore + 1, "the player chooses the reload");
  globalThis.__shellQuiet = true;
  await unmount();
});

test("a successful retry hands focus from the notice to the new page's heading", async () => {
  online = true;
  let failing = true;
  const { stage, unmount } = await mount(lazyWithRetry(loader(() => failing)));
  const tryAgain = await eventually(() => { const found = button(stage, "Try again"); assert.ok(found, shown(stage)); return found; });
  tryAgain.focus();
  failing = false;
  tryAgain.click();
  await eventually(() => assert.equal(stage.querySelector("h1")?.textContent, "The page"));
  const heading = stage.querySelector("h1");
  // Focus moves after the page commits (focusNewPage), a tick after the heading appears: wait for it like the render.
  await eventually(() => assert.ok(dom.document.activeElement === heading, `focus is on <${dom.document.activeElement.tagName.toLowerCase()}>, not the new heading`));
  assert.equal(heading.tabIndex, -1, "the heading takes focus without joining the Tab order");
  await unmount();
});

test("a second retry right after the first (the online event after a tap) keeps the focus hand-off", async () => {
  online = true;
  let failing = true;
  const load = () => new Promise((resolve, reject) => setTimeout(() => (failing ? reject(new Error("fetch failed")) : resolve({ default: Page })), 50));
  const { stage, unmount } = await mount(lazyWithRetry(load));
  const tryAgain = await eventually(() => { const found = button(stage, "Try again"); assert.ok(found, shown(stage)); return found; });
  tryAgain.focus();
  failing = false;
  tryAgain.click();
  dom.document.focused = null; // the browser drops focus from the notice it hides while the retry loads
  dom.window.dispatchEvent(new Event("online"));
  await eventually(() => assert.equal(stage.querySelector("h1")?.textContent, "The page"));
  await eventually(() => assert.ok(dom.document.activeElement === stage.querySelector("h1"), `focus is on <${dom.document.activeElement.tagName.toLowerCase()}>`));
  await unmount();
});

test("left while it loaded and failed later: the next visit tries again", async () => {
  online = true;
  let rejectFirst;
  const load = () => { load.calls += 1; return load.calls === 1 ? new Promise((_, reject) => { rejectFirst = reject; }) : Promise.resolve({ default: Page }); };
  load.calls = 0;
  const RetryingPage = lazyWithRetry(load);
  const first = await mount(RetryingPage);
  assert.match(shown(first.stage), /Opening the file/);
  await first.unmount();
  rejectFirst(new Error("fetch failed"));
  await settle();
  const second = await mount(RetryingPage);
  assert.equal(load.calls, 2, "a new attempt, not the cached failure");
  await eventually(() => assert.match(shown(second.stage), /^The page$/));
  await second.unmount();
});

test("a render waiting on a page that keeps failing offline shows the notice instead of loading forever", async () => {
  online = false;
  const load = loader(() => true);
  const { stage, unmount } = await mount(lazyWithRetry(load));
  await eventually(() => assert.ok(shown(stage).includes(OFFLINE_COPY), shown(stage)));
  await settle();
  assert.ok(load.calls <= 2, `${load.calls} loads`);
  await unmount();
  online = true;
});
