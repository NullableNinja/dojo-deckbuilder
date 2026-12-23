// The shared screenshot harness (scripts/probes/shots.mjs, shots-compare.mjs): the definition of done's six sizes, and how it reads its
// options and names its files. The browser part is run by hand (npm run shots); these pin what lanes rely on.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { SIZES, WHATS_NEW_READ, parseArgs, routeOf } from "../../scripts/probes/shots.mjs";
import { newestKey } from "../../app/platform/whats-new-key.ts";
import { unseenSince } from "../../app/platform/whats-new-seen.ts";

test("the harness shoots the definition of done's six sizes", () => {
  assert.deepEqual(SIZES.map(({ width, height }) => `${width}x${height}`), ["360x800", "390x844", "412x915", "844x390", "820x1180", "1440x900"]);
  assert.ok(SIZES.find((size) => size.name === "phone-landscape").width > SIZES.find((size) => size.name === "phone-landscape").height, "the landscape phone is wider than tall");
});

test("two more sideways phones can be named, and stay out of the default six", () => {
  const opts = parseArgs(["--routes", "home", "--sizes", "phone-landscape-wide,phone-landscape-short"]);
  assert.deepEqual(opts.sizes.map(({ width, height, phone }) => `${width}x${height}${phone ? " phone" : ""}`), ["915x412 phone", "667x375 phone"]);
  assert.equal(parseArgs(["--routes", "home"]).sizes.length, 6);
});

test("by default every size, both themes, a veteran save, at scale 2", () => {
  const opts = parseArgs(["--routes", "home,#cards"]);
  assert.deepEqual(opts.routes, ["home", "#cards"]);
  assert.equal(opts.sizes.length, 6);
  assert.deepEqual(opts.themes, ["light", "dark"]);
  assert.deepEqual(opts.saves, ["veteran"]);
  assert.equal(opts.scale, 2);
});

test("sizes, themes and saves narrow or widen by name", () => {
  const opts = parseArgs(["--routes", "play", "--sizes", "phone-390,desktop", "--themes", "dark", "--save", "both", "--scale", "1"]);
  assert.deepEqual(opts.sizes.map((size) => size.name), ["phone-390", "desktop"]);
  assert.deepEqual(opts.themes, ["dark"]);
  assert.deepEqual(opts.saves, ["veteran", "new"]);
  assert.equal(opts.scale, 1);
});

test("a missing route list, an unknown size, theme, save or option is refused", () => {
  assert.throws(() => parseArgs([]), /at least one route/);
  assert.throws(() => parseArgs(["--routes", "home", "--sizes", "phone-375"]), /Unknown size: phone-375/);
  assert.throws(() => parseArgs(["--routes", "home", "--themes", "sepia"]), /Unknown theme: sepia/);
  assert.throws(() => parseArgs(["--routes", "home", "--save", "legacy"]), /Unknown save: legacy/);
  assert.throws(() => parseArgs(["--routes", "home", "--colour"]), /Unknown option --colour/);
  assert.throws(() => parseArgs(["--routes"]), /--routes needs a value/);
});

test("a route given as a key or a hash becomes the same hash and a file-safe name", () => {
  assert.deepEqual(routeOf("cards"), { hash: "#cards", name: "cards" });
  assert.deepEqual(routeOf("#cards"), { hash: "#cards", name: "cards" });
  assert.deepEqual(routeOf("#today/daily"), { hash: "#today/daily", name: "today-daily" });
});

test("the harness files the reprint note as read under the app's own record", async () => {
  const { REPRINT_NOTE_READ } = await import("../../scripts/probes/shots.mjs");
  const { reprintsSeenRecord } = await import("../../app/cards/reprinted-cards-gate.ts");
  assert.equal(REPRINT_NOTE_READ.key, reprintsSeenRecord.key);
  assert.deepEqual(reprintsSeenRecord.fromText(REPRINT_NOTE_READ.value), { seen: true });
});

test("by default the harness is steady: seeded, frozen clock, reduced motion", () => {
  const opts = parseArgs(["--routes", "home"]);
  assert.equal(opts.seed, 20261218);
  assert.equal(opts.date, "2026-12-14T15:00:00Z");
  assert.equal(new Date(opts.date).getUTCDay(), 1, "the frozen day is a Monday, when the Bulletin's week starts");
  assert.equal(opts.motion, false);
  assert.equal(opts.live, false);
});

test("seed, clock and motion can be changed or switched off", () => {
  const opts = parseArgs(["--routes", "home", "--seed", "7", "--date", "2027-01-04T09:00:00Z", "--motion"]);
  assert.deepEqual([opts.seed, opts.date, opts.motion], [7, "2027-01-04T09:00:00Z", true]);
  assert.equal(parseArgs(["--routes", "home", "--live"]).live, true);
  assert.throws(() => parseArgs(["--routes", "home", "--seed", "-1"]), /--seed must be a whole number/);
  assert.throws(() => parseArgs(["--routes", "home", "--date", "tuesday"]), /--date is not a date: tuesday/);
});

test("the comparer takes two folders and a tolerance from 0 to 255", async () => {
  const { parseArgs: compareArgs } = await import("../../scripts/probes/shots-compare.mjs");
  assert.deepEqual(compareArgs(["before", "after"]), { folders: ["before", "after"], diff: null, tolerance: 0 });
  assert.deepEqual(compareArgs(["a", "b", "--diff", "d", "--tolerance", "16"]), { folders: ["a", "b"], diff: "d", tolerance: 16 });
  assert.throws(() => compareArgs(["only-one"]), /Name two folders/);
  assert.throws(() => compareArgs(["a", "b", "--tolerance", "300"]), /0 to 255/);
  assert.throws(() => compareArgs(["a", "b", "--fuzzy"]), /Unknown option --fuzzy/);
});

test("a step that never finishes is cut off with what it was doing, instead of hanging the run", async () => {
  const { withLimit } = await import("../../scripts/probes/shots.mjs");
  const step = { name: "waiting for the layout to stop moving" };
  await assert.rejects(withLimit(new Promise(() => {}), 20, () => `stuck ${step.name} after 0.02 s`), /stuck waiting for the layout to stop moving/);
  assert.equal(await withLimit(Promise.resolve("done"), 20, () => "never"), "done");
});

test("a shot taken in any window but the size's own, or a landscape phone the app does not read as one, is a problem", async () => {
  const { LANDSCAPE_PHONE_QUERY, windowProblems } = await import("../../scripts/probes/shots.mjs");
  const landscape = SIZES.find((size) => size.name === "phone-landscape");
  const portrait = SIZES.find((size) => size.name === "phone-390");
  assert.deepEqual(windowProblems(landscape, { width: 844, height: 390, landscapePhone: true }), []);
  assert.deepEqual(windowProblems(portrait, { width: 390, height: 844, landscapePhone: false }), []);
  // What --full-page did before: the window grew to the page's height, so the landscape layout stopped applying.
  const grown = windowProblems(landscape, { width: 844, height: 1249, landscapePhone: false });
  assert.equal(grown.length, 2);
  assert.match(grown[0], /844x1249, not 844x390/);
  assert.match(grown[1], /landscape phone layout did not apply/);
  assert.match(windowProblems(portrait, { width: 390, height: 1134, landscapePhone: false })[0], /not 390x844/, "a portrait phone grown to the page renders a different layout too");
  assert.equal(LANDSCAPE_PHONE_QUERY, "(orientation: landscape) and (max-height: 500px)", "the app's landscape-phone CSS asks for this");
});

test("--full-page and --mark-landscape are read", () => {
  const opts = parseArgs(["--routes", "home", "--full-page", "--mark-landscape"]);
  assert.equal(opts.fullPage, true);
  assert.equal(opts.markLandscape, true);
  assert.equal(parseArgs(["--routes", "home"]).markLandscape, false);
});

test("a phone shot drawn without the touch pointer, a mouse screen drawn with it, or media that changed during the capture is a problem", async () => {
  const { windowProblems } = await import("../../scripts/probes/shots-capture.mjs");
  const landscape = SIZES.find((size) => size.name === "phone-landscape");
  const desktop = SIZES.find((size) => size.name === "desktop");
  const phoneAsSeen = { width: 844, height: 390, landscapePhone: true, coarsePointer: true, noHover: true, flips: [] };
  assert.deepEqual(windowProblems(landscape, phoneAsSeen), []);
  assert.deepEqual(windowProblems(desktop, { width: 1440, height: 900, landscapePhone: false, coarsePointer: false, noHover: false, flips: [] }), []);
  // What Playwright's fullPage capture did on a phone: the touch pointer gone while it drew.
  const fullPage = windowProblems(landscape, { ...phoneAsSeen, coarsePointer: false, noHover: false, flips: ["coarsePointer became false", "noHover became false"] });
  assert.equal(fullPage.length, 3);
  assert.match(fullPage[0], /\(pointer: coarse\) was false on a touch phone/);
  assert.match(fullPage[2], /media changed while the shot was taken: coarsePointer became false/);
  assert.match(windowProblems(desktop, { width: 1440, height: 900, landscapePhone: false, coarsePointer: true, noHover: false, flips: [] })[0], /\(pointer: coarse\) was true on a mouse screen/);
});

test("glyphs sit on whole pixels, so a baseline near a pixel edge is drawn the same way every run", () => {
  const source = readFileSync(new URL("../../scripts/probes/shots.mjs", import.meta.url), "utf8");
  assert.match(source, /const STEADY_RENDERING = \[[^\]]*"--disable-font-subpixel-positioning"/);
});

test("the capture waits for fonts, is time-limited, and the layout check counts fonts still loading", () => {
  const source = readFileSync(new URL("../../scripts/probes/shots.mjs", import.meta.url), "utf8");
  assert.match(source, /if \(!\(await withLimit\(fontsSettled\(page\), CAPTURE_LIMIT_MS,/, "the font wait is time-limited too: a stalled font fails its shot instead of hanging the run");
  assert.match(source, /await withLimit\(captureWholePage\(page, \{ animations \}\), CAPTURE_LIMIT_MS,/);
  assert.match(source, /let hash = document\.fonts\.status === "loaded" \? 1 : 0;/);
});

test("a live mat's intro is played through before the shot, unless --keep-intro", () => {
  assert.equal(parseArgs(["--routes", "play"]).keepIntro, false);
  assert.equal(parseArgs(["--routes", "play", "--keep-intro"]).keepIntro, true);
  const source = readFileSync(new URL("../../scripts/probes/shots.mjs", import.meta.url), "utf8");
  assert.match(source, /if \(!opts\.keepIntro && await passMatchIntro\(page\)\) shot\.passedIntro = true;\n  shot\.step = "closing passing notes";/, "the intro is passed before the notes close and the page is scrolled in");
  assert.match(source, /tapThrough\(page, "\.face-off \.face-off-go", "\.face-off"\)[\s\S]*tapThrough\(page, "\.scene-reveal-dismiss", "\.scene-reveal-dismiss"\)/, "Fight!, then the opening scene's Got it");
});

test("shots file What's new as opened, so the badge dot never moves a route's pixels; --whats-new-unseen keeps it", () => {
  const entries = JSON.parse(readFileSync(new URL("../../content/whats-new.json", import.meta.url), "utf8")).entries;
  const store = new Map([[WHATS_NEW_READ.key, WHATS_NEW_READ.value]]);
  assert.equal(unseenSince(newestKey(entries), { getItem: (key) => store.get(key) ?? null, setItem() {}, removeItem() {} }), false);
  assert.equal(parseArgs(["--routes", "home"]).whatsNewUnseen, false);
  assert.equal(parseArgs(["--routes", "home", "--whats-new-unseen"]).whatsNewUnseen, true);
});

test("only the shots harness names the one-time notes' records; every other probe files them through notesFiledAsRead", () => {
  const root = new URL("../../scripts/", import.meta.url);
  const naming = readdirSync(root, { recursive: true }).filter((path) => String(path).endsWith(".mjs"))
    .filter((path) => /reprints-seen-v1|whats-new-seen-v1/.test(readFileSync(new URL(String(path), root), "utf8")));
  assert.deepEqual(naming.map((path) => String(path).replaceAll("\\", "/")), ["probes/shots.mjs"]);
});

test("each shot records the duel it shows, and a compare says when a shot differs because the deal did", async () => {
  const { duelLine } = await import("../../scripts/probes/shots-capture.mjs");
  const { dealNote } = await import("../../scripts/probes/shots-compare.mjs");
  const dealt = { seed: 2092527749, hand: ["Basic Jab", "Cover Up", "Wild Swing"] };
  assert.equal(duelLine(dealt), "duel seed 2092527749, hand Basic Jab / Cover Up / Wild Swing");
  assert.equal(duelLine(null), "", "a page with no duel records nothing");
  assert.equal(dealNote(dealt, { ...dealt, hand: [...dealt.hand] }), "", "the same deal is not the reason");
  assert.match(dealNote(dealt, { ...dealt, hand: ["Cover Up", "Basic Jab", "Wild Swing"] }), /the duel dealt differently: seed 2092527749, hand Basic Jab \/ Cover Up \/ Wild Swing vs seed 2092527749, hand Cover Up \/ Basic Jab/);
  assert.match(dealNote(dealt, { seed: 7, hand: dealt.hand }), /seed 2092527749.* vs seed 7/);
  assert.equal(dealNote(undefined, dealt), "", "a run without shots.json says nothing");
});
