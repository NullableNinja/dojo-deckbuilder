// The Field Manual (docs/design/pages/pages-plan.md M4-M6; app/learn/field-manual.ts, content/field-manual.json). One
// reference for every word: the glossary, house rules and rulings from app/data/rules.json, the Auto styles and modes
// from their own content, and the new entries as drafts whose numbers are read from content/packs.json. Old Glossary,
// Rulings and House Rules addresses land on the right entry.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { draftEntries, FACTS, fillFacts, manualEntry, MANUAL_ENTRIES, MANUAL_TABS, MODE_JOBS, matchPayRows, searchManual, tabEntries, tabTopics } from "../../app/learn/field-manual.ts";
import { parseRoute, serializeRoute } from "../../app/shell/routing.ts";
import { PLACES } from "../../app/shell/site-navigation.ts";
import { phoneMatFiles, tableMatFiles } from "../helpers/mat-source.mjs";

const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const manual = readJson("../../content/field-manual.json");
const rules = readJson("../../app/data/rules.json");
const packs = readJson("../../content/packs.json");
const styles = readJson("../../content/auto-styles.json");
const modes = readJson("../../content/modes.json");

test("six tabs, every entry filed in one of them under a unique, address-safe id", () => {
  assert.deepEqual(MANUAL_TABS.map((tab) => tab.id), ["terms", "house", "rulings", "rewards", "mat", "modes"]);
  const ids = MANUAL_ENTRIES.map((entry) => entry.id);
  assert.equal(new Set(ids).size, ids.length, "ids are unique");
  for (const entry of MANUAL_ENTRIES) {
    assert.match(entry.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, entry.id);
    assert.ok(MANUAL_TABS.some((tab) => tab.id === entry.tab), `${entry.id} is in a tab`);
    assert.ok(entry.gist && entry.meaning, `${entry.id} has a gist and a meaning`);
    assert.ok(entry.gist.length <= 160, `${entry.id}: a slip's gist is one line (${entry.gist.length})`);
  }
});

test("nothing is typed twice: every glossary term, house rule, ruling, Auto style and listed mode has its entry", () => {
  for (const term of rules.glossary) assert.equal(manualEntry(term.term)?.meaning, term.meaning, term.term);
  for (const rule of rules.houseRules) assert.equal(manualEntry(rule.id ?? rule.name)?.meaning, rule.rule, rule.name);
  for (const ruling of rules.officialRulings) assert.equal(manualEntry(ruling.id)?.meaning, ruling.ruling, ruling.id);
  for (const style of styles.styles) assert.equal(manualEntry(`auto-style-${style.id}`)?.gist, style.line, style.id);
  for (const id of manual.modes.groups.flatMap((group) => group.modes)) {
    const mode = modes.modes.find((entry) => entry.id === id);
    assert.ok(mode, `${id} is a mode in content/modes.json`);
    assert.equal(manualEntry(`mode-${id}`)?.meaning, mode.pitch);
    assert.ok(manual.modes.pay[id], `${id} has a pay line`);
    assert.ok(PLACES.some((place) => place.mode === id), `${id} has a place to go to`);
  }
  assert.equal(tabEntries("terms", { drafts: true }).length, rules.glossary.length + manual.entries.filter((entry) => entry.tab === "terms").length);
  assert.equal(tabEntries("terms").length, rules.glossary.length, "players see the approved glossary; drafts wait (W1-25)");
});

test("every glossary term is filed under one of the Terms tab's five topics", () => {
  const topics = manual.topics.terms;
  assert.equal(topics.length, 5);
  for (const term of rules.glossary) assert.ok(topics.includes(manualEntry(term.term).topic), `${term.term} is filed (${manualEntry(term.term).topic})`);
  assert.deepEqual(tabTopics("terms").map((group) => group.topic), topics);
});

test("the 27 new entries are one list of drafts, each stamped until the owner approves it", () => {
  assert.equal(manual.entries.length, 27);
  assert.equal(draftEntries().length, 27);
  for (const entry of manual.entries) {
    assert.notEqual(entry.draft, false, `${entry.id} waits for approval`);
    for (const id of entry.related ?? []) assert.ok(manualEntry(id), `${entry.id} relates to ${id}, an entry`);
    for (const id of entry.seen ?? []) assert.ok(PLACES.some((place) => place.id === id), `${entry.id} is seen on ${id}, a place`);
  }
});

test("no number is typed into the Manual: every one is a {{fact}} read from content/packs.json", () => {
  const texts = [...manual.entries.flatMap((entry) => [entry.gist, entry.meaning]), ...Object.values(manual.modes.pay)];
  for (const text of texts) {
    assert.doesNotMatch(text.replace(/\{\{\w+\}\}/g, ""), /\d/, `typed number in: ${text}`);
    for (const [, name] of text.matchAll(/\{\{(\w+)\}\}/g)) assert.ok(name in FACTS, `{{${name}}} is a known fact`);
  }
  for (const entry of MANUAL_ENTRIES) assert.doesNotMatch(`${entry.gist} ${entry.meaning} ${entry.note ?? ""}`, /\{\{/, `${entry.id} has every fact filled`);
  const earn = packs.earnRules;
  assert.equal(FACTS.winMerit, String(earn.matchResults.win.merit));
  assert.equal(FACTS.lossMerit, String(earn.matchResults.loss.merit));
  assert.equal(FACTS.stubsPerTicket, String(earn.currencies.find((currency) => currency.id === "ticket-stub").exchangeRate));
  assert.equal(FACTS.timesheetLadder, earn.timesheet.sources["ladder-auto"].dayMerit.toLocaleString("en-US"));
  assert.equal(FACTS.timesheetSkipped, earn.timesheet.sources.unwatched.dayMerit.toLocaleString("en-US"));
  assert.equal(FACTS.timesheetOffline, earn.timesheet.sources.offline.dayMerit.toLocaleString("en-US"));
  assert.equal(FACTS.withoutYouShare, "35%", "a watched Ladder reel (a free source) is not play without you");
  assert.equal(FACTS.watchedShare, `${Math.round(earn.clearance.weights.watched * 100)}%`);
  assert.equal(FACTS.levelCount, String(packs.levelTrack.levels.at(-1).level));
  assert.match(manualEntry("merit").meaning, new RegExp(`a win ${earn.matchResults.win.merit}, a loss ${earn.matchResults.loss.merit}`));
  assert.equal(fillFacts("{{nope}}"), "{{nope}}", "an unknown fact stays visible");
  assert.match(matchPayRows()[0].pays, new RegExp(`^${earn.matchResults.win.merit} Merit`));
});

// The ranking tests read the development listing: the entries they rank are drafts, held back from players (W1-25).
const devSearch = (query) => searchManual(query, { drafts: true });

test("search: Merit, tickets, XP and Tempo find the right entries", () => {
  assert.equal(devSearch("Merit")[0].id, "merit");
  assert.equal(devSearch("tickets")[0].id, "booster-ticket");
  assert.equal(devSearch("stubs")[0].id, "ticket-stub");
  const xp = devSearch("XP").map((entry) => entry.id);
  assert.ok(xp.includes("merit") && xp.includes("xp"), "XP finds the rules word and Merit (never in-match XP)");
  assert.deepEqual(devSearch("").length, 0);
  assert.ok(searchManual("XP").some((entry) => entry.id === "xp"), "players still find the approved rules word");
});

test("one word, one meaning: Tempo is the go-first bonus (and its Field setting); the Auto style is Initiative", () => {
  const tempo = devSearch("Tempo").map((entry) => entry.id);
  for (const id of ["tempo", "tempo-advantage"]) assert.ok(tempo.includes(id), id);
  assert.equal(manualEntry("tempo-advantage").tab, "terms");
  assert.equal(manualEntry("auto-style-tempo").tab, "mat", "the renamed style keeps its id, so saves and links keep working");
  assert.equal(manualEntry("auto-style-tempo").topic, "Auto styles");
  assert.equal(manualEntry("auto-style-tempo").term, "Initiative");
  assert.equal(manualEntry("auto-style-tempo").term, styles.styles.find((style) => style.id === "tempo").name);
  assert.ok(devSearch("Initiative").some((entry) => entry.id === "auto-style-tempo"), "the style is found by its name");
  assert.match(manualEntry("tempo").meaning, /Field setting/);
  assert.match(manualEntry("tempo").meaning, /goes first/);
  assert.doesNotMatch(manualEntry("tempo").meaning + manualEntry("tempo-advantage").meaning, /\binitiative\b/i, "the go-first rule never borrows the Auto style's name");
  const authored = manual.entries.find((entry) => entry.id === "tempo");
  assert.doesNotMatch(authored.meaning + authored.gist, /\d/, "Tempo's numbers are facts from the rules data, never typed");
  assert.ok(manualEntry("tempo").meaning.includes(`${FACTS.tempoMax} when ${FACTS.tempoMaxLead} or more Speed ahead`));
  assert.deepEqual(manualEntry("tempo").related.sort(), ["current-speed", "tempo-advantage"]);
});

test("the Manual has an address per tab and entry", () => {
  assert.deepEqual(parseRoute("#manual"), { page: "manual" });
  assert.deepEqual(parseRoute("#manual/rewards"), { page: "manual", tab: "rewards" });
  assert.deepEqual(parseRoute("#manual/rewards/merit"), { page: "manual", tab: "rewards", entry: "merit" });
  assert.deepEqual(parseRoute("#manual/nowhere/merit"), { page: "manual" });
  assert.equal(serializeRoute({ page: "manual", tab: "mat", entry: "momentum" }), "#manual/mat/momentum");
});

test("every old Glossary, Rulings and House Rules link lands on its Manual tab and entry", () => {
  const lands = (hash, tab, entry) => {
    const route = parseRoute(hash);
    assert.deepEqual(route, entry ? { page: "manual", tab, entry } : { page: "manual", tab }, hash);
    if (entry) assert.equal(manualEntry(route.entry)?.tab, tab, `${hash} names a real ${tab} entry`);
  };
  lands("#glossary", "terms");
  lands("#glossary/Guard", "terms", "guard");
  lands("#glossary/Focus%20Cost", "terms", "focus-cost");
  lands("#glossary/Tempo Advantage", "terms", "tempo-advantage");
  lands("#rulings", "rulings");
  lands("#rulings/official", "rulings");
  lands("#rulings/official/DDB-RUL-006", "rulings", "ddb-rul-006");
  lands("#rulings/DDB-RUL-001", "rulings", "ddb-rul-001");
  lands("#rulings/house", "house");
  lands("#house-rules", "house");
  for (const rule of rules.houseRules) {
    lands(`#rulings/house/${encodeURIComponent(rule.name)}`, "house", rule.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""));
    lands(`#house-rules/${encodeURIComponent(rule.name)}`, "house", rule.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""));
  }
  for (const term of rules.glossary) assert.equal(manualEntry(parseRoute(`#glossary/${encodeURIComponent(term.term)}`).entry)?.term, term.term, term.term);
});

test("the Field Manual is one place in the Desk's Learn drawer, and a reference page that never locks", () => {
  const manualPlace = PLACES.filter((place) => place.page === "manual");
  assert.equal(manualPlace.length, 1);
  assert.equal(manualPlace[0].label, "Field Manual");
  assert.equal(manualPlace[0].reference, true);
  assert.ok(!PLACES.some((place) => ["glossary", "rulings"].includes(place.page)), "the Glossary and Rulings pages are retired");
  for (const alias of ["glossary", "rulings", "house rules"]) assert.ok(manualPlace[0].aliases.includes(alias), alias);
});

test("a term slip sits below its word, or above it near the bottom, never under the bars or off the screen's sides", async () => {
  const { placeSlip } = await import("../../app/ui/term-place.ts");
  const view = { width: 360, height: 780, top: 56, bottom: 64 };
  const below = placeSlip({ left: 40, top: 200, bottom: 220 }, { width: 320, height: 140 }, view);
  assert.equal(below.above, false);
  assert.equal(below.top, 228);
  assert.ok(below.left + below.width <= 360 - 12, "inside the right edge");
  const above = placeSlip({ left: 300, top: 640, bottom: 660 }, { width: 320, height: 140 }, view);
  assert.equal(above.above, true, "near the bottom bar it opens upward");
  assert.ok(above.top >= view.top);
  assert.ok(above.left >= 12 && above.left + above.width <= 348);
  const cramped = placeSlip({ left: 10, top: 60, bottom: 700 }, { width: 320, height: 200 }, view);
  assert.ok(cramped.top >= view.top && cramped.top + 200 <= 780 - 64, "with no room either side it stays between the bars");
});

test("term slips sit where the plan puts them, never on the mat", () => {
  const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
  const uses = {
    "app/cards/printing-page.tsx": "durability", // the Card Library's Wear price
    "app/collection/collection-page.tsx": "clearance-level",
    "app/career/level-meter.tsx": "merit", // Collection, the ID card and the Desk
    "app/play/play-setup-rules-step.tsx": "care-package", // Play, step 3 (house rules)
  };
  for (const [file, id] of Object.entries(uses)) {
    assert.match(read(file), new RegExp(`<Term id="${id}">`), `${file} carries the ${id} slip`);
    assert.ok(manualEntry(id), `${id} is an entry`);
  }
  for (const file of [...phoneMatFiles(), ...tableMatFiles()].map((name) => `app/mat/${name}`)) assert.doesNotMatch(read(file), /<Term /, `${file}: no slips on the mat`);
  const incident = read("app/home/weekly-incident.tsx");
  assert.ok(manualEntry("tempo-advantage"));
  assert.match(incident, /id: "tempo-advantage", label: "Tempo", summary: "No Tempo bonus\. Speed still decides who goes first\."/);
  assert.match(incident, /<summary>Field rules<\/summary>[\s\S]*<Term id=\{id\}>/);
});

test("the Modes tab opens on the four jobs, in the owner's words, each naming modes the tab lists", () => {
  assert.deepEqual(MODE_JOBS.map((job) => job.label), ["Live their story", "Climb with your own fighter", "Today", "Learn"]);
  for (const job of MODE_JOBS) {
    assert.ok(job.line && job.entries.length, `${job.id} has a line and modes`);
    for (const entry of job.entries) assert.equal(entry.tab, "modes", `${job.id}: ${entry.id} is on the Modes tab`);
  }
  assert.deepEqual(MODE_JOBS.find((job) => job.id === "story").entries.map((entry) => entry.mode), ["story-mode"]);
  assert.deepEqual(MODE_JOBS.find((job) => job.id === "ladder").entries.map((entry) => entry.mode), ["corporate-ladder"]);
});

test("each job's modes pitch themselves in one sentence that leads with the job", () => {
  const pitch = (id) => modes.modes.find((mode) => mode.id === id).pitch;
  assert.match(pitch("story-mode"), /^Live their story: /);
  assert.match(pitch("corporate-ladder"), /^Climb with your own fighter: /);
  for (const id of ["today", "fundamentals", "kata"]) assert.ok(pitch(id), id);
  for (const mode of modes.modes) assert.ok(!/[.!?]\s/.test(mode.pitch.slice(0, -1)) && /\.$/.test(mode.pitch), `${mode.id}: one sentence`);
});

// Design study W1-25 (lead default: hide drafts until the owner approves them). Production builds hold draft entries
// back from the index, both searches and "See also", and never show the approval workflow; development builds keep it.
test("drafts wait off the players' Manual: no index chip, no search hit, no stamp, no approval legend", async () => {
  const { SHOW_DRAFTS, isListed, isStamped } = await import("../../app/learn/field-manual.ts");
  assert.equal(SHOW_DRAFTS, false, "outside a development build drafts are held back");
  for (const tab of MANUAL_TABS.map((entry) => entry.id)) {
    for (const group of tabTopics(tab)) assert.ok(group.entries.every((entry) => !entry.draft), `${tab} · ${group.topic} lists no draft`);
  }
  assert.ok(searchManual("Merit").every((entry) => !entry.draft), "the Manual's search finds no draft");
  assert.ok(draftEntries().every((entry) => !isListed(entry) && !isStamped(entry)));
  assert.ok(draftEntries().every((entry) => isListed(entry, { drafts: true }) && isStamped(entry, { drafts: true })), "a development build lists and stamps them");
  assert.equal(manualEntry("merit")?.draft, true, "a direct link or a term slip still opens the entry");
  const page = readFileSync(new URL("../../app/learn/field-manual-page.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(page, /\b(entry|item)\.draft\b/, "every stamp goes through isStamped");
  assert.match(page, /\{SHOW_DRAFTS && <> <span className="manual-key">/, "the dashed legend is development-only");
  assert.match(page, /\{SHOW_DRAFTS && <> <i className="manual-draft-stamp">Draft<\/i>/, "the Modes stamp is development-only");
  assert.match(page, /isListed\(item!\)/, "See also lists no held-back draft");
  assert.match(page, /const tabHint = \(count: number\) => \(count \? .* : "Pay tables"\);/, "a tab of drafts never reads \"0 entries\"");
  assert.doesNotMatch(readFileSync(new URL("../../app/ui/term.tsx", import.meta.url), "utf8"), /entry\.draft/);
});
