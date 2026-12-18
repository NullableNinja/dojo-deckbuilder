// Design study W2-04: Home has one lead at every width. homeLead() decides it, the phone card and the wide stage both
// draw it, and the wide stage no longer carries a second Orientation Day band or its own "Pick your fight" copy.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { homeLead } from "../../app/home/home-lead.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const NO_LADDER = { active: null, floors: 7 };
const play = { kind: "play", faceOff: { fighterId: "F1", opponentId: "F2" }, lastPlayed: true };
const offer = { onStart: () => "start", onSkip: () => "skip", cast: { fighterId: "SENSEI", guest: { name: "Dummy", stats: { ATK: "4" }, cutout: "dummy-folder" } } };

test("a kept match leads, with its opponent opposite; a page lead stands alone", () => {
  const match = { label: "Quick Duel", fighterId: "F1", opponentId: "F2", fighterName: "Ann", opponentName: "Bo", moves: 3 };
  const lead = homeLead({ kind: "match", match, faceOff: { fighterId: "F1", opponentId: "F2" } }, NO_LADDER, offer);
  assert.equal(lead.action, "Resume the match");
  assert.equal(lead.detail, "Quick Duel · Ann vs Bo");
  assert.equal(lead.opponentId, "F2");
  assert.equal(lead.intro, undefined, "a waiting match outranks Orientation Day");
  assert.equal(homeLead(play, NO_LADDER).opponentId, null);
});

test("a Ladder run in progress leads over Orientation and Story", () => {
  const ladder = { active: { fighterId: "F3", floor: 2, floorName: "Accounts Payable" }, floors: 7 };
  const lead = homeLead(play, ladder, offer);
  assert.deepEqual([lead.title, lead.detail, lead.action, lead.fighterId, lead.venue], ["Accounts Payable", "Corporate Ladder · Floor 2 of 7", "Continue run", "F3", "office"]);
});

test("a new player's lead is Orientation Day: an action, a quiet skip, and an intro the shell holds notes for", () => {
  const lead = homeLead(play, NO_LADDER, offer);
  assert.deepEqual([lead.title, lead.action, lead.secondary.label, lead.intro], ["Orientation Day", "Fight the Dummy", "I know the drill", true]);
  assert.equal(lead.onAct(), "start");
  assert.equal(lead.secondary.onAct(), "skip");
  assert.deepEqual([lead.fighterId, lead.opponentId, lead.guest.cutout], ["SENSEI", null, "dummy-folder"], "the guided fight's own two fighters face off");
});

test("Orientation's cast for pictures comes from the match's own content: no lookup, no name in code", async () => {
  const { orientationCast } = await import("../../app/learn/orientation.ts");
  const match = { fighterId: "SENSEI", opponent: { catalogId: "TUTORIAL-ONLY", name: "Practice Pal", cutout: "pal", stats: { ATK: "4" } } };
  assert.deepEqual(orientationCast(match), { fighterId: "SENSEI", guest: { name: "Practice Pal", stats: { ATK: "4" }, cutout: "pal" } });
  for (const file of ["first-match.json", "first-match-second-printing.json"]) {
    const { cutout } = JSON.parse(read(`content/tours/${file}`)).match.opponent;
    assert.ok(existsSync(new URL(`../../app/assets/fighters/${cutout}/portrait.webp`, import.meta.url)), `${file}: the opponent's picture folder exists`);
  }
  const shell = read("app/shell/companion-app.tsx");
  assert.match(shell, /import\("\.\.\/learn\/orientation"\)\.then\(\(module\) => \{ if \(live\) setCast\(module\.orientationCast\(\)\); \}\)/, "loaded lazily: the match data must stay out of first paint");
  assert.doesNotMatch(shell, /^import .*from "\.\.\/learn\/orientation";/m);
  assert.doesNotMatch(read("app/learn/orientation.ts") + read("app/home/home-lead.ts") + read("app/home/mobile-dojo-home.tsx"), /\.name === /, "nobody is found by name");
});

test("otherwise the Corporate Ladder is the lead, the same words at every width", () => {
  const lead = homeLead(play, NO_LADDER);
  assert.deepEqual([lead.title, lead.detail, lead.action, lead.route], ["The Corporate Ladder", "Pick a fighter · 7 floors", "Start a run", { page: "fieldtest" }]);
});

test("the wide stage draws homeLead too: no second band, no copy of its own", () => {
  const shell = read("app/shell/companion-app.tsx");
  assert.match(shell, /const lead = homeLead\(hero, fieldTestStatus\(\), oriented \? undefined : \{ onStart: launchOrientation, onSkip: dismissOrientation, cast: loadedCast \?\? \{ fighterId: hero\.faceOff\.fighterId \} \}\);/);
  assert.match(shell, /\{compact \? <MobileDojoHome hero=\{hero\} lead=\{lead\} \/> :/);
  assert.match(shell, /<h1 id="bout-title">\{lead\.title\}<em>\{lead\.detail\}<\/em><\/h1>/);
  assert.match(shell, /<LeadActions lead=\{lead\} actionClass="bout-fight" secondaryClass="button ghost" \/>/);
  assert.doesNotMatch(shell, /orientation-band|heroCopy|Pick your fight/);
  assert.doesNotMatch(read("app/ui/globals.css") + read("app/home/home-folder.css"), /\.orientation-band/, "its styles left with it");
});

test("both widths hold the shell's notes while Orientation Day is the lead, and the actions are one pair", () => {
  assert.match(read("app/shell/companion-app.tsx"), /\{lead\.intro && <ShellHold reason="intro" \/>\}/);
  const phone = read("app/home/mobile-dojo-home.tsx");
  assert.match(phone, /\{lead\.intro && <ShellHold reason="intro" \/>\}/);
  assert.match(phone, /<div className="home-lead-actions action-pair">/);
  assert.match(read("scripts/probes/action-groups-check.mjs"), /row: "\.home-lead-actions"/);
});

test("slow fighter art shows a paper silhouette until it loads", () => {
  assert.match(read("app/home/home-fighter-art.tsx"), /<span className="home-fighter-art" data-loaded=\{loaded \|\| undefined\}>/);
  const css = read("app/home/mobile-dojo-home.css");
  assert.match(css, /\.home-fighter-art:not\(\[data-loaded\]\)::before \{[^}]*var\(--pf-cutout-paper\)/);
  assert.match(css, /\.mobile-dojo-home \{[^}]*max-width: 650px;/, "a tablet keeps the phone column, capped");
});
