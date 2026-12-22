// The boon fan (x-factor proposal 8; app/ladder/field-offers.tsx, app/mat/card-fan.tsx): when "Ask me on boons" hands a
// boon back on a phone, the three offers fan up as cards on the mat's fan arc, each a button naming its offer, and a tap
// takes that offer through the same take the stop panel always used (takeByHand). Mounted with react-dom on the repo's
// small fake DOM; the arc is checked against app/mat/hand-layouts.ts.
import test from "node:test";
import assert from "node:assert/strict";
import "../helpers/tsx-hooks.mjs";
import { installFakeDom } from "../helpers/fake-dom.mjs";
import { newRun, offersFor, STOPS } from "../../app/ladder/ladder-run.ts";
import { pinRoster } from "../fixtures/base-roster.mjs";
import { FIGHTERS as RUN_FIGHTERS } from "../../app/ladder/run-kit.ts";

pinRoster(RUN_FIGHTERS);
installFakeDom();
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const React = await import("react");
const { createRoot } = await import("react-dom/client");
const { FieldOffers } = await import("../../app/ladder/field-offers.tsx");
const { takeByHand } = await import("../../app/ladder/ladder-run.ts");
const { fanArc } = await import("../../app/mat/card-fan.tsx");
const { fanSlots } = await import("../../app/mat/hand-layouts.ts");
const h = React.createElement;

const atBoon = () => ({ ...newRun("DDB-CHR-CORE-001", 7, "2026-12-11T08:00:00Z"), stop: STOPS.findIndex((stop) => stop.kind === "boon") });
const withoutTimes = ({ directedChoiceTimes, ...run }) => run;

/** Mounts the offers on a fresh root; returns the root's element and every save the panel made. */
function mount(props) {
  const saves = [];
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  React.act(() => root.render(h(FieldOffers, { compact: true, kind: "boon", onSave: (next) => saves.push(next), ...props })));
  return { host, saves, unmount: () => React.act(() => root.unmount()) };
}
const classes = (node) => (node.getAttribute("class") ?? "").split(" ");

test("the fan shows the three offers as buttons, on the mat's classic fan arc", () => {
  const run = atBoon();
  const { host, unmount } = mount({ run, fanned: true });
  const fan = host.querySelector(".card-fan");
  assert.ok(fan, "the offers fan up");
  assert.match(fan.getAttribute("aria-label"), /Pick one reward/);
  const slots = fan.findAll((node) => classes(node).includes("card-fan__slot"));
  const buttons = fan.findAll((node) => node.tagName === "BUTTON");
  assert.equal(slots.length, 3);
  assert.deepEqual(buttons.map((button) => button.textContent.includes(offersFor(run)[buttons.indexOf(button)].label)), [true, true, true], "each card names its offer, in the order dealt");
  assert.deepEqual(fanArc(3), fanSlots(3, 0, 0).map(({ rotate, drop }) => ({ rotate, drop })));
  assert.deepEqual(slots.map((slot) => slot.style.getPropertyValue?.("--fan-r") ?? slot.style["--fan-r"]), fanArc(3).map((slot) => `${slot.rotate}deg`));
  assert.equal(host.querySelector(".field-reward-accept"), null, "a tap takes: no select-then-confirm button");
  unmount();
});

test("a tap on a fanned card takes that offer through the same take as the list", () => {
  const run = atBoon();
  const fanned = mount({ run, fanned: true });
  fanned.host.querySelector(".card-fan").findAll((node) => node.tagName === "BUTTON")[2].click();
  assert.equal(fanned.saves.length, 1);
  assert.deepEqual(withoutTimes(fanned.saves[0]), withoutTimes(takeByHand(run, offersFor(run)[2])));
  fanned.unmount();
  // A wider screen's list (not compact) takes on a tap too, through the same call.
  const listed = mount({ run, compact: false });
  assert.equal(listed.host.querySelector(".card-fan"), null, "not fanned: the ordinary list");
  listed.host.querySelector(".field-offers").findAll((node) => node.tagName === "BUTTON")[2].click();
  assert.deepEqual(withoutTimes(listed.saves[0]), withoutTimes(fanned.saves[0]));
  listed.unmount();
});
