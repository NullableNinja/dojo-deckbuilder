// The Field Manual (docs/design/pages/pages-plan.md M4-M6; app/learn/field-manual.ts, content/field-manual.json). One
// reference for every word: the glossary, house rules and rulings from app/data/rules.json, the Auto styles and modes
// from their own content, and the Manual's own entries, whose numbers are read from content/packs.json. Old Glossary,
// Rulings and House Rules addresses land on the right entry.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { FACTS, fillFacts, manualEntry, MANUAL_ENTRIES, MANUAL_TABS, MODE_JOBS, matchPayRows, paragraphsOf, searchManual, tabEntries, tabTopics } from "../../app/learn/field-manual.ts";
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
  assert.equal(tabEntries("terms").length, rules.glossary.length + manual.entries.filter((entry) => entry.tab === "terms").length, "players see the glossary and the Manual's own terms");
});

test("every glossary term is filed under one of the Terms tab's five topics", () => {
  const topics = manual.topics.terms;
  assert.equal(topics.length, 5);
  for (const term of rules.glossary) assert.ok(topics.includes(manualEntry(term.term).topic), `${term.term} is filed (${manualEntry(term.term).topic})`);
  assert.deepEqual(tabTopics("terms").map((group) => group.topic), topics);
});

test("the Manual's 41 own entries are published: no entry carries a draft flag", () => {
  assert.equal(manual.entries.length, 41, "42, less Diploma and Timesheet (folded into Clearance Level and Merit, NM-1 and NM-10), plus the Office Pool (NM-8)");
  for (const entry of manual.entries) {
    assert.ok(!("draft" in entry), `${entry.id} is published`);
    for (const id of entry.related ?? []) assert.ok(manualEntry(id), `${entry.id} relates to ${id}, an entry`);
    for (const id of entry.seen ?? []) assert.ok(PLACES.some((place) => place.id === id), `${entry.id} is seen on ${id}, a place`);
  }
  assert.ok(manual.entries.some((entry) => entry.related?.length) && manual.entries.some((entry) => entry.seen?.length), "entries relate and are seen somewhere, so both checks read some");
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
  assert.equal(FACTS.skippedShare, `${Math.round(earn.fullPay.rules.clearance.weights.unwatched * 100)}%`, "skipped Auto counts its everyday weight, full pay or not");
  assert.equal(FACTS.watchedShare, `${Math.round(earn.fullPay.rules.clearance.weights.watched * 100)}%`);
  assert.equal(FACTS.fullPayMerit, earn.fullPay.dayMerit.toLocaleString("en-US"));
  assert.equal(FACTS.levelCount, String(packs.levelTrack.levels.at(-1).level));
  assert.match(manualEntry("merit").meaning, new RegExp(`a win ${earn.matchResults.win.merit}, a loss ${earn.matchResults.loss.merit}`));
  assert.equal(fillFacts("{{nope}}"), "{{nope}}", "an unknown fact stays visible");
  assert.match(matchPayRows()[0].pays, new RegExp(`^${earn.matchResults.win.merit} Merit`));
});


test("search: Merit, tickets, XP and Tempo find the right entries", () => {
  assert.equal(searchManual("Merit")[0].id, "merit");
  assert.equal(searchManual("tickets")[0].id, "booster-ticket");
  assert.equal(searchManual("stubs")[0].id, "ticket-stub");
  const xp = searchManual("XP").map((entry) => entry.id);
  assert.ok(xp.includes("merit") && xp.includes("xp"), "XP finds the rules word and Merit (never in-match XP)");
  assert.deepEqual(searchManual("").length, 0);
});

test("one word, one meaning: Tempo is the go-first bonus (and a table rule); the Auto style is Initiative", () => {
  const tempo = searchManual("Tempo").map((entry) => entry.id);
  for (const id of ["tempo", "tempo-advantage"]) assert.ok(tempo.includes(id), id);
  assert.equal(manualEntry("tempo-advantage").tab, "terms");
  assert.equal(manualEntry("auto-style-tempo").tab, "mat", "the renamed style keeps its id, so saves and links keep working");
  assert.equal(manualEntry("auto-style-tempo").topic, "Auto styles");
  assert.equal(manualEntry("auto-style-tempo").term, "Initiative");
  assert.equal(manualEntry("auto-style-tempo").term, styles.styles.find((style) => style.id === "tempo").name);
  assert.ok(searchManual("Initiative").some((entry) => entry.id === "auto-style-tempo"), "the style is found by its name");
  assert.match(manualEntry("tempo").meaning, /Tempo is also a table rule/, "named as setup names it (Table rules), not a \"Field setting\" no screen shows");
  assert.match(manualEntry("tempo").meaning, /goes first/);
  assert.doesNotMatch(manualEntry("tempo").meaning + manualEntry("tempo-advantage").meaning, /\binitiative\b/i, "the go-first rule never borrows the Auto style's name");
  const authored = manual.entries.find((entry) => entry.id === "tempo");
  assert.doesNotMatch(authored.meaning + authored.gist, /\d/, "Tempo's numbers are facts from the rules data, never typed");
  assert.ok(manualEntry("tempo").meaning.includes(`${FACTS.tempoMax} instead when you are ${FACTS.tempoMaxLead} or more Speed ahead of them`));
  // Tempo is pairwise (engine/tempo.mjs): the slip a term shows says so as plainly as the meaning does.
  assert.match(manualEntry("tempo").gist, /^Going before an opponent adds .+ against them/);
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

test("term chips sit where the plan puts them, never on the live mat (the Stats sheet, opened on purpose, may)", () => {
  const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
  // A line that ends in a term carries <Term>; running text names it plainly and lists it in a chip row (A11Y-D24).
  const uses = {
    "app/cards/printing-page.tsx": ["durability", "chips"], // the Card Library's Wear price
    "app/collection/collection-page.tsx": ["clearance-level", "term"],
    "app/career/level-meter.tsx": ["merit", "term"], // Collection, the ID card and the Desk
    "app/play/play-setup-rules-step.tsx": ["care-package", "chips"], // Play, step 3 (house rules)
  };
  for (const [file, [id, how]] of Object.entries(uses)) {
    assert.match(read(file), how === "term" ? new RegExp(`<Term id="${id}">`) : new RegExp(`<TermChips ids=\\{\\[[^\\]]*"${id}"`), `${file} carries the ${id} chip`);
    assert.ok(manualEntry(id), `${id} is an entry`);
  }
  // SN-121 refines the rule: the Stats sheet is a dialog the player opens on purpose, so its effects and the mat's words
  // explain themselves there; everywhere else on the mat stays slip-free.
  const sheet = "app/mat/phone-stat-glossary.tsx";
  for (const file of [...phoneMatFiles(), ...tableMatFiles()].map((name) => `app/mat/${name}`).filter((file) => file !== sheet)) assert.doesNotMatch(read(file), /<Term /, `${file}: no slips on the live mat`);
  assert.match(read(sheet), /<Term id=\{id\}>/, "the Stats sheet's words explain themselves");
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

// The lead approved the Manual's own entries as one batch (Dec 18, delegated by the owner): W1-25's draft workflow is
// gone, so every entry is listed, searched and linked like the glossary, and nothing on the page names a draft.
test("published: every entry is listed, searchable and linked, and the page keeps no draft workflow", () => {
  for (const entry of manual.entries) {
    assert.ok(tabEntries(entry.tab).some((listed) => listed.id === entry.id), `${entry.id} is on its tab`);
    assert.ok(searchManual(entry.term).some((found) => found.id === entry.id), `${entry.id} is found by its name`);
  }
  for (const file of ["app/learn/field-manual-page.tsx", "app/learn/field-manual.ts", "app/ui/term.tsx", "app/shell/search.ts", "app/ui/file-sheet.tsx"]) {
    assert.doesNotMatch(readFileSync(new URL(`../../${file}`, import.meta.url), "utf8"), /SHOW_DRAFTS|isStamped|isListed|draftEntries|manual-draft-stamp|\.draft\b/, `${file} keeps no draft workflow`);
  }
  for (const file of ["app/learn/field-manual-page.css", "app/ui/term.css"]) assert.doesNotMatch(readFileSync(new URL(`../../${file}`, import.meta.url), "utf8"), /draft/i, `${file} keeps no draft styles`);
});

test("the game is Dojo Deckbuilder: the Manual never names it Paper-Fu", () => {
  const page = readFileSync(new URL("../../app/learn/field-manual-page.tsx", import.meta.url), "utf8");
  assert.match(page, /<h2 id="manual-about-title">About Dojo Deckbuilder<\/h2>/);
  const words = [...manual.entries.flatMap((entry) => [entry.term, entry.gist, entry.meaning]), ...Object.values(manual.modes.pay), JSON.stringify(manual.modes.jobs)];
  for (const text of words) assert.doesNotMatch(text, /paper-?fu/i, text);
  assert.doesNotMatch(page.replace(/saveKey\("paper-fu[^"]*"\)/g, ""), /Paper-Fu/, "the page's own words");
});

// The lead's batch check (Dec 18): plain English (short sentences in short paragraphs), every Manual entry an entry
// names is linked under "See also", whatever its case, and nothing names a retired thing (Starter Kits and Field
// Commendations were retired; H.I.Y.A.H. is a round).
test("plain English: short sentences and paragraphs, the entries they name are linked, nothing retired is named", () => {
  const own = manual.entries.map((entry) => entry.term).sort((a, b) => b.length - a.length);
  for (const entry of manual.entries) {
    for (const paragraph of paragraphsOf(entry.meaning)) assert.ok(paragraph.split(/\s+/).length <= 60, `${entry.id}: a paragraph of ${paragraph.split(/\s+/).length} words: ${paragraph}`);
    for (const sentence of entry.meaning.split(/(?<=[.!?])\s+/)) assert.ok(sentence.split(/\s+/).length <= 22, `${entry.id}: a sentence of ${sentence.split(/\s+/).length} words: ${sentence}`);
    let text = `${entry.gist} ${entry.meaning}`;
    for (const term of own) {
      const pattern = new RegExp(`(^|[^\\w-])${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w-]| Sheet)`, "gi");
      const id = manual.entries.find((other) => other.term === term).id;
      if (id !== entry.id && pattern.test(text)) assert.ok((entry.related ?? []).includes(id), `${entry.id} names ${term}, so it links ${id}`);
      text = text.replace(pattern, "$1·");
    }
    assert.doesNotMatch(`${entry.gist} ${entry.meaning}`, /Starter Kit|Field Commendation|phases of every turn/, `${entry.id} names nothing retired`);
  }
  assert.equal(manualEntry("starter-kit"), null, "the retired Starter Kit entry is gone");
});
