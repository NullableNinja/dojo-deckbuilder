// The Gold Stars owner-path fixes (the lead's list, Dec 22): a level that waits on a seal says what is left and links to
// the Seals tab; where upgrades play is one sentence from the Forge Five policy; a blocked File tap guides in place
// instead of a toast; the rank shows once on a rank-up; and the fighter picker lists who can file now first.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { sealsFor } from "../../app/career/personnel.ts";
import { emptyWorkshop, fileBlocker, fileTrackLevel, stampWallet, trackLevels } from "../../app/forge/workshop.ts";
import { FORGE_FIVE_POLICY } from "../../app/forge/forge-five.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const record = (matches, wins, fastestWin = null) => ({ matches, wins, damage: 0, biggest: 0, fastestWin, cards: {}, lastPlayed: "", payGrade: 0 });
const toGo = (fighter) => Object.fromEntries(sealsFor(fighter).map((seal) => [seal.id, seal.toGo]));

test("each seal says what is left, in the player's words, and nothing once earned", () => {
  assert.deepEqual(toGo(undefined), { bronze: "play 3 more matches", silver: "win 5 more matches", gold: "win 12 more matches, one of them inside 6 rounds" });
  assert.deepEqual(toGo(record(2, 4, 8)), { bronze: "play 1 more match", silver: "win 1 more match", gold: "win 8 more matches, one of them inside 6 rounds" });
  assert.deepEqual(toGo(record(20, 12, 9)), { bronze: "", silver: "", gold: "win a match inside 6 rounds" });
  assert.deepEqual(toGo(record(20, 11, 5)), { bronze: "", silver: "", gold: "win 1 more match" });
  assert.deepEqual(toGo(record(20, 12, 5)), { bronze: "", silver: "", gold: "" });
});

test("fileBlocker is the one check filing uses: a level waiting on a seal or Gold Stars, null when it can be filed", () => {
  const fighter = "DDB-CHR-CORE-001";
  const at = "2026-12-22T00:00:00.000Z";
  let workshop = { ...emptyWorkshop(), grants: [{ source: "test", count: 3, at }] };
  for (const _ of [1, 2]) workshop = fileTrackLevel(workshop, stampWallet(workshop, null), fighter, { seals: new Set(), at, visit: "v" }).workshop;
  const sealed = trackLevels()[2];
  assert.ok(sealed.needs, "level 3 asks for a seal");
  assert.equal(fileBlocker(workshop, stampWallet(workshop, null), fighter, new Set()), `Earn this fighter's ${sealed.needs[0].toUpperCase()}${sealed.needs.slice(1)} Seal first.`);
  assert.equal(fileBlocker(workshop, stampWallet(workshop, null), fighter, new Set([sealed.needs])), null);
  assert.equal(fileTrackLevel(workshop, stampWallet(workshop, null), fighter, { seals: new Set(), at, visit: "v" }).error, fileBlocker(workshop, stampWallet(workshop, null), fighter, new Set()));
});

test("where upgrades play is one sentence, from the Forge Five policy, and it never claims Story Mode", () => {
  assert.match(FORGE_FIVE_POLICY.playsIn, /Never in Story Mode/);
  for (const excluded of ["saga", "story-mode"]) assert.ok(FORGE_FIVE_POLICY.excluded.includes(excluded), `${excluded} stays excluded: upgrades never play in Story bouts`);
  // Said once: the track panel shows it (on the Forge and on the Personnel File); the Forge page keeps no copy of its own.
  assert.match(read("app/career/fighter-track-panel.tsx"), /FORGE_FIVE_POLICY\.playsIn/);
  for (const screen of ["app/career/fighter-track-panel.tsx", "app/forge/forge-gold-stars.tsx"]) {
    assert.doesNotMatch(read(screen), /Story Mode chapters, the Corporate Ladder|Upgrades never count in|playsIn\}<\/p>/, `${screen} keeps no second wording`);
  }
});

test("the track panel: the seal hint links to the Seals tab, a blocked tap guides in place, the rank shows once", () => {
  const panel = read("app/career/fighter-track-panel.tsx");
  assert.match(panel, /text: `\$\{seal\.name\}: \$\{seal\.toGo\} as \$\{fighterName\}\.`/, "\"Bronze Seal: play 2 more matches as Auntie Parry.\"");
  assert.match(panel, /<ModeLink route=\{\{ page: "personnel", tab: "seals" \}\}>See the Seals tab<\/ModeLink>/);
  assert.match(panel, /if \(blocked\) \{ setNudged\(\(count\) => count \+ 1\); return; \}/, "no filing attempt, so no \"Nothing changed\" toast");
  assert.match(panel, /<span aria-hidden="true">Promoted<\/span><span className="sr-only">Promoted to \{promoted\}<\/span>/, "the stamp names the rank; the banner does not repeat it");
});

test("the fighter picker marks who can file now and lists them first", () => {
  const screen = read("app/forge/forge-gold-stars.tsx");
  assert.match(screen, /readyFirst\(fighters, ready\)\.map/);
  assert.match(screen, /ready\.has\(entry\.catalogId\) \? " · ready" : ""/);
  assert.match(screen, /trackLevel\(workshop, entry\.catalogId\) > 0 && !fileBlocker\(workshop, wallet, entry\.catalogId, earned\(entry\.catalogId\)\)/, "ready: on the track, and fileBlocker finds nothing in the way");
  assert.match(read("app/forge/workshop.css"), /\.workshop-field :is\(select, input\) \{\n  min-width: 0; max-width: 100%;/, "a long option never widens a phone");
});
