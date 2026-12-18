// A special match's verdicts (app/result/verdicts-by-kind.tsx) load only for a special match, never with every mat
// (docs/perf/mat-first-frame-plan.md, step 1). A verdict can file what it shows, so the bout waits for them: the
// Face-off holds Fight (and Escape and the end of the banter), and a bout with no Face-off waits on the loading card.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const staticImports = (source) => [...source.matchAll(/^import (?!type)[^;]*? from "([^"]+)";/gm)].map((match) => match[1]);

test("the mat and its verdict wrapper reach the verdicts only through a dynamic import", () => {
  const wrapper = read("app/result/match-verdicts.tsx");
  assert.ok(!staticImports(wrapper).some((path) => /verdicts-by-kind|daily-bout-ui|quarterly-review-panel|exam-verdict|ladder-verdict|job-verdict|case-verdict/.test(path)), "no verdict module is imported statically");
  assert.match(wrapper, /import\("\.\/verdicts-by-kind"\)/);
  for (const path of ["app/mat/match-table.tsx", "app/mat/face-off.tsx"]) assert.doesNotMatch(read(path), /verdicts-by-kind/, path);
  assert.match(read("app/result/verdicts-by-kind.tsx"), /export function Verdict\(/);
});

test("a special match waits for its verdicts: Fight, Escape and the banter's end all go through the hold", () => {
  const faceOff = read("app/mat/face-off.tsx");
  assert.match(faceOff, /const ready = useVerdictsReady\(eventKind\);/);
  assert.match(faceOff, /aria-disabled=\{!ready \|\| undefined\} aria-busy=\{!ready \|\| undefined\} onClick=\{\(\) => \{ if \(!ready\) return;/, "the button is busy and inert while the verdicts load");
  assert.match(faceOff, /const done = useRef\(\(\) => \{ if \(readyNow\.current\) go\.current\(\); else waiting\.current = true; \}\);/, "Escape and the banter's end wait too");
  assert.match(faceOff, /useEffect\(\(\) => \{ if \(ready && waiting\.current\) \{ waiting\.current = false; go\.current\(\); \} \}, \[ready\]\);/, "a waiting start goes once the verdicts arrive");
  const table = read("app/mat/match-table.tsx");
  assert.match(table, /<VerdictsGate kind=\{session\.setup\.event\?\.kind\} holdsMat=\{!opensWithFaceOff\(session\)\}>/, "a bout without the Face-off waits on the loading card");
  assert.match(table, /eventKind=\{session\.setup\.event\?\.kind\}/);
});

test("a failed load shows the lazy-retry notice instead of a held mat, and a retry that succeeds opens it", () => {
  const wrapper = read("app/result/match-verdicts.tsx");
  assert.match(wrapper, /const VerdictsRetry = lazyWithRetry\(/);
  assert.match(wrapper, /if \(retry\) return <main className="page-shell shell">\{retry\}<\/main>;/);
  assert.match(wrapper, /\(error\) => \{ pending = null; throw error; \}/, "a failed fetch can be tried again");
});
