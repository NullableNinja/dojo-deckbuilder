// A name on an element whose role cannot carry one is dropped by screen readers: an `aria-label` on a plain span, div,
// paragraph or <b> with no role (ARIA 1.2 prohibits naming generic, paragraph, strong, emphasis and code). Where every
// child was aria-hidden the element said nothing at all (the Ladder's Petty Cash and its locked Pay Grades, A11Y-D20 and
// A11Y-D21). Give such an element a role that takes a name (group, img, status), say it as visually hidden text, or
// drop a label the visible text already says.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";

const APP = new URL("../../app/", import.meta.url).pathname;
/** HTML elements whose implicit role prohibits aria-label and aria-labelledby when no role is given. */
const NAMELESS = new Set(["div", "span", "p", "b", "i", "u", "s", "strong", "em", "code", "del", "ins", "sub", "sup", "small", "mark", "abbr", "bdi", "bdo", "cite", "data", "dfn", "kbd", "q", "samp", "time", "var", "pre"]);
const NAMELESS_ROLES = new Set(["presentation", "none", "generic"]);

const tsxFiles = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const path = join(dir, entry.name);
  return entry.isDirectory() ? tsxFiles(path) : entry.name.endsWith(".tsx") ? [path] : [];
});

/** Every opening tag in `file` that names an element whose role prohibits a name, as "file:line <tag>". */
function namedNamelessElements(file) {
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found = [];
  const visit = (node) => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText(source);
      const attribute = (name) => node.attributes.properties.find((entry) => ts.isJsxAttribute(entry) && entry.name.getText(source) === name);
      const role = attribute("role");
      const roleName = role?.initializer && ts.isStringLiteral(role.initializer) ? role.initializer.text : null;
      const unnamable = !role || NAMELESS_ROLES.has(roleName);
      if (NAMELESS.has(tag) && unnamable && (attribute("aria-label") || attribute("aria-labelledby"))) {
        found.push(`${file.slice(APP.length - 4)}:${source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1} <${tag}>`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

test("no aria-label or aria-labelledby on an element whose role cannot be named (screen readers drop it)", () => {
  const found = tsxFiles(APP).flatMap(namedNamelessElements);
  assert.deepEqual(found, [], `give each a role that takes a name, hidden text, or no label:\n${found.join("\n")}`);
});
