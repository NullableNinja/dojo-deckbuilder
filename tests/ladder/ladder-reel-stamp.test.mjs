// Design study W2-12: the "+N Merit" stamp on the Ladder reel's finished frame. The reel files its bout only when it
// closes (Take over stays open until then), so at the finish the stamp works out what that filing will pay. These pin
// that it is exactly the filed amount, whatever the reel's watch verdict and however full the Timesheet is.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createCareerStore } from "../../app/career/career.ts";
import { filedMeritStamp, ladderFiling, reelMeritStamp } from "../../app/ladder/ladder-merit-stamp.ts";
import { timesheetReceipt } from "../../engine/economy/timesheet.mjs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const NOW = new Date("2026-12-14T15:00:00Z");
function memoryStorage() {
  const map = new Map();
  return { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
}
const storeOn = () => createCareerStore({ storage: () => memoryStorage(), now: () => NOW, random: () => 0.42 });
const receipt = (overrides = {}) => ({ matchId: "ladder-1", mode: "quick-duel", table: "auto-battle", event: "field-test", result: "win", rounds: 6, difficulty: "certified", promotions: 0, opponents: 1, ...overrides });
const VERDICTS = [{ watched: true, speed: 1 }, { watched: true, speed: 2 }, { watched: false, speed: 1 }, { watched: false, speed: 2 }];

test("a watched reel files as ladder-watched at its speed; anything else as ladder-auto at normal speed", () => {
  assert.deepEqual(ladderFiling({ watched: true, speed: 2 }), { source: "ladder-watched", speed: 2 });
  assert.deepEqual(ladderFiling({ watched: false, speed: 2 }), { source: "ladder-auto", speed: 1 });
});

test("the reel's stamp is the Merit its filing then pays, for every verdict and result", () => {
  for (const seen of VERDICTS) for (const result of ["win", "loss"]) {
    const store = storeOn();
    const bout = receipt({ result, matchId: `ladder-${result}-${seen.watched}-${seen.speed}` });
    const stamp = reelMeritStamp(store.get().state, bout, seen, NOW);
    const { source, speed } = ladderFiling(seen);
    const filed = filedMeritStamp(store.fileResult(bout, source, { speed }));
    assert.equal(stamp, filed, `${result}, ${JSON.stringify(seen)}`);
  }
});

test("the stamp reads the career as it stands: equal to the filed Merit bout after bout, as filings add up", () => {
  const store = storeOn();
  const seen = { watched: false, speed: 1 };
  for (let index = 0; index < 40; index += 1) {
    const bout = receipt({ matchId: `ladder-run-${index}` });
    const stamp = reelMeritStamp(store.get().state, bout, seen, NOW);
    const filed = filedMeritStamp(store.fileResult(bout, "ladder-auto"));
    assert.equal(stamp, filed, `bout ${index}`);
  }
});

test("no career, no stamp", () => {
  assert.equal(reelMeritStamp(null, receipt(), { watched: true, speed: 1 }, NOW), null);
});

test("the reward door and the preview tag a receipt the same way", () => {
  assert.deepEqual(timesheetReceipt(receipt(), "hand"), receipt(), "hand play carries no tag");
  assert.deepEqual(timesheetReceipt(receipt(), "ladder-watched", { speed: 2 }).timesheet, { source: "ladder-watched", speed: 2 });
  assert.deepEqual(timesheetReceipt(receipt(), "auto-continue", { unpaid: true }).timesheet, { source: "auto-continue", unpaid: true });
  assert.match(read("app/career/career.ts"), /return fileReceipt\(timesheetReceipt\(receipt, source, \{ unpaid, speed \}\)\);/);
  assert.match(read("app/ladder/ladder-auto-battle.ts"), /const \{ source, speed \} = ladderFiling\(seen\);[\s\S]*careerStore\.fileResult\(bout\.receipt, source, \{ speed \}\)/);
});

test("the reel shows the stamp on its finished frame, and a grudge match gets none", () => {
  assert.match(read("app/ladder/ladder-reel-slot.tsx"), /stamp=\{merit \? `\+\$\{merit\} Merit` : undefined\}/);
  const hook = read("app/ladder/ladder-auto-battle.ts");
  assert.match(hook, /index < reel\.beats\.length - 1 \|\| !pending\?\.bout\.receipt \|\| pending\.rival/);
  assert.match(hook, /rival: stop\.kind === "rival"/);
  assert.match(read("app/ladder/ladder-run-view.tsx"), /merit=\{reelStamp\}/);
});
