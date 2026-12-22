// The Home items owed from the app-feel review (lead, Dec 22): Story's medallion says a word or two, not a clipped
// title; a face shows once on Home; and on an upright phone Home is one screen whose standing stays put.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { demoEnv } from "../helpers/story-fixtures.mjs";
import { emptySaga } from "../../engine/story/saga.mjs";
import { docketFor } from "../../app/story/story-docket-words.ts";
import { distinctFaces } from "../../app/home/home-faces.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const PKG = demoEnv().pkg;

test("Story's medallion shows the docket's short state; the whole line is still read out", () => {
  const fresh = docketFor(PKG, null);
  assert.equal(fresh.state, "Next case");
  assert.match(fresh.line, /^Next on the docket: /, "the line itself is unchanged");
  const running = docketFor(PKG, JSON.stringify({ ...emptySaga(PKG), run: { arcId: "arc-006", chapterId: "ch-006-1", seed: 3, actions: [], carry: {}, snapshot: { lap: 2, hp: 18, maxHp: 25, level: 3, peg: "t04" }, bout: null } }));
  assert.equal(running.state, "In progress");
  for (const docket of [fresh, running]) assert.ok(docket.state.length <= 14, `"${docket.state}" fits two caption lines`);
  const work = read("app/home/home-work.tsx");
  assert.match(work, /state=\{docket\?\.state \?\? storyCaption\(\)\} said=\{docket\?\.line\}/);
  assert.match(work, /<small aria-hidden="true">\{state\}<\/small><span className="sr-only">\{said\}<\/span>/);
});

test("a face shows once: a slot takes its first face not yet up, and repeats only when it has nothing else", () => {
  assert.deepEqual(distinctFaces([["gramma", "dino"], ["gramma", "crane"], ["gramma"]], ["parry"]), ["gramma", "crane", "gramma"]);
  assert.deepEqual(distinctFaces([["parry", "dino"]], ["parry"]), ["dino"], "the lead's face is already up");
  assert.deepEqual(distinctFaces([[], [undefined, "dino"]]), [undefined, "dino"], "a slot with no art stays empty; a missing face is skipped");
});

test("Home picks every face in one pass, in screen order: the lead card, then Today's work, then the tiles", () => {
  const home = read("app/home/mobile-dojo-home.tsx");
  assert.match(home, /const faces = distinctFaces\(\[\.\.\.workWishes, \.\.\.tileFaceWishes\(tiles\)\], leadFaces\);/, "one pass: no frame where a face shows twice");
  assert.match(home, /<TodaysWork storyUrl=\{storyUrl\} stops=\{stops\} faces=\{faces\.slice\(0, workWishes\.length\)\} \/>/);
  assert.match(home, /<MoreWaysToPlay tiles=\{tiles\} faces=\{faces\.slice\(workWishes\.length\)\} \/>/);
  assert.doesNotMatch(read("app/home/home-work.tsx"), /onFaces|useEffect\(\(\) => \{ onFaces/);
  // Every medallion falls back to its place's Desk portrait and then any other, the Job Board and the Review included.
  assert.match(read("app/home/home-work.tsx"), /const wish = \(own: string \| null \| undefined, placeId: string\) => \[fighterArtUrl\(own\), deskFace\(placeId\), \.\.\.DESK_FACES\];/);
  for (const place of ["today", "jobs", "review", "campaigns"]) assert.ok(read("app/home/home-work.tsx").includes(`, "${place}")`), `${place} has a Desk fallback`);
});

test("on an upright phone Home is one screen: the standing is its head, the lobby and folder scroll in its body", () => {
  const home = read("app/home/mobile-dojo-home.tsx");
  assert.match(home, /<PfScreen head=\{<><HomeStrip \/><NextGoal \/><\/>\}>/);
  assert.match(home, /\{children\}\n  <\/PfScreen><\/section>;/, "the lower folder and the coffee slip end the body");
  assert.match(read("app/home/mobile-dojo-home.css"), /\.mobile-dojo-home \.pf-screen \{ --pf-screen-gap: var\(--home-lobby-gap\); \}/, "the lobby's own spacing");
});

test("content that loads near view watches the box that scrolls it, and the box it is after a turn", () => {
  const near = read("app/ui/use-near-viewport.ts");
  assert.match(near, /let root = scrollRoot\(target\);/, "the margin reaches past the box that clips it");
  assert.match(near, /\}, \{ root, rootMargin: margin \}\);/);
  assert.match(near, /window\.addEventListener\("resize", onResize\);/, "a turn that changes the box rebuilds the watch (scripts/check/phone-screens.mjs checks it in a browser)");
  assert.match(near, /for \(let box = element\.parentElement; box && box !== document\.body; box = box\.parentElement\) \{\n\s*if \(\/\(auto\|scroll\)\/\.test\(getComputedStyle\(box\)\.overflowY\)\) return box;/);
  assert.match(near, /return null;/, "a page with no scrolling box keeps the viewport");
});
