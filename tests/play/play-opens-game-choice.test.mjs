// PLAY always reaches the game choice (owner, Dec 18: "The play button automatically opens a battle now, it doesn't
// let me choose what type of game to play"). A kept match reopens on the mat only from an explicit resume control
// (#play/resume) or a reload of the mat; plain #play and every "Quick Duel" link open the setup.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseRoute, serializeRoute } from "../../app/shell/routing.ts";
import { homeLead } from "../../app/home/home-lead.ts";

const source = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("Play does not open a kept match on every visit", () => {
  assert.doesNotMatch(source("app/play/play-setup.tsx"), /return storedDuelToResume\(\) \? \{ start: "resume"/,
    "a kept match must not replace Pick a game for PLAY, the Desk's Play now tile or a Quick Duel link");
});

test("what #play opens on: the setup unless the player asked for the kept match or reloaded the mat", async () => {
  const { playOpening } = await import("../../app/play/play-opening.ts");
  const none = { launch: false, hotseat: false, kept: false, resumeAsked: false, matWasOnScreen: false };
  assert.equal(playOpening(none), "setup");
  assert.equal(playOpening({ ...none, kept: true }), "setup", "PLAY with a kept match opens the game choice");
  assert.equal(playOpening({ ...none, kept: true, resumeAsked: true }), "resume", "Resume the match reopens it");
  assert.equal(playOpening({ ...none, kept: true, matWasOnScreen: true }), "resume", "a reload mid-bout reopens it");
  assert.equal(playOpening({ ...none, resumeAsked: true }), "setup", "a stale resume link with nothing kept opens the setup");
  assert.equal(playOpening({ ...none, kept: true, launch: true }), "launch", "a queued special match still starts first");
  assert.equal(playOpening({ ...none, kept: true, hotseat: true }), "hotseat");
});

test("explicit resume controls carry #play/resume; PLAY and Quick Duel do not", () => {
  assert.deepEqual(parseRoute("#play/resume"), { page: "playtest", resume: true });
  assert.equal(serializeRoute({ page: "playtest", resume: true }), "#play/resume");
  assert.deepEqual(parseRoute("#play"), { page: "playtest" });
  const hero = { kind: "match", match: { fighterId: "a", opponentId: "b", label: "Quick Duel", moves: 0, fighterName: "A", opponentName: "B" }, faceOff: { fighterId: "a", opponentId: "b" } };
  assert.equal(serializeRoute(homeLead(hero, { active: null, floors: 10 }).route), "#play/resume", "Home's Resume the match");
  assert.match(source("app/shell/companion-app.tsx"), /Pick up where you left off".*route: \{ page: "playtest", resume: true \}/, "the Desk's Pick up where you left off");
  assert.match(source("app/learn/reference-links.tsx"), /navigate\(RESUME_MATCH_ROUTE\)/, "Return to match after a lookup from the mat");
  for (const path of ["app/shell/saved-activity-links.tsx", "app/learn/learn-page.tsx", "app/learn/reference-pages.tsx", "app/mat/live-bout-dock.tsx", "app/today/event-handoff.ts", "app/ladder/ladder-launch.ts", "app/story/story-launch.ts"])
    assert.match(source(path), /page: "playtest", resume: true|RESUME_MATCH_ROUTE/, `${path}: its resume control carries #play/resume`);
  assert.doesNotMatch(source("app/home/mobile-dojo-home.tsx"), /lead\.route\.page !== "playtest" && <a/, "the phone's Quick Duel link stays while a match waits");
});
