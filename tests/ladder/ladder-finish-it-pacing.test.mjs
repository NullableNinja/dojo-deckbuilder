// "Finish it" pacing (lead, Dec 22): offered at most once a floor, and always at a floor's elite and boss (the same
// rival-under-40% rule), so it stays a moment; a touch device searches 60 lines, not the engine's 250, and still finds
// every offer. Plus how the offer reads: a polite status for screen readers, and Skip named for the knockout.
import "../equivalence/base-roster-pin.mjs"; // first: pins the roster before any app module copies it
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "../helpers/tsx-hooks.mjs";
import { hostHook } from "../helpers/hook-host.mjs";
import { autoContinueSource } from "../helpers/mat-source.mjs";

const { setSaveBackend } = await import("../../app/platform/save-store.ts");
const memory = () => { const data = new Map(); return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key), key: (index) => [...data.keys()][index] ?? null, get length() { return data.size; } }; };
const local = memory();
setSaveBackend("local", () => local);

const { autoBattle } = await import("../../app/ladder/ladder-bout.ts");
const { newRun, stopsFor } = await import("../../app/ladder/ladder-run.ts");
const { withEdition } = await import("../../app/play/editions.ts");
const { finishChanceDue, noteFloorOffer, useFinishPrompt } = await import("../../app/ladder/ladder-finish-it.tsx");

const TABLE = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "second-printing");
const AT = "2026-12-01T08:00:00Z";
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const OFFERED = { finish: { eventIndex: 10, round: 3, matchId: "m" } };
const NOT_OFFERED = { finish: null };

/** The run moved to the first stop of `kind` on `floor`. */
function at(run, kind, floor = 1) {
  const stop = stopsFor(run).findIndex((each) => each.kind === kind && each.floor === floor);
  assert.ok(stop >= 0, `a ${kind} on floor ${floor + 1}`);
  return { ...run, stop };
}

test("once a floor: a floor stop's offer uses the floor's one; the next floor has its own; elite and boss always ask", () => {
  const run = newRun("DDB-CHR-CORE-001", 7, AT);
  const bout = at(run, "bout");
  assert.equal(finishChanceDue(bout, false), false, "only while watching");
  assert.equal(finishChanceDue(bout, true), true);
  noteFloorOffer(bout, NOT_OFFERED);
  assert.equal(finishChanceDue(bout, true), true, "a bout with no knockout on the table uses nothing");
  noteFloorOffer(bout, OFFERED);
  assert.equal(finishChanceDue(bout, true), false, "the floor's offer is used");
  assert.equal(finishChanceDue(at(run, "elite"), true), true, "the elite still asks");
  assert.equal(finishChanceDue(at(run, "boss"), true), true, "the boss still asks");
  noteFloorOffer(at(run, "elite"), OFFERED);
  assert.equal(finishChanceDue(at(run, "boss"), true), true, "and an elite's offer uses nothing");
  assert.equal(finishChanceDue(at(run, "bout", 2), true), true, "the next floor has its own");
  assert.equal(finishChanceDue(at(newRun("DDB-CHR-CORE-001", 8, AT), "bout"), true), true, "and so does another run");
});

test("both hosts ask before searching and note the offer after", () => {
  const single = read("app/ladder/ladder-auto-battle.ts");
  assert.match(single, /finishChance: finishChanceDue\(run, watched\), finishLimit: finishSearchLimit\(\) \}\);\n\s+noteFloorOffer\(run, bout\.reel\);/);
  const chain = autoContinueSource();
  assert.match(chain, /finishChance: finishChanceDue\(battleRun, view === "watch"\), finishLimit: finishSearchLimit\(\) \}\);\n\s+noteFloorOffer\(battleRun, played\.reel\);/);
});

test("a touch device's 60-line search finds every offer the full search does", () => {
  for (let seed = 1; seed <= 24; seed += 1) {
    const run = newRun("DDB-CHR-CORE-001", seed, AT);
    const full = autoBattle(run, { table: TABLE, style: "balanced", names: String, finishChance: true }).reel.finish;
    const phone = autoBattle(run, { table: TABLE, style: "balanced", names: String, finishChance: true, finishLimit: 60 }).reel.finish;
    assert.deepEqual(phone, full, `seed ${seed}`);
  }
  assert.match(read("app/ladder/ladder-finish-it.tsx"), /matchMedia\("\(pointer: coarse\)"\)\.matches \? 60 : undefined/);
});

test("the offer is announced politely, and Skip runs to the knockout, not a coaching break", () => {
  let reel = null;
  for (let seed = 1; seed <= 12 && !reel; seed += 1) {
    const bout = autoBattle(newRun("DDB-CHR-CORE-001", seed, AT), { table: TABLE, style: "balanced", names: String, finishChance: true });
    if (bout.reel.finish) reel = bout.reel;
  }
  const host = hostHook(() => useFinishPrompt(reel, { finish: () => {}, inChain: false }));
  assert.equal(host.current.beats.at(-1).skipLabel, "Skip to the knockout");
  const prompt = read("app/ladder/ladder-finish-it.tsx");
  assert.match(prompt, /<p className="sr-only" role="status" aria-live="polite">\{announced\}<\/p>/);
  assert.match(prompt, /setAnnounced\(countdown === null \? "Knockout on the table\. Finish it\?" : /, "filled after mounting, so it is read out");
  const dialog = read("app/mat/bout-reel-dialog.tsx");
  assert.match(dialog, /last\?\.kind === "break" \? last\.skipLabel \?\? "Skip to coaching break" : "Skip to the end"/);
});
