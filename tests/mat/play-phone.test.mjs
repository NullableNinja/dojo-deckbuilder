// #play on a phone (the owner, Dec 12: "I think the play screen needs a do-over for mobile"): one screen, a ticket and
// one Fight, each choice a sheet away. Presentation only; the browser walk is scripts/probes/play-phone-check.mjs.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const phone = read("app/play/play-phone.tsx");
const css = read("app/play/play-phone.css");
const setup = read("app/play/play-setup.tsx");

test("phones get the one-screen ticket; short touch landscape gets the same ticket and wide desktops keep the desk", () => {
  assert.match(setup, /useMediaQuery\("\(max-width: 760px\), \(max-height: 520px\) and \(pointer: coarse\), \(max-width: 1100px\) and \(orientation: portrait\) and \(pointer: coarse\)"\)/, "portrait touch tablets get the ticket too (W2-11)");
  assert.match(setup, /if \(phone\) \{\n    const ticket = <PlayPhone /);
  assert.match(setup, /return <><FirstMatchOffer \/><SavedMatchRow \/>\{bossMode \? <BossSeriesTabs tab=\{bossTab\} onTab=\{setBossTab\} phone>\{ticket\}<\/BossSeriesTabs> : ticket\}<\/>;/, "Boss Blitz's tabs head the phone ticket");
  assert.match(setup, /<SetupStep id="play-step-mode"/, "the desk is still there for tablets and desktops");
});

test("Play is the setup and the routing to the shared-engine mats: the classic mat is gone (cut-over M12)", () => {
  for (const spec of ["../mat/match-table.tsx","./friend-table.tsx","../learn/kata-mat.tsx"]) assert.ok(setup.includes(`import("${spec}")`), spec);
  assert.match(setup, /return <SetupView /, "no match open: the setup");
  assert.doesNotMatch(setup, /rulesEngine|classicTable|clash-table|ClashTable|playtest-shell--live/);
  assert.equal(existsSync(new URL("../../app/clash-table.tsx", import.meta.url)), false);
});

test("a new player is asked \"First match?\" on the phone ticket as on the desk (the one-screen Play had dropped it)", () => {
  const phoneBranch = setup.slice(setup.indexOf("if (phone) {"), setup.indexOf("return <main className=\"playtest-shell playtest-shell--setup"));
  const deskBranch = setup.slice(setup.indexOf("return <main className=\"playtest-shell playtest-shell--setup"));
  assert.match(phoneBranch, /<FirstMatchOffer \/>/, "the phone branch mounts the offer");
  assert.match(deskBranch.slice(0, 200), /<FirstMatchOffer \/>/, "the desk branch still mounts it");
});

test("closed modes are never drawn on the phone (decision 287): one open game is a plain row", () => {
  assert.match(phone, /access\.forPlayCard\(id\)\?\.open === false/);
  assert.match(phone, /modes\.length > 1/);
  assert.match(phone, /play-phone-row is-static/);
});

test("the fighter is the Character card (decision 283), and no printing is chosen or named", () => {
  assert.match(phone, /<CharacterCard /);
  assert.doesNotMatch(phone, /PrintingField|Printing/);
  assert.match(setup, /settingsPanel=\{settingsPanel\}/, "the rules sheet gets the tabs without the printing picker");
  assert.match(setup, /const readySummary = `\$\{modeName\} · \$\{fighterSummary\}`;/, "the desk's ready bar no longer names the printing");
});

test("the ticket has a format-specific match action and opens the picker for an incomplete team", () => {
  assert.match(phone, /onClick=\{onLaunch\}>\{startLabel\} <span aria-hidden="true">/);
  assert.match(phone, /is-waiting" aria-haspopup="dialog" onClick=\{\(\) => setSheet\("fighter"\)\}/);
  assert.match(phone, /Pick \$\{missing\} more fighter/);
});

test("switching to a team format carries the current fighter into the team", () => {
  assert.match(setup, /setTeam\(\(current\) => current\.length \? current : \[selectedId\]\)/);
});

test("the phone stylesheet uses tokens, no green, no clip-path, and 44px targets", () => {
  assert.doesNotMatch(css, /--pf-guard|--pf-health-high|#[0-9a-f]{6}\b/i, "no green and no raw colours");
  assert.doesNotMatch(css, /clip-path/, "the ticket's tape and shadow are never clipped");
  for (const rule of [".play-phone-chip", ".play-sheet__done", ".play-recent", ".play-phone-row"]) {
    const block = css.slice(css.indexOf(`${rule} {`)).split("}")[0];
    assert.match(block, /(min-height|height): (4[4-9]|5\d|6\d)px/, `${rule} is at least 44px tall`);
  }
});
