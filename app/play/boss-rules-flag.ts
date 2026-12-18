// Which Boss rules the player's own Boss Blitz ladder ("Your ladder") deals: one data flag, content/bosses/roster.json
// `yourLadderV2` (default false). Off, the original rules (no stamp: every save and replay unchanged). On, the session is
// stamped with Boss rules revision 2 (docs/boss-encounter-v2.md), so the random ladder draws from the V2 roster.
// The Preview tab and saved matches never read it: they carry their own stamp. Framework-free, for Node tests.
import roster from "../../content/bosses/roster.json" with { type: "json" };

/** The stamp a new "Your ladder" Boss Blitz setup takes: `{ bossRevision: 2 }` when the flag is on, else nothing. */
export function yourLadderBossRules(flag: unknown = (roster as { yourLadderV2?: unknown }).yourLadderV2): { bossRevision?: 2 } {
  return flag === true ? { bossRevision: 2 } : {};
}
