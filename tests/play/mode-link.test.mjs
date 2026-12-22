// Row 16 of docs/qa/new-player-30min.md: a link into a mode the player has not opened says when it opens and leads
// nowhere (app/play/mode-locks.ts, app/play/mode-link.tsx). One rule for every mode, read from the career's mode access.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { opensAt, opensAtWords } from "../../app/play/mode-locks.ts";
import { modeAccess, modeOfRoute } from "../../app/play/mode-unlocks.ts";
import { economy } from "../../app/career/career.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
/** A player's access as app/play/mode-gate.tsx modeAccessFor builds it, for a level and the modes they have played. */
const accessAt = (level, { used = [], everything = false } = {}) => {
  const facts = { level, used: new Set(used), everything, unlockLevel: economy.modeUnlockLevel };
  return { forRoute: (route) => { const mode = modeOfRoute(route); return mode ? modeAccess(mode, facts) : null; } };
};

test("a locked route opens at its mode's level; an open one, or one no mode gates, is null", () => {
  const recruit = accessAt(1);
  for (const page of ["forge", "cards", "today", "jobs"]) {
    const level = opensAt(recruit, { page });
    assert.ok(Number.isInteger(level) && level > 1, `${page} is locked at Level 1 (opens at ${level})`);
  }
  for (const page of ["fieldtest", "campaigns", "playtest", "bulletin"]) assert.equal(opensAt(recruit, { page }), null, `${page} is open at Level 1`);
  assert.equal(opensAt(accessAt(60), { page: "forge" }), null, "a veteran has the Forge");
  assert.equal(opensAt(accessAt(1, { everything: true }), { page: "forge" }), null, "everything open: nothing is locked");
  assert.equal(opensAt(accessAt(1, { used: ["forge"] }), { page: "forge" }), null, "a mode once played stays open");
});

test("every locked link says when it opens in the same words", () => {
  assert.equal(opensAtWords(7), "Opens at Clearance Level 7");
  assert.match(read("app/play/mode-link.tsx"), /<small className="mode-locked-when">\{opensAtWords\(level\)\}<\/small>/);
});

test("the links a new player met locked now say when they open", () => {
  assert.match(read("app/home/home-work.tsx"), /<ModeLink route=\{\{ page: "today" \}\} className="home-work-link" arrow saysWhen=\{false\}>Today’s work<\/ModeLink><OpensAtStamp \/>/, "Home's Today's work: the stamp beside it says when");
  const arc = read("app/story/story-arc-complete.tsx");
  assert.match(arc, /const forgeOpensAt = useOpensAt\(\{ page: "forge" \}\);/);
  assert.match(arc, /forgeOpensAt === null \? <button[^>]*onClick=\{onForge\}>Forge<\/button> : <LockedEntry level=\{forgeOpensAt\}>Forge<\/LockedEntry>/);
  const fundamentals = read("app/learn/fundamentals-page.tsx");
  assert.match(fundamentals, /const libraryOpensAt = useOpensAt\(\{ page: "cards" \}\);/);
  assert.match(fundamentals, /libraryOpensAt === null \? <button[^\n]*?>Visit the Library<\/button> : <LockedEntry level=\{libraryOpensAt\}>/);
});

test("a World Change line names where it really shows, and when a locked mode there opens", () => {
  const world = read("app/story/story-world.tsx");
  assert.doesNotMatch(world, /Home: this Bulletin is pinned/, "the pinned Bulletin is on the Department Bulletin, not Home");
  assert.match(world, /case "home\.pin": return "The Department Bulletin: pinned until you read it";/);
  assert.match(world, /"jobBoard\.add": \{ page: "jobs" \}/);
  assert.match(world, /return level === null \? line : `\$\{line\} \(\$\{opensAtWords\(level\)\}\)`;/);
});

test("Home's Clearance chip is the player's own level, plain while the record is locked; Settings' Library tiles say when", () => {
  const strip = read("app/home/home-strip.tsx");
  assert.match(strip, /<ModeLink route=\{DOJO_RECORD_ROUTE\} className="home-strip-record" saysWhen=\{false\}>/, "no \"Opens at\" on the player's own level");
  assert.match(strip, /\.\{recordOpen && " Open your Dojo Record\."\}/, "a screen reader is told it opens the record only when it does");
  const settings = read("app/shell/settings-page.tsx");
  assert.match(settings, /const libraryOpensAt = useOpensAt\(\{ page: "cards" \}\);/);
  assert.equal(settings.match(/<LockedEntry level=\{libraryOpensAt\}>/g)?.length, 2, "both of the record's ways into the Library");
});

