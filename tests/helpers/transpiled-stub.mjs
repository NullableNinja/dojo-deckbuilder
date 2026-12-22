// A real app module (.ts or .tsx) as a data: URL for tests that stub a component's neighbours: transpiled by
// TypeScript, with its React imports pointed at the installed package (a data: module cannot resolve bare names).
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const require = createRequire(import.meta.url);
const REACT_URLS = { react: pathToFileURL(require.resolve("react")).href, "react/jsx-runtime": pathToFileURL(require.resolve("react/jsx-runtime")).href };

/** `path`: the module's file path. It may import only React (anything else needs a stub of its own). */
export function transpiledStub(path) {
  const { outputText } = ts.transpileModule(readFileSync(path, "utf8"), { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
  const js = outputText.replace(/from\s+["']([^"']+)["']/g, (whole, specifier) => {
    if (!REACT_URLS[specifier]) throw new Error(`transpiledStub: ${path} imports ${specifier}`);
    return `from "${REACT_URLS[specifier]}"`;
  });
  return `data:text/javascript,${encodeURIComponent(js)}`;
}
