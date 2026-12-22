// A Temp contract bout handed to Auto and finished in the live bout pop-up while #ladder/hiring is on screen: the
// panel files it when the mat says a bout finished, not only on its next mount (app/ladder/hiring/temp-contract-return.ts).
// The bout is played on the real mat session and filed by the career, as the mat does.
import "../equivalence/base-roster-pin.mjs"; // first: pins the roster before any app module copies it
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "../helpers/tsx-hooks.mjs";
import { hostHook } from "../helpers/hook-host.mjs";

const { setSaveBackend } = await import("../../app/platform/save-store.ts");
const memory = () => { const data = new Map(); return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key), key: (index) => [...data.keys()][index] ?? null, get length() { return data.size; } }; };
const local = memory();
setSaveBackend("local", () => local);

const { EngineSession } = await import("../../app/mat/engine-session.ts");
const { autoController } = await import("../../engine/seat-control.mjs");
const { finishedBoutOf, noteFinishedBout } = await import("../../app/result/finished-bouts.ts");
const { careerStore, matchIdFor } = await import("../../app/career/career.ts");
const { matchReceipt } = await import("../../app/career/career-match.ts");
const { AUTO_FINISHED_EVENT, keepFinishedAway } = await import("../../app/mat/auto-finished.ts");
const { boutLaunch, contractStatus, draftPick, saveContract, signContract, tempData } = await import("../../app/ladder/hiring/temp-contract-store.ts");
const { useTempContractSave } = await import("../../app/ladder/hiring/temp-contract-return.ts");
EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => false;

/** Math.random, seeded: a contract's seed comes from newRunSeed. */
function withSeededRandom(seed, run) {
  const real = Math.random;
  let state = seed;
  Math.random = () => (state = (state * 48271) % 2147483647) / 2147483647;
  try { return run(); } finally { Math.random = real; }
}

function draftedContract(seed) {
  let contract = withSeededRandom(seed, () => signContract("DDB-CHR-CORE-001").contract);
  while (contractStatus(contract) === "drafting") contract = draftPick(contract, tempData(), contract.draft.offer[0]);
  saveContract(contract);
  return contract;
}

/** The contract's next bout, played out on Auto on the real mat session. */
function playedBout(contract) {
  const launch = boutLaunch(contract, { onAuto: true });
  const session = new EngineSession({ mode: launch.mode, seed: launch.seed, fighters: [launch.fighterId, launch.opponentId], humanSeats: [0], controllers: [autoController("balanced"), null], rulesVersion: "temp-contract-test", table: launch.table, difficulty: launch.difficulty, position: launch.position, event: launch.event });
  session.runToEnd();
  return session;
}

/** What the live pop-up does at the end of a bout: the career files it, the mat notes it, and the finished card is kept (firing the event). */
function finishInPopUp(session) {
  const receipt = matchReceipt(session);
  if (receipt) careerStore.fileResult(receipt);
  noteFinishedBout({ ...finishedBoutOf(session.setup.event, session.game, 0), matchId: matchIdFor(session.setup) });
  keepFinishedAway({ saved: { format: 2, setup: session.setup }, filed: null, returnTo: null, at: "2026-12-21T12:00:00Z" });
}

test("the panel files a bout the pop-up finished while it was on screen, and files nothing on a finish that is not its bout's", () => {
  globalThis.window = new EventTarget();
  const contract = draftedContract(1);
  const host = hostHook(() => useTempContractSave()[0]);
  assert.equal(host.current.contract.bouts.length, 0, "bout 1 is still to fight");

  window.dispatchEvent(new Event(AUTO_FINISHED_EVENT));
  host.rerender();
  assert.equal(host.current.contract.bouts.length, 0, "another bout finished (nothing noted for this contract): the panel stays as it is");

  const session = playedBout(contract);
  finishInPopUp(session);
  host.rerender();
  assert.equal(host.current.contract.bouts.length, 1, "the pop-up finished bout 1: the panel files it at once, not on its next mount");
  assert.equal(host.current.contract.bouts[0].won, session.game.winner === 0);

  window.dispatchEvent(new Event(AUTO_FINISHED_EVENT));
  host.rerender();
  assert.equal(host.current.contract.bouts.length, 1, "the same finish heard again files nothing more");
  delete globalThis.window;
});

test("the Temp contract panel takes its save from the hook that files bouts finished off the page", () => {
  const panel = readFileSync(new URL("../../app/ladder/hiring/temp-contract-panel.tsx", import.meta.url), "utf8");
  assert.match(panel, /const \[saved, setSaved\] = useTempContractSave\(\);/);
});
