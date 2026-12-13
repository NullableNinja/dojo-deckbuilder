// The one reward hook for a bout Auto played (docs/auto-play.md §7): `fileAutoBout(session, { source, watch })`. The
// receipt is built only from the ledger summary (engine/bout/control.mjs controlSummary), never from a hand-written
// turn split. The rates stay data in content/packs.json (earnRules.autoPlay, the auto-battle table, the Timesheet
// sources and exemptions); the source only says which table the receipt files on and whether its cards are stamped.
// Modes move onto it in their own lanes; nothing here changes what a mode pays today.
import { matchReceipt } from "../career/career-match.ts";
import { careerStore, type CareerStore, type MatchReceipt, type Payroll } from "../career/career.ts";
import type { EngineSession } from "./engine-session.ts";
import { summaryOf, type WatchRecord } from "./auto-bout-host.ts";

/** Where an auto bout comes from. */
export type AutoSource = "mat" | "pop-up" | "story" | "ladder" | "quarterly";

/**
 * How each source files: `table` (null: the mat's own rule, from the setup) and whether the cards the seat played are
 * stamped (a seat the player never touched stamps nothing).
 */
const SOURCES: Record<AutoSource, { table: MatchReceipt["table"] | null; stamps: boolean }> = {
  mat: { table: null, stamps: true },
  "pop-up": { table: null, stamps: true },
  story: { table: "vs-bots", stamps: false },
  ladder: { table: "auto-battle", stamps: false },
  quarterly: { table: "auto-battle", stamps: false },
};

type Receipt = Omit<MatchReceipt, "day" | "at">;

/**
 * The receipt of a finished bout Auto played some or all of, for the owner's seat (seat 0 when nobody owns one).
 * `watch`: how a precomputed tape was watched in a reel. Null while the bout is still running.
 */
export function autoBoutReceipt(session: EngineSession, { source, watch = null, seat = session.setup.humanSeats[0] ?? 0 }: { source: AutoSource; watch?: WatchRecord | null; seat?: number }): Receipt | null {
  const summary = summaryOf(session, watch, seat);
  const view = Object.create(session) as EngineSession;
  Object.defineProperty(view, "setup", { value: { ...session.setup, humanSeats: [seat] } });
  Object.defineProperty(view, "turnSplit", { value: () => summary });
  const receipt = matchReceipt(view);
  if (!receipt) return null;
  const { table, stamps } = SOURCES[source];
  const control = summary.autoTurns > 0 ? { control: summary } : {};
  // The auto-battle table pays from its own rule and carries no turn split (decision 209).
  if (table === "auto-battle") { const { control: _split, ...rest } = receipt; return { ...rest, table, played: {} }; }
  return { ...receipt, ...(table ? { table } : {}), ...(stamps ? {} : { played: {} }), ...control };
}

const filed = new Map<string, Payroll>();

/** File a finished auto bout once per match id and return its payroll; null while it is still running. */
export function fileAutoBout(session: EngineSession, options: { source: AutoSource; watch?: WatchRecord | null }, store: CareerStore = careerStore): Payroll | null {
  const receipt = autoBoutReceipt(session, options);
  if (!receipt) return null;
  const known = filed.get(receipt.matchId);
  if (known) return known;
  const payroll = store.recordMatch(receipt);
  filed.set(receipt.matchId, payroll);
  return payroll;
}
