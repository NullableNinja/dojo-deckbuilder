// The Ladder bout card's two ways to play (app/ladder/ladder-stop-panel.tsx BoutChoices): on a paid bout the better-paying
// choice, hand play, leads as the primary button; on a grudge match, which pays nothing, the reel keeps the lead (W1-11).
import test from "node:test";
import assert from "node:assert/strict";
import "../helpers/tsx-hooks.mjs";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const { BoutChoices } = await import("../../app/ladder/ladder-stop-panel.tsx");
const noop = () => {};
const render = (props) => renderToStaticMarkup(h(BoutChoices, { battling: false, onAuto: noop, onFightYourself: noop, ...props }));
const buttons = (markup) => [...markup.matchAll(/<button[^>]*class="([^"]*)"[^>]*>([^<]*)</g)].map(([, className, label]) => ({ className, label }));

test("a paid bout leads with hand play, the better-paying choice, as the primary button", () => {
  const [first, second] = buttons(render({ handFirst: true, autoLabel: "Auto-battle" }));
  assert.deepEqual(first, { className: "button primary", label: "Fight it yourself" });
  assert.deepEqual(second, { className: "button ghost", label: "Auto-battle" });
});

test("a grudge match, off the clock, keeps the reel first", () => {
  const [first, second] = buttons(render({ handFirst: false, autoLabel: "Watch the reel" }));
  assert.deepEqual(first, { className: "button primary", label: "Watch the reel" });
  assert.deepEqual(second, { className: "button ghost", label: "Fight it yourself" });
});

test("each button points at its own pay line", () => {
  const markup = render({ handFirst: true, autoLabel: "Auto-battle", autoPayId: "auto-pay", handPayId: "hand-pay" });
  assert.match(markup, /aria-describedby="hand-pay"[^>]*>Fight it yourself/);
  assert.match(markup, /aria-describedby="auto-pay"[^>]*>Auto-battle/);
});
