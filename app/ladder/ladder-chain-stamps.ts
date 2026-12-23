// The pay stamps auto-continue leaves on the floor map (docs/briefs/ladder-auto-continue-board.md §2): read from the
// run's orders log, one per cleared bout node on the floor the run stands on. Brass "+N" when the bout paid, "Lost",
// "Unpaid" (Keep going unpaid), a torn "Spare used" when the Spare Uniform was spent there; nothing for a grudge match
// (off the clock) or for a bout that paid nothing (no career). Pure: the map draws them, nothing here is filed.
import type { OrderLogEntry } from "./ladder-orders.ts";
import { currentStop, stopsFor, type FieldRun } from "./ladder-run.ts";
import { formatAmount } from "../ui/amount.ts";

type StampBody = { kind: "paid"; merit: number; spare: boolean } | { kind: "lost" | "unpaid" | "spare"; spare: boolean };
/** A node's stamp; `recent` for the newest one on the floor (the others show as a small seal). */
export type NodeStamp = StampBody & { recent: boolean };

/** The stamp for one stop's bouts, newest last; `retrying` when the run still stands on that stop after them. */
function stampFor(bouts: OrderLogEntry[], retrying: boolean): StampBody | null {
  const last = bouts.at(-1);
  if (!last) return null;
  const spare = bouts.some((entry, index) => !entry.won && index < bouts.length - 1) || (!last.won && retrying);
  if (!last.won) return { kind: retrying ? "spare" : "lost", spare };
  if (last.unpaid) return { kind: "unpaid", spare };
  return last.merit ? { kind: "paid", merit: last.merit, spare } : spare ? { kind: "spare", spare } : null;
}

/**
 * The stamps for the floor the run is on, by stop index. The most recent stamp is marked `recent` (shown at full size;
 * older ones shrink to a small seal). A floor change leaves the old floor's stamps behind with it.
 */
export function chainStamps(run: FieldRun): Record<number, NodeStamp> {
  const stops = stopsFor(run);
  const floor = (currentStop(run) ?? stops[Math.min(run.stop, stops.length - 1)])?.floor;
  const byStop = new Map<number, OrderLogEntry[]>();
  for (const entry of run.orderLog ?? []) {
    const stop = stops[entry.stop];
    if (entry.kind !== "fight" || !stop || stop.floor !== floor || stop.segment !== "floor" || stop.kind === "rival") continue;
    byStop.set(entry.stop, [...(byStop.get(entry.stop) ?? []), entry]);
  }
  const newest = Math.max(-1, ...byStop.keys());
  const stamps: Record<number, NodeStamp> = {};
  for (const [at, bouts] of byStop) {
    const stamp = stampFor(bouts, run.status === "active" && run.stop === at);
    if (stamp) stamps[at] = { ...stamp, recent: at === newest };
  }
  return stamps;
}

/** A stamp in words, for the node's screen-reader text (", won, 11 Merit"). */
export function stampWords(stamp: NodeStamp | undefined) {
  if (!stamp) return "";
  const spare = stamp.spare ? ", Spare Uniform used" : "";
  if (stamp.kind === "paid") return `, won, ${formatAmount(stamp.merit)} Merit${spare}`;
  return `, ${stamp.kind === "lost" ? "lost" : stamp.kind === "unpaid" ? "won, unpaid" : "lost, Spare Uniform used"}${stamp.kind === "spare" ? "" : spare}`;
}
