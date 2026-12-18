// Design study W1-02: on the computer's turn the dock led with "Take the hit" even when a legal Guard was in hand, and
// guarding needed a hidden tap. Now a legal guard leads (one: "Guard with <card>"; several: "Choose a guard" lifts the
// first), "Take the hit" is the secondary, and HP loss reads ▼, not ▲. Presentation only: the same commit path, no bot logic.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { legalGuards } from "../../app/mat/guard-choice.ts";

const card = (id, name = id) => ({ instanceId: id, name });
const defense = (ids) => ({ kind: "defense", playerId: 0, options: [{ id: "pass" }, ...ids.map((id) => ({ id }))] });

test("legal guards are the hand cards the open defense window offers, in hand order", () => {
  const hand = [card("a"), card("b"), card("c")];
  assert.deepEqual(legalGuards(defense(["c", "a"]), hand).map((entry) => entry.instanceId), ["a", "c"]);
  assert.deepEqual(legalGuards(defense([]), hand), [], "only 'pass' offered: no guard");
  assert.deepEqual(legalGuards({ ...defense(["a"]), kind: "reversal" }, hand), [], "a Reversal window is not a guard");
  assert.deepEqual(legalGuards(null, hand), []);
});

test("the dock leads with guarding when a guard is legal, and Take the hit steps back", () => {
  const parts = readFileSync(new URL("../../app/mat/mat-parts.tsx", import.meta.url), "utf8");
  assert.match(parts, /const guards = selectedUse \? \[\] : legalGuards\(handChoice, human\.hand\);/);
  assert.match(parts, /label: guards\.length === 1 \? `Guard with \$\{guards\[0\]\.name\}` : "Choose a guard"/);
  assert.match(parts, /run: \(\) => \(guards\.length === 1 \? commit\(guards\[0\]\) : select\(guards\[0\]\)\)/);
  assert.match(parts, /tone: lead\(Boolean\(selectedUse\) \|\| guards\.length > 0\)/);
  assert.match(parts, /export const PREVIEW_ICON: Record<PreviewTone, string> = \{ hit: "▼"/);
  assert.match(readFileSync(new URL("../../app/mat/match-table.tsx", import.meta.url), "utf8"), /select: \(card: EngineCard\) => setSelectedId\(card\.instanceId!\)/);
});

test("sideways, the dock's answers stack full width in the action column (Take the hit was squeezed to ~84px and cut)", () => {
  const css = readFileSync(new URL("../../app/mat/phone-mat.css", import.meta.url), "utf8");
  assert.match(css, /\.phone-mat \.pm-side > \.pm-dock \.pm-dock-buttons \{ flex-direction: column; \}/);
  assert.match(css, /\.phone-mat \.pm-side > \.pm-dock \.pm-dock-buttons > button \{ flex: none; \}/);
});

test("an incoming strike owns the phone rail: the Scene chip steps aside while it shows", () => {
  assert.match(readFileSync(new URL("../../app/mat/phone-mat.css", import.meta.url), "utf8"), /\.phone-mat \.pm-arena-rail:has\(\.pm-incoming\) \.pm-location \{ display: none; \}/);
});
