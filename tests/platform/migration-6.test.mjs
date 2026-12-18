// Migration 6 (supabase/migrations/20261218040000_ghost_limits_and_cheap_save_checks.sql): the parts of PR #64's
// Migration 4 that Migration 5 did not cover. Text checks; the lead runs the SQL against the live project.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { COMMUNITY_LIMITS } from "../../app/platform/cloud-community.ts";

const sql = readFileSync(new URL("../../supabase/migrations/20261218040000_ghost_limits_and_cheap_save_checks.sql", import.meta.url), "utf8");
const body = (name) => sql.match(new RegExp(`function public\\.${name}\\([\\s\\S]*?end \\$function\\$;`))[0];

test("a save's rate and revision are checked before its JSON is scanned", () => {
  const save = body("check_player_save");
  assert.ok(save.indexOf("paper_fu_save_rate_limited") < save.indexOf("jsonb_typeof"), "rate first");
  assert.ok(save.indexOf("paper_fu_save_conflict") < save.indexOf("jsonb_typeof"), "revision first");
  assert.match(save, /set search_path = ''/);
});

test("a ghost's deck is bounded and checked before the row is written, and a floor keeps 3 per player", () => {
  const ghost = body("file_ladder_ghost");
  assert.ok(ghost.indexOf("cardinality(ghost_deck) > 40") < ghost.indexOf("insert into"), "deck size before the insert");
  assert.match(ghost, /having count\(\*\) > 8/);
  assert.match(ghost, /mine\.floor = ghost_floor\s+order by mine\.created_at desc, mine\.id offset 3\)/);
  assert.match(ghost, new RegExp(`offset ${COMMUNITY_LIMITS.ghostsPerPlayer}\\)`));
  assert.match(ghost, new RegExp(`interval '${COMMUNITY_LIMITS.ghostEverySeconds} seconds'`));
  assert.match(ghost, /security definer set search_path = ''/);
  assert.match(sql, /grant execute on function public\.file_ladder_ghost\(integer, text, text\[\], bigint\) to authenticated;/);
  assert.doesNotMatch(sql, /\bgrant [^;]* to (?:anon|public)\b/i, "nothing granted to signed-out callers");
});
