// Proof sweep: on the built head site, for every Second Printing name with a nine-letter word, at every sweep width,
// lay out the name three ways on a cloned face and record its line breaks:
//   HEAD  the real CardNameHeading markup (three copies), switched by the built card-face.css container queries
//   CSS   main's markup plus `hyphens: none` under @container (101px <= width < 140px) for names <= 28 chars with a 9-letter word
//   A     Treatment A as measured: plain text, 9-letter words unbroken on 101-139 px faces for names <= 28, else main's text
import { resolve } from "node:path";
import { readFileSync, writeFileSync } from "node:fs";
const WT = "/tmp/claude-0/s/323206770752/scratchpad/wt-nine";
const OUT = "/tmp/claude-0/s/323206770752/scratchpad/nine-impl";
const { loadPlaywright, serveDist, veteranSave } = await import(`${WT}/scripts/measure/perf-audit.mjs`);
const { SIZES, parseArgs, settle, shotContext } = await import(`${WT}/scripts/probes/shots.mjs`);
const { softBreak, narrowFaceSoftBreak } = await import(`${WT}/app/cards/card-name-breaks.ts`);
const { importTranspiled } = await import(`${WT}/tests/helpers/import-transpiled.mjs`);
const { createRequire } = await import("node:module");
const require = createRequire(`${WT}/package.json`);
const ts = require("typescript");
const { createElement: h } = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const source = readFileSync(`${WT}/app/cards/card-name-heading.tsx`, "utf8").replace('"./card-name-breaks.ts"', JSON.stringify(`file://${WT}/app/cards/card-name-breaks.ts`));
const { outputText } = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
const { CardNameHeading } = await importTranspiled("nine-proof", "card-name-heading", outputText);

const theme = process.argv[2] ?? "light";
const faceKind = process.argv[3] ?? "standard";
const cards = JSON.parse(readFileSync(`${WT}/content/editions/second-printing/cards.json`, "utf8")).cards;
const words = (name) => name.match(/[A-Za-z]+/g) ?? [];
const names = [...new Set(cards.filter((c) => words(c.name).some((w) => w.length === 9)).map((c) => c.name))];
const inner = (html) => html.replace(/^<h3[^>]*>/, "").replace(/<\/h3>$/, "");
const SHY = "\u00ad";
const escape = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const mainMarkup = (name) => { const every = softBreak(name), narrow = narrowFaceSoftBreak(name);
  return narrow === every ? escape(every) : `<span class="pf-name-wide">${escape(every)}</span><span class="pf-name-narrow">${escape(narrow)}</span>`; };
const hyphenTen = (name) => name.replace(/[A-Za-z]+/g, (w) => (w.length >= 10 ? softBreak(w) : w));
const treatmentA = (name, width) => {
  if (width >= 101 && width < 140 && name.length <= 28) return hyphenTen(name);
  return width < 90 ? narrowFaceSoftBreak(name) : softBreak(name);
};
const EXACT = [57.4, 93.4, 97.1, 100.6, 100.9, 101.3, 101.7, 102.2, 103.9, 104.6, 106.2, 106.7, 107.2, 108.7, 110.3, 111.5, 112.6, 113.7, 116.4, 116.7, 117.3, 120.7, 123.5, 139.9, 177.2, 186.2, 194.9];
const WIDTHS = [...new Set([...Array.from({ length: 151 }, (_, i) => 50 + i), 210, 230, 267.5, 328, 340, 372.4, ...EXACT])].sort((a, b) => a - b);
const jobs = [];
for (const name of names) {
  const long = faceKind === "standard" ? name.length > 24 : false;
  const head = inner(renderToStaticMarkup(h(CardNameHeading, { name, className: "x", long })));
  const cssHold = name.length <= 28;
  for (const width of WIDTHS) jobs.push({ name, width, long, HEAD: head, CSS: mainMarkup(name), cssHold, A: escape(treatmentA(name, width)) });
}

const server = await serveDist(resolve(`${OUT}/head-dist`));
const { chromium } = loadPlaywright();
const browser = await chromium.launch();
const opts = { ...parseArgs(["--routes", "cards"]), scale: 1 };
const size = SIZES.find((s) => s.name === "desktop");
const context = await shotContext(browser, { size, theme, saved: veteranSave(), opts });
if (faceKind !== "standard") await context.addInitScript(([key, face]) => localStorage.setItem(key, JSON.stringify({ face, caseFileGranted: true, noticeShown: true })), ["paper-fu:paper-fu-card-face-v1", faceKind]);
const page = await context.newPage();
await page.goto(`${server.origin}${server.base}#cards`);
await settle(page);
const results = await page.evaluate(([jobs, faceKind]) => {
  const style = document.createElement("style");
  style.textContent = "@container (101px <= width < 140px) { h3[data-nine-hold] { hyphens: none !important; } h3[data-main-markup] > .pf-name-wide { display: inline !important; } }";
  document.head.append(style);
  const source = document.querySelector(`.pf-face[data-face="${faceKind}"]`);
  const host = document.createElement("div");
  host.style.cssText = "position:absolute;left:0;top:0;z-index:99999;background:var(--pf-surface)";
  document.body.append(host);
  const face = source.cloneNode(true);
  face.removeAttribute("data-price");
  face.querySelectorAll(".sf-price, .sf-price-other").forEach((n) => n.remove());
  host.append(face);
  const h3 = face.querySelector("h3");
  const layout = () => {
    const shown = [...h3.querySelectorAll(":scope > span")].find((s) => getComputedStyle(s).display !== "none") ?? h3;
    const node = shown.firstChild; const text = node.textContent;
    const box = h3.getBoundingClientRect(); const range = document.createRange();
    const lh = parseFloat(getComputedStyle(h3).fontSize);
    let prevTop = null, prevIndex = -1, plain = 0, overflow = false; const breaks = [];
    for (let i = 0; i < text.length; i += 1) {
      if (text[i] === "\u00ad") continue;
      plain += 1;
      if (text[i] === " ") continue;
      range.setStart(node, i); range.setEnd(node, i + 1);
      const rect = [...range.getClientRects()].filter((r) => r.width > 0.01).pop(); if (!rect) continue;
      if (rect.right > box.right + 0.5) overflow = true;
      if (prevTop !== null && rect.top - prevTop > lh * 0.5) {
        const between = text.slice(prevIndex + 1, i);
        const kind = between.includes(" ") ? "space" : between.includes("\u00ad") ? "soft" : text[prevIndex] === "-" ? "hard" : "mid";
        breaks.push(`${plain - 1}${{ space: "_", soft: "~", hard: "-", mid: "|" }[kind]}`);
      }
      prevTop = rect.top; prevIndex = i;
    }
    return `${breaks.join(",")}${overflow ? "!" : ""}`;
  };
  const out = [];
  for (const job of jobs) {
    face.style.width = `${job.width}px`;
    if (job.long) h3.setAttribute("data-long", ""); else h3.removeAttribute("data-long");
    const row = { name: job.name, width: job.width };
    for (const variant of ["HEAD", "CSS", "A"]) {
      h3.innerHTML = job[variant];
      if (variant === "CSS" && job.cssHold) h3.setAttribute("data-nine-hold", ""); else h3.removeAttribute("data-nine-hold");
      if (variant === "CSS") h3.setAttribute("data-main-markup", ""); else h3.removeAttribute("data-main-markup");
      try { row[variant] = layout(); } catch (error) { return [{ debug: true, variant, job, html: h3.innerHTML, spans: [...h3.children].map((s) => s.className + ':' + getComputedStyle(s).display) }]; }
    }
    h3.removeAttribute("data-nine-hold");
    out.push(row);
  }
  return out;
}, [jobs, faceKind]);
await context.close(); await browser.close(); server.close();
if (results[0]?.debug) { console.log(JSON.stringify(results[0])); process.exit(1); }
writeFileSync(`${OUT}/proof-${faceKind}-${theme}.json`, JSON.stringify(results));
const SURFACES = [128, 117, 131, 82, 101.7, 168, 106.7, 116.7, 124, 328, 267.5, 101.3, 111.5, 119, 150, 340, 52, 62];
for (const [label, only] of [["18 surface widths", (w) => SURFACES.includes(w)], ["full sweep 50-372", () => true]]) {
  const rows = results.filter((r) => only(r.width));
  const headDiff = rows.filter((r) => r.HEAD !== r.A), cssDiff = rows.filter((r) => r.CSS !== r.A);
  console.log(`${faceKind} ${theme} ${label}: ${rows.length} layouts | HEAD (third copy) differs from A: ${headDiff.length} | CSS hyphens:none differs from A: ${cssDiff.length} (${new Set(cssDiff.map((r) => r.name)).size} names)`);
  for (const r of cssDiff.slice(0, 12)) console.log(`    CSS != A  ${r.name} @${r.width}: css ${r.CSS} | A ${r.A}`);
  for (const r of headDiff.slice(0, 12)) console.log(`    HEAD != A ${r.name} @${r.width}: head ${r.HEAD} | A ${r.A}`);
}
