// The Field Agent ID card's content (app/platform/agent-card-model.ts, docs/design/nav-shell/plan.md M5). One model for all three
// designs, so the owner's pick is a renderer swap; Settings is one tap from the opened card in every variant.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { CARD_VARIANT, LIGHTING_CHOICES, accountStrip, packsButton, photoStamp } from "../../app/platform/agent-card-model.ts";
import { shellAppSource } from "../helpers/shell-source.mjs";

test("the stamp on the photo says the account state at a glance", () => {
  assert.deepEqual(photoStamp("local", "off"), { word: "Saved here", kind: "local" });
  assert.deepEqual(photoStamp("out", "signed-out"), { word: "Local only", kind: "local" });
  assert.deepEqual(photoStamp("in", "synced"), { word: "On file", kind: "onfile" });
  assert.equal(photoStamp("attention", "offline").word, "Offline");
  assert.equal(photoStamp("attention", "attention").word, "Needs a look");
  assert.equal(photoStamp("framed", "signed-out").word, "Own tab only");
});

test("the account strip leads to sign-in when signed out, to the account when on file, to Saves without cloud, nowhere in a frame", () => {
  assert.equal(accountStrip("out", "signed-out", null).goesTo, "sign-in");
  assert.equal(accountStrip("in", "synced", "2 min ago").line, "Synced 2 min ago");
  assert.equal(accountStrip("in", "working", null).line, "Filing now…");
  assert.equal(accountStrip("attention", "offline", null).goesTo, "account");
  assert.deepEqual([accountStrip("local", "off", null).action, accountStrip("local", "off", null).goesTo], ["Back up", "saves"], "without sign-in, the way to another device is a save file: the strip opens Saves");
  assert.equal(accountStrip("framed", "signed-out", null).goesTo, null, "no account buttons inside a frame");
});

test("Packs and Lighting read honestly, and no closed mode is named or shown", () => {
  assert.equal(packsButton(1, false), null, "no Packs button at all while the Collection is closed");
  assert.deepEqual(packsButton(3, true), { label: "Packs", note: "3 ready" });
  assert.deepEqual(packsButton(0, true), { label: "Packs", note: "None waiting" });
  assert.deepEqual(LIGHTING_CHOICES.map((choice) => choice.id), ["system", "light", "dark"], "Device keeps following the device");
});

test("the card is one renderer swap away from the owner's pick, and Settings is on its front", () => {
  assert.equal(CARD_VARIANT, "c", "the owner's pick (Dec 12)");
  const card = readFileSync(new URL("../../app/platform/agent-card.tsx", import.meta.url), "utf8");
  assert.match(card, /onKeyDown=\{\(event\) => trapTab\(event, ref\.current\)\}/, "Tab stays inside the card");
  assert.match(card, /props\.face === "front"\s*\? <section key="front"/, "only the face in view is drawn: the hidden face is never in the tab order");
  const shell = shellAppSource();
  assert.match(shell, /<AgentCard open=\{userMenuOpen\} variant=\{CARD_VARIANT\}/, "the ID card is the user menu");
  assert.doesNotMatch(shell, /user-menu-panel/, "the old menu panel is gone");
  for (const kept of ["<AgentNameForm", "<TimesheetMeter", "openBeforeYouGo()", 'goTo("settings")']) assert.ok(shell.includes(kept), `the card keeps ${kept}`);
  assert.match(card, /const FRONTS: Record<CardVariant,/);
  assert.match(card, /useModalDialog\(ref, props\.open\)/, "a modal dialog: focus kept inside, Escape closes, focus back on the badge");
  assert.match(card, /<b>Settings<\/b>/);
  assert.match(card, /role="radiogroup"/);
  assert.match(card, /<div className="agent-card-extras"><WhatsNewRow whatsNew=\{props\.whatsNew\} \/>\{props\.extras\}<\/div>/, "What's new heads the rows, with room for the Timesheet, Before you go and While you were out");
  assert.match(card, /<summary>Change your name<\/summary>\{props\.nameForm\}/, "the card hosts the change-name form");
  assert.match(card, /discriminatorFor\(agent\.agentSeed\)/, "the dealt handle's number");
  assert.doesNotMatch(card, /Accent/, "the read-only Accent row is gone");
  // The shared meter in its simple form (the owner, Dec 12): "265 / 450 Merit to Level 3", the bar and the next reward;
  // what counts as Merit only is in the Merit term slip (tap "Merit"), not a standing line.
  assert.match(card, /<LevelMeter state=\{props\.career\} simple \/>/);
  assert.match(card, /\{props\.onWardrobe && <button type="button" className="agent-card-wardrobe" onClick=\{props\.onWardrobe\}>Wardrobe/, "the Wardrobe is one tap from the card");
});

test("the card's level block is the bar, \"265 / 450 Merit to Level 3\" and the next reward; Spare Merit lives in the Merit slip", () => {
  const meter = readFileSync(new URL("../../app/career/level-meter.tsx", import.meta.url), "utf8");
  const simple = meter.slice(meter.indexOf("if (simple) return"), meter.indexOf("return <div className={`level-meter${compact"));
  assert.match(simple, /<Term id="merit">\{formatAmount\(progress\.into\)\} \/ \{formatAmount\(progress\.span\)\} Merit to \{shortGoal\}<\/Term>/, "the Merit ⓘ ends the line (A11Y-D24)");
  assert.doesNotMatch(simple, /meritOnlyNote|level-meter-only|toward level/, "no standing Merit-only line");
  assert.match(simple, /Next reward/);
  const manual = JSON.parse(readFileSync(new URL("../../content/field-manual.json", import.meta.url), "utf8"));
  const merit = JSON.stringify(manual).match(/"id":"merit","term":"Merit"[^}]*"meaning":"([^"]+)"/)[1];
  assert.match(merit, /Merit that does not count is Spare Merit/);
  assert.match(merit, /All your Merit fills Petty Cash/, "Spare Merit is still yours: every Merit fills Petty Cash (wallet.mjs), Spare Merit just does not move the level");
});
