// The Field Agent badge's accessible name starts with the words the badge shows (WCAG 2.5.3 Label in Name), so a
// voice-control user who says "click Rolling Copier CL 30" reaches it, and a screen reader still hears the full story.
import assert from "node:assert/strict";
import test from "node:test";
import { badgeLabel } from "../../app/platform/agent-badge.ts";

const shown = (parts) => parts.join(" ").toLowerCase();
const spoken = (label) => label.toLowerCase().replace(/[.,:]/g, "");

test("the badge's name begins with its visible name, level and save word", () => {
  const label = badgeLabel({ name: "Rolling Copier", level: 30, word: "Saved here", sentence: "Saved on this device", ticketsWaiting: 0 });
  assert.ok(spoken(label).startsWith(shown(["Rolling Copier", "CL 30", "Saved here"])), label);
  assert.match(label, /Field Agent ID card/);
  assert.match(label, /Clearance Level 30/);
  assert.match(label, /Saved on this device\./);
});

test("with no level the name still leads with what shows, and tickets are said last", () => {
  const label = badgeLabel({ name: "Rookie", level: null, word: "Guest", sentence: "Not signed in: progress is only on this device", ticketsWaiting: 2 });
  assert.ok(spoken(label).startsWith(shown(["Rookie", "Guest"])), label);
  assert.doesNotMatch(label, /Clearance Level|CL /);
  assert.match(label, /2 Booster Tickets waiting\.$/);
});

test("unopened What's new news is said last, after the tickets", () => {
  const label = badgeLabel({ name: "Rookie", level: 3, word: "Saved here", sentence: "Saved on this device", ticketsWaiting: 1, news: true });
  assert.match(label, /1 Booster Ticket waiting\. New updates in What's new\.$/);
});

test("the badge's lines are separate words in its text, so a tool reading it hears 'Rolling Copier CL 30', not 'CopierCL'", async () => {
  const { readFileSync } = await import("node:fs");
  const source = readFileSync(new URL("../../app/platform/agent-badge-button.tsx", import.meta.url), "utf8");
  assert.match(source, /<span className="agent-badge-name">\{name\}<\/span>\{" "\}\{level !== null && <><b>CL \{level\}<\/b>\{" "\}<\/>\}<small>\{word\}<\/small>/);
});
