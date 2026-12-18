// Module hooks that let a node:test file load the app's .tsx components without a bundler (tests/helpers/tsx-hooks.mjs
// registers them). TypeScript transpiles .ts and .tsx; Vite-only module features (import.meta.glob, import.meta.env)
// read as empty; styles and pictures are empty modules; extensionless relative imports find their .tsx or .ts file.
// "react" itself resolves to a recorder whose hooks write down every call instead of rendering, so a test can call a
// component as a plain function and compare the hooks one render made with another's (React #300: a component must
// call the same hooks, in the same order, on every render). A test that needs hooks to keep state across renders sets
// `globalThis.__hookRuntime` to its own hooks (tests/helpers/hook-host.mjs); any hook it leaves out stays the still one.
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const require = createRequire(import.meta.url);
const REACT = require.resolve("react");
const REACT_URL = pathToFileURL(REACT).href;
const RECORDED_REACT = "hook-recorder:react";
const ASSET = /\.(css|png|webp|jpe?g|gif|svg|mp3|ogg|wav|woff2?)(\?.*)?$/;
const HOOKS = ["useCallback", "useContext", "useEffect", "useId", "useLayoutEffect", "useMemo", "useReducer", "useRef", "useState", "useSyncExternalStore"];

export async function resolve(specifier, context, next) {
  if (specifier === "react" && context.parentURL !== RECORDED_REACT) return { url: RECORDED_REACT, shortCircuit: true };
  if (ASSET.test(specifier)) return { url: `data:text/javascript,export default ""`, shortCircuit: true };
  if (specifier === "virtual:saga-cards") return { url: new URL("./virtual-story-cards.mjs", import.meta.url).href, shortCircuit: true };
  if (specifier === "virtual:saga-card-text") return { url: new URL("./virtual-story-card-text.mjs", import.meta.url).href, shortCircuit: true };
  if (specifier === "virtual:classic-act-headings") return { url: new URL("./virtual-classic-act-headings.mjs", import.meta.url).href, shortCircuit: true };
  try {
    return await next(specifier, context);
  } catch (error) {
    if (!specifier.startsWith(".") || error?.code !== "ERR_MODULE_NOT_FOUND") throw error;
    for (const ext of [".tsx", ".ts"]) {
      try { return await next(specifier + ext, context); } catch { /* try the next extension */ }
    }
    throw error;
  }
}

export async function load(url, context, next) {
  if (url === RECORDED_REACT) return { format: "module", source: recordedReact(), shortCircuit: true };
  // Vite imports JSON without an import attribute; read it as a module whose default export is the data.
  if (url.startsWith("file:") && url.endsWith(".json") && !context.importAttributes?.type) {
    return { format: "module", source: `export default ${await readFile(new URL(url), "utf8")};`, shortCircuit: true };
  }
  if (!/\/app\/.*\.tsx?$/.test(url)) return next(url, context);
  const text = await readFile(new URL(url), "utf8");
  const { outputText } = ts.transpileModule(text, {
    fileName: new URL(url).pathname,
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, verbatimModuleSyntax: false },
  });
  const source = outputText.replace(/import\.meta\.glob(<[^>]*>)?\(/g, "(() => ({}))(").replace(/import\.meta\.env/g, "({})");
  return { format: "module", source, shortCircuit: true };
}

/** React as it is, with each hook swapped for one that records its call and returns a still first-render value. */
function recordedReact() {
  const names = Object.keys(require(REACT)).filter((name) => /^[A-Za-z_$][\w$]*$/.test(name) && name !== "default");
  return [
    `import React from ${JSON.stringify(REACT_URL)};`,
    `const record = (name) => { const log = globalThis.__hookLog; if (log) log.push({ name, at: new Error().stack.split("\\n")[3]?.trim() ?? "" }); };`,
    `const fake = {`,
    `  useState: (init) => [typeof init === "function" ? init() : init, () => {}],`,
    `  useReducer: (reducer, arg, init) => [init ? init(arg) : arg, () => {}],`,
    `  useMemo: (make) => make(), useCallback: (fn) => fn, useRef: (current) => ({ current }),`,
    `  useEffect: () => {}, useLayoutEffect: () => {}, useId: () => ":r0:",`,
    `  useContext: (context) => context._currentValue, useSyncExternalStore: (subscribe, get) => get(),`,
    `};`,
    ...names.map((name) => HOOKS.includes(name)
      ? `export const ${name} = (...args) => { record(${JSON.stringify(name)}); return (globalThis.__hookRuntime?.${name} ?? fake.${name})(...args); };`
      : `export const ${name} = React.${name};`),
    `export default { ...React, ${HOOKS.filter((name) => names.includes(name)).join(", ")} };`,
  ].join("\n");
}
