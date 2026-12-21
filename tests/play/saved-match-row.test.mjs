// The Play setup's "Your match is waiting · Resume" row (app/play/saved-match-row.tsx): with PLAY opening the game
// choice, it is the setup's way back to a kept match, including the saves nothing else offers (an unattended Auto
// bout, a retired or other-rules save). Rendered to static markup against an in-memory device store.
import "../helpers/tsx-hooks.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const data = new Map();
const memory = { get length() { return data.size; }, key: (index) => [...data.keys()][index] ?? null, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) };
globalThis.window ??= { localStorage: memory, sessionStorage: memory, location: { hash: "" }, addEventListener() {}, removeEventListener() {}, dispatchEvent() {} };
const { setSaveBackend } = await import("../../app/platform/save-store.ts");
setSaveBackend("local", () => memory);
const { SavedMatchRow } = await import("../../app/play/saved-match-row.tsx");
const { RULES_REVISION } = await import("../../app/mat/resumable-save.ts");

const SLOT = "paper-fu:ddb-engine-duel";
const save = (setup, extra = {}) => JSON.stringify({ format: 2, setup: { mode: "quick-duel", seed: 1, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-011"], humanSeats: [0], rulesVersion: RULES_REVISION, edition: "second-printing", table: {}, ...setup }, decisions: [], ...extra });
const row = () => renderToStaticMarkup(h(SavedMatchRow));

test("no kept match: no row", () => {
  data.clear();
  assert.equal(row(), "");
});

test("a kept match: the row names it and links to #play/resume", () => {
  data.clear();
  data.set(SLOT, save());
  const html = row();
  assert.match(html, /<p class="play-resume-row">/);
  assert.match(html, /<b>Your match is waiting<\/b> <span>[^<]+<\/span>/);
  assert.match(html, /<a class="play-resume-row__go" href="#play\/resume" aria-label="Resume [^"]+">Resume <span aria-hidden="true">→<\/span><\/a>/, "a real link: Enter and a focus ring come with it");
});

test("a save only the mat can handle (unattended Auto, other rules) still gets the row, with the plain label", () => {
  for (const kept of [save({ rulesVersion: "older" }), save({}, { reel: true, unattended: true })]) {
    data.clear();
    data.set(SLOT, kept);
    assert.match(row(), /href="#play\/resume"/);
  }
  data.clear();
  data.set(SLOT, save({ rulesVersion: "older" }));
  assert.match(row(), /<span>the match saved on the mat<\/span>/, "an other-rules save has no label of its own");
});

test("the row tops both setups and keeps to tokens, 44px and the blue selected look (never ember or green)", () => {
  const setup = readFileSync(new URL("../../app/play/play-setup.tsx", import.meta.url), "utf8");
  assert.match(setup, /<FirstMatchOffer \/><SavedMatchRow \/>\{bossMode \?/, "the phone ticket");
  assert.match(setup, /<FirstMatchOffer \/>\n\s+<SavedMatchRow \/>\n\s+<header className="play-desk__bar">/, "the desktop steps");
  const css = readFileSync(new URL("../../app/play/play-setup.css", import.meta.url), "utf8");
  const block = css.slice(css.indexOf(".play-resume-row {"), css.indexOf(".play-resume-row__go:focus-visible"));
  assert.match(block, /min-height: 44px/);
  assert.doesNotMatch(block, /#[0-9a-f]{3,6}\b|green|--pf-action|--pf-guard/i);
  assert.match(css, /\.play-resume-row__go:focus-visible \{ outline: 3px solid var\(--pf-focus\)/);
});

test("the row follows the slot while the setup is open: a finished or handed-back Auto bout, another tab, any save", () => {
  const source = readFileSync(new URL("../../app/play/saved-match-row.tsx", import.meta.url), "utf8");
  assert.match(source, /\[AUTO_FINISHED_EVENT, LIVE_BOUT_EVENT, LIVE_RETURN_EVENT, "storage"\]/);
  assert.match(source, /onSaveChange\(listener\)/);
  assert.match(source, /useSyncExternalStore\(subscribe, keptLabel, keptLabel\)/);
});
