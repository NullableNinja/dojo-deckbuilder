// An Office Incident's choices on the Corporate Ladder (app/ladder/run-offers.tsx): a choice the run cannot pay for (it costs
// more Petty Cash than the run holds; app/ladder/ladder-run.ts marks it `disabled` and chooseIncident refuses it) must look and
// act unavailable, and say why, instead of being a live button that does nothing.
import test from "node:test";
import assert from "node:assert/strict";
import "../helpers/tsx-hooks.mjs";

const { IncidentChoices } = await import("../../app/ladder/run-offers.tsx");
const flatten = (node) => (node && typeof node === "object" ? [node, ...[node.props?.children].flat().flatMap(flatten)] : []);
const text = (node) => flatten(node).flatMap((child) => [child.props?.children].flat()).filter((value) => typeof value === "string").join(" ");

test("an Office Incident choice the run cannot afford is a disabled button that says why", () => {
  const chosen = [];
  const choices = [{ label: "Buy a real gift", summary: "−2 Petty Cash", disabled: true }, { label: "Regift a mug", summary: "Nothing happens" }];
  const buttons = flatten(IncidentChoices({ choices, onChoose: (index) => chosen.push(index), disabledText: "Not enough Petty Cash" })).filter((node) => node.type === "button");
  assert.equal(buttons.length, 2);
  assert.equal(buttons[0].props.disabled, true, "the unaffordable choice is disabled");
  assert.match(text(buttons[0]), /Not enough Petty Cash/);
  assert.ok(!buttons[1].props.disabled, "the affordable one stays live");
  assert.doesNotMatch(text(buttons[1]), /Not enough/);
});
