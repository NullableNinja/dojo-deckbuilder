// Recording a finished match in the Forge's performance ledger (app/forge/forge-ledger.ts): next to its payroll
// (app/career/career-payroll.tsx), and where a Corporate Ladder auto-battle is filed (app/ladder/ladder-page.tsx).
import { matchIdFor } from "../career/career";
import { matchOutcome } from "../career/career-match";
import type { EngineSession } from "../mat/engine-session";
import { forgeLinesFromSession, recordForgeLines, type AwardedStamp, type ForgeMatchLine } from "./forge-ledger";
import { commitLedger, ledgerNow } from "./forge-ledger-store";

export type ForgeMatchRecord = { lines: ForgeMatchLine[]; awarded: AwardedStamp[] };
const NOTHING: ForgeMatchRecord = { lines: [], awarded: [] };

/**
 * Record what the Forge Five did in a finished match, once per match id, and return it for the receipt. `auto`: the
 * computer played your seat (a Ladder auto-battle), so seat 0 is yours. Nothing while the match is still running.
 */
export function recordForgeMatch(session: EngineSession, { auto = false }: { auto?: boolean } = {}): ForgeMatchRecord {
  // The Forge ledger pays no Merit (it is not a career filing): it reads only how the match went, never a receipt.
  const result = matchOutcome(session, { auto });
  if (!result) return NOTHING;
  const lines = forgeLinesFromSession(session as never, { seats: auto ? [0] : session.setup.humanSeats, won: result === "win", auto });
  if (!Object.keys(lines).length) return NOTHING;
  const { ledger, awarded } = recordForgeLines(ledgerNow(), lines, matchIdFor(session.setup), new Date().toISOString());
  commitLedger(ledger);
  return { lines: Object.values(lines), awarded };
}

