// The seeded records the "Ask me on boons" probes write before the page loads (lane L15): a Level 30 save (the shots
// harness's veteran) plus a Ladder run (seed 7, Auntie Parry) and saved Standing Orders, Brief view.
//   orders      the run at its first bout, the switch off.
//   boon-stop   the run one stop before its first boon, already on orders with the switch on (after-pick: the same).
import { join } from "node:path";

const FIGHTER = "DDB-CHR-CORE-001";
const SEED = 7;
const DATE = "2026-12-14T15:00:00Z"; // the harness's frozen clock
const SWITCH = "ask-boon"; // the stops row's id (content/field-test.json); main's readOrders drops it as unknown

export async function savedFor(repo, state) {
  const ladder = await import(join(repo, "app/ladder/ladder-run.ts"));
  const orders = await import(join(repo, "app/ladder/ladder-orders.ts"));
  const { startChain } = await import(join(repo, "app/mat/auto-continue.ts"));
  const { FIELD_TEST_KEY } = await import(join(repo, "app/ladder/ladder-status.ts"));
  const { veteranSave } = await import(join(repo, "scripts/measure/perf-audit.mjs"));
  const ordersWith = (on) => { const base = orders.defaultOrders(); return { ...base, stops: { ...base.stops, [SWITCH]: on } }; };
  /** A fresh seeded run, its first bout won by hand so it stands on stop 1, the event before the first boon. */
  const beforeTheBoon = () => {
    const fresh = ladder.newRun(FIGHTER, SEED, DATE);
    const run = ladder.recordBout(fresh, { stop: 0, won: true, hpAfter: fresh.hp, opponentHpAfter: 0, opponentId: ladder.boutSetup(fresh).opponentId, auto: false });
    if (ladder.currentStop(run).kind === "boon" || ladder.stopsFor(run)[run.stop + 1].kind !== "boon") throw new Error("seed 7 no longer puts the first boon right after stop 1");
    return run;
  };
  const record = state === "orders" ? { run: ladder.newRun(FIGHTER, SEED, DATE), orders: ordersWith(false) } : { run: startChain(beforeTheBoon(), ordersWith(true)), orders: ordersWith(true) };
  const veteran = veteranSave();
  const ours = [{ key: FIELD_TEST_KEY, value: JSON.stringify({ run: record.run, best: { floors: 0, wins: 0, runsWon: 0, byFighter: {} } }) }, { key: orders.ORDERS_KEY, value: JSON.stringify({ orders: record.orders, view: "brief" }) }];
  return { ...veteran, more: [...ours, ...(veteran.more ?? []).filter((entry) => !ours.some((own) => own.key === entry.key))] };
}
