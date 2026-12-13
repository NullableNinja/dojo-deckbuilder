// Former Employees (lane 29, ideas 7 + 8): ghosts on Ladder floors. engine/ladder/ghost-staffing.mjs picks which plain
// bouts a ghost takes when a run starts and seats it through floor staffing (engine/ladder/floor-staffing.mjs) in
// boutSetup; app/ladder/former-employees.ts files a ghost for every finished or lost run (cap 20, oldest out) and closes
// a file when a later run beats it. The Temp Agency roster (content/temp-agency.json) staffs floors with no files.
import assert from "node:assert/strict";
import test from "node:test";
import { boutSetup, currentStop, newRun, recordBout, stopsFor } from "../../engine/ladder/run.mjs";
import { LADDER_GHOST_POOL, STAFF_SOURCES, TEMP_AGENCY, beatenFiles, formerEmployeeStaffing, ghostKey, legalGhosts, staffRun } from "../../engine/ladder/ghost-staffing.mjs";
import { ghostProblems } from "../../engine/run/ghosts.mjs";
import { RUN_MARKET, FIGHTERS } from "../../engine/ladder/kit.mjs";
import { FILE_CAP, fileFormerEmployees, formerEmployeesRecord, ghostOfRun, nextFiles, withStaff } from "../../app/ladder/former-employees.ts";
import { STOP_WORDS as ORDERS_STOPS } from "../../engine/ladder/orders.mjs";

const NOW = "2026-12-01T08:00:00.000Z";
const YOU = FIGHTERS[0];
const deck = RUN_MARKET.slice(0, 6).map((card) => card.catalogId);
const ghostOn = (floor, fighter = FIGHTERS[3], seed = 1000 + floor) => ({ handle: "Former Employee", fighter, deck, floor, seed });
const memoryStore = () => { const map = new Map(); return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key), map }; };

/** Walk a run to its stop index `at` (plain index moves; the stops before it do not matter to boutSetup's staffing). */
const at = (run, index) => ({ ...run, stop: index });

test("seeded floors are identical with zero ghosts: no files and no roster leave every bout as dealt", () => {
  for (const seed of [1, 77, 4242]) {
    const run = newRun(YOU, seed, NOW);
    assert.deepEqual(staffRun({ seed, fighterId: YOU, stops: stopsFor(run), own: [], temps: [] }), []);
    stopsFor(run).forEach((stop, index) => {
      if (!["bout", "elite", "boss"].includes(stop.kind)) return;
      const plain = boutSetup(at(run, index));
      const unstaffed = boutSetup(at({ ...run, staff: [] }, index));
      assert.deepEqual(unstaffed, plain, `seed ${seed} stop ${index}`);
      assert.equal("staffedBy" in plain, false);
    });
  }
});

test("the Temp Agency roster is legal, seeded and covers the floors a run staffs", () => {
  assert.ok(TEMP_AGENCY.staff.length >= 10, "a roster to staff floors before any other player exists");
  for (const temp of TEMP_AGENCY.staff) assert.deepEqual(ghostProblems(temp, LADDER_GHOST_POOL), [], temp.handle);
  assert.ok(TEMP_AGENCY.staff.every((temp) => temp.floor >= TEMP_AGENCY.rules.firstFloor));
  assert.equal(new Set(TEMP_AGENCY.staff.map(ghostKey)).size, TEMP_AGENCY.staff.length, "one file per seeded run");
});

test("staffRun: at most floorsPerRun plain first bouts, from firstFloor up, own files first, never your fighter, seeded", () => {
  const run = newRun(YOU, 99, NOW);
  const stops = stopsFor(run);
  const own = [ghostOn(4), ghostOn(4, YOU, 5), ghostOn(1)];
  const staff = staffRun({ seed: run.seed, fighterId: YOU, stops, own });
  assert.deepEqual(staff, staffRun({ seed: run.seed, fighterId: YOU, stops, own }), "same seed, same staff");
  assert.ok(staff.length <= TEMP_AGENCY.rules.floorsPerRun);
  for (const entry of staff) {
    const stop = stops[entry.stop];
    assert.equal(stop.kind, "bout");
    assert.equal(stop.segment, "floor");
    assert.equal(stops.findIndex((other) => other.segment === "floor" && other.kind === "bout" && other.floor === stop.floor), entry.stop, "the floor's first plain bout");
    assert.ok(stop.floor + 1 >= TEMP_AGENCY.rules.firstFloor);
    assert.notEqual(entry.ghost.fighter, YOU);
  }
  const mine = staff.find((entry) => entry.source === STAFF_SOURCES.own);
  assert.ok(mine, "your own Floor 4 former employee comes back");
  assert.equal(mine.floor + 1, 4);
  assert.equal(mine.ghost.seed, own[0].seed);
});

test("invalid ghosts are dropped: from the file, from staffing and at the bout", () => {
  const bad = [null, { ...ghostOn(3), deck: ["NOPE-001"] }, { ...ghostOn(3), fighter: deck[0] }, { ...ghostOn(3), handle: "<b>" }, { ...ghostOn(9) }];
  assert.deepEqual(legalGhosts([...bad, ghostOn(3)]), [ghostOn(3)]);
  const run = newRun(YOU, 5, NOW);
  assert.deepEqual(staffRun({ seed: 5, fighterId: YOU, stops: stopsFor(run), own: bad, temps: bad }), [], "nothing legal: nothing staffed");
  // An edited save: the staff entry's ghost no longer holds legal cards. The bout keeps its dealt opponent.
  const index = stopsFor(run).findIndex((stop) => stop.kind === "bout" && stop.floor >= 1);
  const edited = at({ ...run, staff: [{ stop: index, floor: 1, source: STAFF_SOURCES.temp, ghost: { ...ghostOn(2), deck: ["NOPE-001"] } }] }, index);
  assert.equal(formerEmployeeStaffing({ run: edited, stop: currentStop(edited) }), null);
  assert.deepEqual(boutSetup(edited), boutSetup(at(run, index)));
  // A stored file with junk keeps only the legal ghosts.
  const store = memoryStore();
  store.setItem(formerEmployeesRecord.key, JSON.stringify({ files: [...bad, ghostOn(2)] }));
  assert.deepEqual(formerEmployeesRecord.read(store).files, [ghostOn(2)]);
  store.setItem(formerEmployeesRecord.key, "not json");
  assert.deepEqual(formerEmployeesRecord.read(store), { files: [] });
});

test("a staffed bout seats the ghost: its fighter and its deck on the opponent's seat, the rest of the bout unchanged", () => {
  const run = newRun(YOU, 31, NOW);
  const index = stopsFor(run).findIndex((stop) => stop.kind === "bout" && stop.segment === "floor" && stop.floor === 3);
  const ghost = ghostOn(4);
  const staffed = at({ ...run, staff: [{ stop: index, floor: 3, source: STAFF_SOURCES.own, ghost }] }, index);
  const plain = boutSetup(at(run, index));
  const setup = boutSetup(staffed);
  assert.equal(setup.opponentId, ghost.fighter);
  assert.deepEqual(setup.position.seats[1].deck, ghost.deck);
  assert.deepEqual(setup.staffedBy, { source: STAFF_SOURCES.own, handle: "Former Employee", floor: 4 });
  assert.deepEqual({ ...setup.position.seats[1], deck: undefined }, { ...plain.position.seats[1], deck: undefined });
  assert.deepEqual([setup.seed, setup.difficulty, setup.event, setup.position.seats[0]], [plain.seed, plain.difficulty, plain.event, plain.position.seats[0]]);
});

test("every finished or lost run files a ghost (cap 20, oldest out); beating one closes its file", () => {
  const store = memoryStore();
  const base = newRun(FIGHTERS[2], 12, NOW);
  const active = { ...base, added: deck };
  const lost = { ...active, status: "lost", stop: stopsFor(base).findIndex((stop) => stop.floor === 3) };
  assert.equal(ghostOfRun(active), null);
  fileFormerEmployees(active, lost, store);
  const [filed] = formerEmployeesRecord.read(store).files;
  assert.deepEqual(filed, { handle: "Former Employee", fighter: FIGHTERS[2], deck, floor: 4, seed: 12 });
  fileFormerEmployees(lost, lost, store);
  assert.equal(formerEmployeesRecord.read(store).files.length, 1, "a run is filed once");

  const many = Array.from({ length: FILE_CAP + 3 }, (_, i) => ghostOn(2 + (i % 5), FIGHTERS[3], 500 + i));
  const capped = many.reduce((files, ghost) => nextFiles(files, { id: `r${ghost.seed}`, status: "active" }, { ...newRun(ghost.fighter, ghost.seed, NOW), added: deck, status: "lost", stop: stopsFor(newRun(ghost.fighter, ghost.seed, NOW)).findIndex((stop) => stop.floor === ghost.floor - 1) }), []);
  assert.equal(capped.length, FILE_CAP);
  assert.equal(capped[0].seed, 503, "the oldest went first");

  // A later run beats the file at its staffed stop: the file closes.
  const later = withStaff(newRun(YOU, 4040, NOW), store);
  const mine = later.staff?.find((entry) => entry.source === STAFF_SOURCES.own);
  assert.ok(mine, "the filed ghost staffs its floor on a later run");
  const there = { ...later, stop: mine.stop };
  const won = recordBout(there, { stop: mine.stop, won: true, hpAfter: 10, opponentId: mine.ghost.fighter, auto: true });
  assert.deepEqual(beatenFiles(there, won), [ghostKey(mine.ghost)]);
  fileFormerEmployees(there, won, store);
  assert.equal(formerEmployeesRecord.read(store).files.length, 0);
  const lostThere = recordBout(there, { stop: mine.stop, won: false, hpAfter: 0, opponentId: mine.ghost.fighter, auto: true });
  assert.deepEqual(beatenFiles(there, lostThere), [], "a loss keeps the file open");
});

test("the grudge stop's Standing Orders line follows the rule: nothing skips a grudge match", () => {
  assert.doesNotMatch(ORDERS_STOPS["before-rival"].text, /walk on/);
  assert.match(ORDERS_STOPS["before-rival"].text, /Only the route you pick at the fork avoids one/);
});
