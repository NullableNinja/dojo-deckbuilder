// The database protections in docs/supabase-setup.md (step 2): nobody can read or write another player's save with
// the public key, the save's shape and size are checked, and "Delete my account" only ever deletes the caller.
// Migration 2 (step 2b, agent profiles): signed-in players read every handle, only the owner writes theirs, handles
// stay unique, refused names never land, no e-mail anywhere, and the profile leaves with the account.
// Migration 3 (step 2c, community): ghosts, pack pulls and rivalry rows are read without any user id, written only
// through the capped file_* functions, never by the public key or an anonymous sign-in, and leave with the account.
//
// The static checks always run. The live checks run the setup SQL against a throwaway Postgres made to look like
// Supabase (API roles, auth.users, auth.uid(), auth.jwt(); automatic grants on and off) and attack it, when
// PAPER_FU_TEST_POSTGRES names a psql connection to a superuser on a scratch cluster, for example:
//   PAPER_FU_TEST_POSTGRES="host=/tmp/pg port=5499 user=postgres" npm test
// It creates and drops the database paper_fu_policy_check and the roles anon, authenticated, service_role,
// authenticator and policy_owner: never point it at a real project.
import test from "node:test";
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { cloudSaveBytes, cloudSaveProblem } from "../../app/platform/cloud-save-rules.ts";
import { cloudSaveOf, mergeSaves } from "../../app/platform/cloud-sync.ts";
import { listRecords, readStamps, runSaveMigrations } from "../../app/platform/save-store.ts";
import { boundarySaves } from "../fixtures/cloud-database.mjs";
import { memoryStorage, veteranStorageEntries } from "../fixtures/veteran-device.mjs";
import NAMES from "../../content/agent-names.json" with { type: "json" };
import { COMMUNITY_LIMITS, RIVALRY_SEASON_DAYS, RIVALRY_SEASON_START, rivalrySeasonOf } from "../../app/platform/cloud-community.ts";

const doc = readFileSync(new URL("../../docs/supabase-setup.md", import.meta.url), "utf8");
const SQL = doc.match(/```sql\n([\s\S]*?)```/)[1];
const statements = (pattern) => SQL.split(";").filter((statement) => pattern.test(statement));
const PROFILE_SQL = doc.match(/```sql\n(-- Migration 2 \(agent profiles\)[\s\S]*?)```/)[1];
const COMMUNITY_SQL = doc.match(/```sql\n(-- Migration 3 \(community\)[\s\S]*?)```/)[1];
/** Migration 4 (step 2d, hardening): its own file, which the owner pastes as it is. */
const HARDENING_SQL = readFileSync(new URL("../../docs/supabase-migration-4.sql", import.meta.url), "utf8");
const COMMUNITY_TABLES = ["ladder_ghosts", "pack_pull_cards", "rivalry_contributions"];

test("the save table denies by default: row-level security on and forced, nothing for signed-out visitors", () => {
  assert.match(SQL, /alter table public\.player_saves enable row level security;/);
  assert.match(SQL, /alter table public\.player_saves force row level security;/);
  assert.match(SQL, /revoke all on table public\.player_saves from public, anon, authenticated;/);
  assert.deepEqual(statements(/\bgrant\b[\s\S]*\bto\s+anon\b/), [], "no grant to anon anywhere");
  assert.deepEqual(statements(/^\s*grant\b[^;]*\bdelete\b/i), [], "players cannot delete rows directly");
  assert.match(SQL, /grant update \(save, revision\) on table public\.player_saves to authenticated;/, "owner and times are not writable");
  for (const policy of SQL.match(/create policy[\s\S]*?;/g)) {
    assert.match(policy, /to authenticated/, policy);
    assert.match(policy, /\(select auth\.uid\(\)\) = user_id/, policy);
    assert.doesNotMatch(policy, /\bfor (all|delete)\b/, policy);
  }
});

test("every function pins its search path, and delete_my_account cannot name another player", () => {
  for (const fn of SQL.match(/create or replace function[\s\S]*?\$\$;/g)) assert.match(fn, /set search_path = ''/, fn.slice(0, 60));
  assert.match(SQL, /create or replace function public\.delete_my_account\(\) returns void/, "no argument to name someone else");
  const body = SQL.match(/function public\.delete_my_account\(\)[\s\S]*?end \$\$;/)[0];
  assert.match(body, /me uuid := \(select auth\.uid\(\)\)/);
  assert.match(body, /if me is null then/);
  assert.match(body, /delete from auth\.users where id = me;/);
  assert.match(SQL, /revoke all on function public\.delete_my_account\(\) from public, anon;/);
  assert.match(SQL, /revoke all on function public\.check_player_save\(\) from public, anon, authenticated;/);
});

test("the write check covers owner, anonymous sign-ins, size, shape, rate and revision", () => {
  const check = SQL.match(/function public\.check_player_save\(\)[\s\S]*?end \$\$;/)[0];
  for (const reason of ["paper_fu_save_not_yours", "paper_fu_save_too_large", "paper_fu_save_invalid", "paper_fu_save_rate_limited", "paper_fu_save_conflict"]) assert.match(check, new RegExp(reason));
  assert.match(check, /is_anonymous/);
  assert.match(check, /new\.user_id := old\.user_id/);
  assert.match(SQL, /before insert or update on public\.player_saves/);
});

test("agent profiles: deny by default, everyone signed in reads, only the owner writes, no e-mail, no direct delete", () => {
  assert.match(PROFILE_SQL, /user_id\s+uuid primary key references auth\.users \(id\) on delete cascade/, "keyed by the sign-in id");
  assert.match(PROFILE_SQL, /unique \(name_key, discriminator\)/);
  assert.match(PROFILE_SQL, /alter table public\.agent_profiles enable row level security;/);
  assert.match(PROFILE_SQL, /alter table public\.agent_profiles force row level security;/);
  assert.match(PROFILE_SQL, /revoke all on table public\.agent_profiles from public, anon, authenticated;/);
  assert.doesNotMatch(PROFILE_SQL, /email/i, "no e-mail column or lookup");
  const grants = PROFILE_SQL.split(";").filter((statement) => /^\s*grant\b/.test(statement));
  assert.ok(grants.every((grant) => !/\banon\b/.test(grant) && !/\bdelete\b/i.test(grant)), "nothing for anon, no delete");
  assert.match(PROFILE_SQL, /grant update \(display_name, discriminator, avatar, board_token\) on table public\.agent_profiles to authenticated;/, "owner and times are not writable");
  const policies = PROFILE_SQL.match(/create policy[\s\S]*?;/g);
  assert.equal(policies.length, 4);
  for (const policy of policies.filter((entry) => !/for select/.test(entry) && !/to current_user/.test(entry))) assert.match(policy, /\(select auth\.uid\(\)\) = user_id/, policy);
  assert.match(policies.find((entry) => /for select to authenticated/.test(entry)), /is_anonymous/, "anonymous sign-ins read nothing");
  for (const fn of PROFILE_SQL.match(/create or replace function[\s\S]*?\$\$;/g)) assert.match(fn, /set search_path = ''/);
  assert.match(PROFILE_SQL, /revoke all on function public\.check_agent_profile\(\) from public, anon, authenticated;/);
});

test("community: deny by default on every table, nothing for anon, no direct writes, user_id never readable", () => {
  const sql = COMMUNITY_SQL.split(";");
  for (const table of COMMUNITY_TABLES) {
    assert.match(COMMUNITY_SQL, new RegExp(`user_id\\s+uuid not null references auth\\.users \\(id\\) on delete cascade[\\s\\S]*?\\);`), table);
    assert.match(COMMUNITY_SQL, new RegExp(`alter table public\\.${table} enable row level security;`), table);
    assert.match(COMMUNITY_SQL, new RegExp(`alter table public\\.${table} force row level security;`), table);
    assert.match(COMMUNITY_SQL, new RegExp(`revoke all on table public\\.${table} from public, anon, authenticated;`), table);
  }
  const grants = sql.filter((statement) => /^\s*grant\b/.test(statement));
  assert.ok(grants.length > 0);
  for (const grant of grants) {
    assert.doesNotMatch(grant, /\banon\b|\bpublic\s*$/, grant);
    assert.match(grant, /to authenticated\s*$/, grant);
    assert.doesNotMatch(grant, /\b(insert|update|delete|truncate|all)\b/i, `players write only through the functions: ${grant}`);
    assert.doesNotMatch(grant, /user_id/, `no user id for other players: ${grant}`);
    if (/on table public\.(ladder_ghosts|pack_pull_cards|rivalry_contributions)\b/.test(grant)) assert.match(grant, /grant select \(/, `column grants only: ${grant}`);
  }
  assert.doesNotMatch(COMMUNITY_SQL, /email/i, "no e-mail anywhere");
  assert.match(COMMUNITY_SQL, /create or replace view public\.pack_pulls with \(security_invoker = true\)/, "the view reads with the caller's rights");
});

test("community: policies name only signed-in players (reads) and the script's own role (the functions)", () => {
  const policies = COMMUNITY_SQL.match(/create policy[\s\S]*?;/g);
  assert.equal(policies.length, 7);
  for (const policy of policies) {
    if (/to current_user/.test(policy)) { assert.match(policy, /"community functions [a-z ]+"/, policy); continue; }
    assert.match(policy, /for select to authenticated/, policy);
    assert.match(policy, /is_anonymous|\(select auth\.uid\(\)\) = user_id/, policy);
  }
  assert.match(policies.find((policy) => /rivalry_contributions/.test(policy) && /authenticated/.test(policy)), /\(select auth\.uid\(\)\) = user_id/, "rivalry rows: only your own; others see totals");
});

test("community: every function pins its search path, takes no player id, checks the caller, and anon cannot run it", () => {
  const functions = COMMUNITY_SQL.match(/create or replace function[\s\S]*?\$\$;/g);
  assert.equal(functions.length, 5);
  for (const fn of functions) {
    const [, name, args] = fn.match(/function public\.(\w+)\(([^)]*)\)/);
    assert.match(fn, /set search_path = ''/, name);
    assert.doesNotMatch(args, /uuid/, `${name} cannot name a player`);
    const signature = `public.${name}(${args.split(",").filter(Boolean).map((arg) => arg.trim().split(/\s+/).at(-1)).join(", ")})`;
    assert.match(COMMUNITY_SQL, new RegExp(`revoke all on function ${signature.replace(/[.()[\]]/g, "\\$&")} from public, anon, authenticated;`), name);
    if (/security definer/.test(fn)) {
      assert.match(fn, /auth\.uid\(\)/, name);
      assert.match(fn, /paper_fu_community_not_signed_in/, name);
      assert.match(fn, /is_anonymous/, name);
    }
  }
});

test("community: the site's caps and season count are the database's", () => {
  const filePulls = COMMUNITY_SQL.match(/function public\.file_pack_pulls[\s\S]*?end \$\$;/)[0];
  const fileGhost = COMMUNITY_SQL.match(/function public\.file_ladder_ghost[\s\S]*?end \$\$;/)[0];
  const fileKos = COMMUNITY_SQL.match(/function public\.file_rivalry_kos[\s\S]*?end \$\$;/)[0];
  assert.match(fileGhost, new RegExp(`offset ${COMMUNITY_LIMITS.ghostsPerPlayer}\\)`));
  assert.match(fileGhost, new RegExp(`interval '${COMMUNITY_LIMITS.ghostEverySeconds} seconds'`));
  assert.match(filePulls, new RegExp(`cardinality\\(pulled\\) > ${COMMUNITY_LIMITS.pullsPerCall}\\b`));
  assert.match(filePulls, new RegExp(`> ${COMMUNITY_LIMITS.pullsPerDay}\\b`));
  assert.match(filePulls, new RegExp(`utc_today - ${COMMUNITY_LIMITS.pullDaysKept}\\b`));
  assert.doesNotMatch(COMMUNITY_SQL, /current_date/, "days are UTC days, never the caller's time zone");
  for (const fn of [fileGhost, filePulls]) assert.match(fn, /pg_advisory_xact_lock\(/, "one call at a time per player");
  assert.match(COMMUNITY_SQL, new RegExp(`pulled_on > \\(now\\(\\) at time zone 'utc'\\)::date - ${COMMUNITY_LIMITS.pullDaysShown}\\b`));
  assert.match(fileKos, new RegExp(`least\\(filed_kos, ${COMMUNITY_LIMITS.rivalryKosPerDay} - mine\\.kos_today\\)`));
  assert.match(COMMUNITY_SQL, new RegExp(`kos_today between 0 and ${COMMUNITY_LIMITS.rivalryKosPerDay}\\)`));
  assert.match(COMMUNITY_SQL, new RegExp(`\\(on_day - date '${RIVALRY_SEASON_START}'\\) / ${RIVALRY_SEASON_DAYS}`));
  assert.equal(rivalrySeasonOf(new Date(`${RIVALRY_SEASON_START}T00:00:00Z`)), 0);
  assert.equal(rivalrySeasonOf(new Date("2026-01-18T23:59:59Z")), 0);
  assert.equal(rivalrySeasonOf(new Date("2026-01-19T00:00:00Z")), 1);
});

test("community: every column the site asks for is one the database grants", () => {
  const client = readFileSync(new URL("../../app/platform/cloud-community.ts", import.meta.url), "utf8");
  const granted = (table) => new Set((COMMUNITY_SQL.match(new RegExp(`grant select \\(([^)]*)\\) on table public\\.${table} to authenticated`)) ?? [, ""])[1].split(",").map((name) => name.trim()));
  const ghostRead = client.match(/\/rest\/v1\/ladder_ghosts\?select=([a-z_,]+)&[^`]*order=([a-z_]+)\./);
  // Migration 4 grants the ghosts' columns again (the day filed, never the time): the site reads what it grants.
  const ghostGrant = new Set(HARDENING_SQL.match(/grant select \(([^)]*)\) on table public\.ladder_ghosts to authenticated/)[1].split(",").map((name) => name.trim()));
  for (const column of [...ghostRead[1].split(","), ghostRead[2]]) assert.ok(ghostGrant.has(column), `ladder_ghosts.${column}`);
  assert.equal(ghostGrant.has("created_at"), false, "never the exact time");
  assert.ok(granted("ladder_ghosts").size > 0);
  assert.doesNotMatch(client, /agent_profiles|user_id=|select=\*/, "the site never reads profiles, filters by account id or asks for every column");
});

// ---------- Live: the SQL against a Supabase-like Postgres ----------

const target = process.env.PAPER_FU_TEST_POSTGRES;
const DB = "paper_fu_policy_check";
const A = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", B = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb", GHOST = "cccccccc-cccc-cccc-cccc-cccccccccccc";
const GOOD = JSON.stringify({ format: "paper-fu-profile", version: 1, savedAt: "2026-12-11T00:00:00Z", keys: { "paper-fu-career-v1": "{}" }, stamps: {} });
const ROLES = ["authenticator", "policy_owner", "anon", "authenticated", "service_role"];

function psql(sql, { database = DB, user } = {}) {
  const conninfo = `${target} dbname=${database}${user ? ` user=${user}` : ""}`;
  try {
    return { out: execFileSync("psql", [conninfo, "-qAtX", "-v", "ON_ERROR_STOP=1"], { input: `${sql.trim().replace(/;$/, "")};\n`, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim(), error: null };
  } catch (error) {
    return { out: "", error: String(error.stderr || error.message) };
  }
}
const quote = (text) => `'${text.replace(/'/g, "''")}'`;
/** Like `player`, but asynchronous, so many requests from one player really run at the same time. */
function playerAsync(sub, sql) {
  const set = `set local "request.jwt.claims" = ${quote(JSON.stringify({ role: "authenticated", sub }))};`;
  const input = `begin; set local role authenticated; ${set} ${sql}; commit;\n`;
  return new Promise((resolve) => {
    const child = execFile("psql", [`${target} dbname=${DB} user=authenticator`, "-qAtX", "-v", "ON_ERROR_STOP=1"], { encoding: "utf8" }, (error, stdout, stderr) => resolve({ out: stdout.trim(), error: error ? String(stderr || error.message) : null }));
    child.stdin.end(input);
  });
}
/** Run `sql` the way the Data API does for a request: as the role, with the token's claims set for the transaction. */
function as(role, claims, sql) {
  const set = claims ? `set local "request.jwt.claims" = ${quote(JSON.stringify({ role, ...claims }))};` : "";
  return psql(`begin; set local role ${role}; ${set} ${sql}; commit;`, { user: "authenticator" });
}
const player = (sub, sql) => as("authenticated", { sub }, sql);
/** As the database owner, with triggers off: put a row's last write in the past so the next one is not rate limited. */
const age = () => psql("set session_replication_role = replica; update public.player_saves set updated_at = now() - interval '1 minute'; update public.agent_profiles set updated_at = now() - interval '1 minute'; update public.ladder_ghosts set created_at = created_at - interval '1 minute';");

/**
 * A scratch database made to look like Supabase. `autoGrant`: new tables and functions are granted to the API roles
 * automatically (Supabase's long-standing default; newer projects can turn it off). `ownerBypassesRls`: the role that
 * runs the setup SQL has BYPASSRLS, as Supabase's own "postgres" role does.
 */
const emulation = ({ autoGrant, ownerBypassesRls }) => `
create role anon nologin noinherit; create role authenticated nologin noinherit; create role service_role nologin noinherit bypassrls;
create role authenticator login noinherit; grant anon, authenticated, service_role to authenticator;
create role policy_owner login createrole ${ownerBypassesRls ? "bypassrls" : "nobypassrls"};
create schema auth authorization policy_owner;
grant usage on schema auth to anon, authenticated, service_role;
create table auth.users (id uuid primary key, email text); alter table auth.users owner to policy_owner;
create function auth.jwt() returns jsonb language sql stable as $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt() ->> 'sub')::uuid $$;
alter function auth.jwt() owner to policy_owner; alter function auth.uid() owner to policy_owner;
grant execute on function auth.jwt(), auth.uid() to anon, authenticated, service_role;
grant all on schema public to policy_owner; grant usage on schema public to anon, authenticated, service_role;
create schema extensions; grant all on schema extensions to policy_owner; grant create on database ${DB} to policy_owner;
${autoGrant ? `alter default privileges for role policy_owner in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges for role policy_owner in schema public grant all on functions to anon, authenticated, service_role;` : `alter default privileges for role policy_owner in schema public revoke execute on functions from public;`}
insert into auth.users values ('${A}', 'a@example.test'), ('${B}', 'b@example.test'), ('${GHOST}', null);`;

// ---------- Live: Migration 3 (community), run inside each scenario after the save and profile checks ----------

const FIGHTER = "DDB-CHR-CORE-001", CARD = "DDB-STA-CORE-001";
const fileGhost = (sub, { floor = 3, fighter = FIGHTER, deck = `array['${CARD}', '${CARD}']`, seed = 42 } = {}, claims = { sub }) =>
  as("authenticated", claims, `select public.file_ladder_ghost(${floor}, ${quote(fighter)}, ${deck}, ${seed})`);
const filePulls = (sub, cards) => player(sub, `select public.file_pack_pulls(array[${cards.map(quote).join(", ")}]::text[])`);
const fileKos = (sub, side, kos) => player(sub, `select public.file_rivalry_kos(${quote(side)}, ${kos}) ->> 'counted'`);

/** After A deleted their account: none of A's community rows remain, and B's are untouched. */
function communityLeftWithTheAccount() {
  for (const table of COMMUNITY_TABLES) {
    assert.equal(psql(`select count(*) from public.${table} where user_id = '${A}'`).out, "0", `${table} leaves with the account`);
    assert.notEqual(psql(`select count(*) from public.${table} where user_id = '${B}'`).out, "0", `${table}: nobody else's`);
  }
}

/** Attacks on step 2c; A and B have profiles and saves, GHOST is an anonymous sign-in. Order matters (caps, rate). */
const COMMUNITY_CHECKS = [
  ["community: the public key reads, writes and runs nothing", () => {
    for (const sql of [
      ...COMMUNITY_TABLES.map((table) => `select count(*) from public.${table}`), "select count(*) from public.pack_pulls",
      `select public.file_ladder_ghost(1, '${FIGHTER}', array[]::text[], 1)`, `select public.file_pack_pulls(array['${CARD}'])`,
      "select public.file_rivalry_kos('day-shift', 1)", "select * from public.rivalry_standings()",
      `insert into public.ladder_ghosts (user_id, floor, fighter, deck, run_seed) values ('${A}', 1, '${FIGHTER}', '{}', 1)`,
    ]) assert.match(as("anon", null, sql).error ?? "", /permission denied/, sql);
  }],

  ["community ghosts: filed with the profile's nameplate, read by other players without any user id", () => {
    assert.match(fileGhost(A).out, /^[0-9a-f-]{36}$/);
    assert.equal(player(B, "select handle || '|' || floor || '|' || fighter || '|' || cardinality(deck) || '|' || run_seed from public.ladder_ghosts").out, `José Núñez|3|${FIGHTER}|2|42`, "the current profile name, word-list checked");
    assert.equal(player(B, "select count(*) from (select id, handle, floor, fighter, deck, run_seed from public.ladder_ghosts where floor = 3 order by filed_on desc, id limit 20) as page").out, "1", "the site's own read (app/platform/cloud-community.ts) works");
    for (const sql of ["select user_id from public.ladder_ghosts", "select * from public.ladder_ghosts", "select count(*) from public.ladder_ghosts where user_id is not null"]) {
      assert.match(player(B, sql).error ?? "", /permission denied/, sql);
    }
    assert.match(player(A, `insert into public.ladder_ghosts (user_id, floor, fighter, deck, run_seed) values ('${A}', 1, '${FIGHTER}', '{}', 1)`).error ?? "", /permission denied/);
    assert.match(player(B, "update public.ladder_ghosts set handle = 'Defaced'").error ?? "", /permission denied/);
    assert.match(player(B, "delete from public.ladder_ghosts").error ?? "", /permission denied/);
  }],

  ["community ghosts: one every 30 seconds, shape checked, anonymous sign-ins refused", () => {
    assert.match(fileGhost(A).error ?? "", /paper_fu_ghost_rate_limited/);
    const bad = { "floor 8": { floor: 8 }, "a lowercase fighter": { fighter: "ddb-chr" }, "41 cards": { deck: `array_fill('${CARD}'::text, array[41])` },
      "a card outside the pattern": { deck: "array['<script>']" }, "a null card": { deck: `array['${CARD}', null]` }, "a 2-D deck": { deck: `array[array['${CARD}']]` }, "a negative seed": { seed: -1 } };
    for (const [label, ghost] of Object.entries(bad)) { age(); assert.match(fileGhost(A, ghost).error ?? "", /violates check constraint|paper_fu/, label); }
    assert.match(fileGhost(GHOST, {}, { sub: GHOST, is_anonymous: true }).error ?? "", /paper_fu_community_not_signed_in/);
    assert.equal(as("authenticated", { sub: GHOST, is_anonymous: true }, "select count(*) from public.ladder_ghosts").out, "0", "anonymous sign-ins read nothing");
  }],

  ["community ghosts: at most 50 per player, oldest out, nobody else's touched", () => {
    age();
    assert.match(fileGhost(B, { floor: 5 }).out, /^[0-9a-f-]{36}$/);
    psql(`insert into public.ladder_ghosts (user_id, floor, fighter, deck, run_seed, created_at) select '${A}', 2, '${FIGHTER}', '{}', n, now() - make_interval(days => n) from generate_series(1, 55) as n`);
    age();
    assert.equal(fileGhost(A, { seed: 777 }).error, null);
    assert.equal(psql(`select count(*) from public.ladder_ghosts where user_id = '${A}'`).out, String(COMMUNITY_LIMITS.ghostsPerPlayer));
    assert.equal(psql(`select count(*) from public.ladder_ghosts where user_id = '${A}' and run_seed = 777`).out, "1", "the newest stays");
    assert.equal(psql(`select count(*) from public.ladder_ghosts where user_id = '${B}'`).out, "1");
  }],

  ["community pulls: counted per day and card through the view, capped per call and per day, no user id", () => {
    assert.equal(filePulls(A, [CARD, CARD, FIGHTER]).out, "3");
    assert.equal(player(B, `select pulls from public.pack_pulls where catalog_id = '${CARD}'`).out, "2");
    assert.match(player(B, "select user_id from public.pack_pull_cards").error ?? "", /permission denied/);
    assert.match(player(B, "select id from public.pack_pull_cards").error ?? "", /permission denied/);
    assert.match(player(A, `insert into public.pack_pull_cards (user_id, catalog_id) values ('${A}', '${CARD}')`).error ?? "", /permission denied/);
    assert.match(filePulls(A, Array(16).fill(CARD)).error ?? "", /paper_fu_pulls_invalid/);
    assert.match(filePulls(A, ["not-a-card"]).error ?? "", /violates check constraint/);
    assert.equal(filePulls(A, Array(15).fill(CARD)).out, "15");
    assert.equal(filePulls(A, Array(15).fill(CARD)).out, "15");
    assert.match(filePulls(A, Array(8).fill(CARD)).error ?? "", /paper_fu_pulls_daily_cap/, "3 + 15 + 15 + 8 > 40");
    assert.equal(filePulls(A, Array(7).fill(CARD)).out, "7", "exactly 40 is allowed");
    assert.match(as("authenticated", { sub: GHOST, is_anonymous: true }, `select public.file_pack_pulls(array['${CARD}'])`).error ?? "", /paper_fu_community_not_signed_in/);
    psql(`insert into public.pack_pull_cards (user_id, pulled_on, catalog_id) values ('${B}', current_date - 40, '${CARD}'), ('${B}', current_date - 9, '${FIGHTER}')`);
    assert.equal(player(A, `select count(*) from public.pack_pulls where pulled_on < current_date - 6`).out, "0", "the view shows seven days");
    assert.equal(filePulls(B, [CARD]).out, "1");
    assert.equal(psql(`select count(*) from public.pack_pull_cards where user_id = '${B}'`).out, "2", "rows older than 30 days go");
  }],

  ["community rivalry: one side a season, at most 10 K.O.s a day, others see totals only", () => {
    assert.equal(fileKos(A, "day-shift", 3).out, "3");
    assert.match(fileKos(A, "night-shift", 1).error ?? "", /paper_fu_rivalry_side_locked/);
    assert.equal(fileKos(A, "day-shift", 20).out, "7", "the daily cap counts what fits");
    assert.equal(fileKos(A, "day-shift", 5).out, "0");
    assert.equal(fileKos(B, "night-shift", 2).out, "2");
    for (const kos of [0, -3]) assert.match(fileKos(A, "day-shift", kos).error ?? "", /paper_fu_rivalry_invalid/, String(kos));
    assert.match(fileKos(A, "Day Shift!", 1).error ?? "", /paper_fu_rivalry_invalid/);
    assert.equal(player(B, "select string_agg(side || ':' || players || ':' || kos, ',' order by side) from public.rivalry_standings()").out, "day-shift:1:10,night-shift:1:2");
    assert.equal(player(B, "select string_agg(side, ',') from public.rivalry_contributions").out, "night-shift", "a player reads only their own row");
    assert.match(player(B, "select user_id from public.rivalry_contributions").error ?? "", /permission denied/);
    assert.match(player(A, "update public.rivalry_contributions set kos = 9999").error ?? "", /permission denied/);
    assert.match(player(A, "insert into public.rivalry_contributions (user_id, season, side, kos) values ('" + A + "', 0, 'day-shift', 9999)").error ?? "", /permission denied/);
    assert.match(as("authenticated", { sub: GHOST, is_anonymous: true }, "select * from public.rivalry_standings()").error ?? "", /paper_fu_community_not_signed_in/);
    psql(`update public.rivalry_contributions set day = current_date - 1 where user_id = '${A}'`);
    assert.equal(fileKos(A, "day-shift", 4).out, "4", "a new day, a new allowance");
    assert.equal(psql(`select kos || ':' || kos_today from public.rivalry_contributions where user_id = '${A}'`).out, "14:4");
    assert.equal(psql(`select season from public.rivalry_contributions where user_id = '${A}'`).out, String(rivalrySeasonOf(new Date(psql("select current_date").out + "T12:00:00Z"))), "the site and the database count seasons alike");
  }],

  ["community caps: a request's own time zone (Prefer: timezone) never opens a new day", () => {
    const UTC_TODAY = "(now() at time zone 'utc')::date";
    const pulled = () => Number(psql(`select count(*) from public.pack_pull_cards where user_id = '${B}'`).out);
    const before = pulled();
    for (const zone of ["Pacific/Kiritimati", "Etc/GMT+12", "Pacific/Kiritimati", "Etc/GMT+12"]) {
      player(B, `set local timezone = '${zone}'; select public.file_rivalry_kos('night-shift', 10)`);
      player(B, `set local timezone = '${zone}'; select public.file_pack_pulls(array_fill('${CARD}'::text, array[15]))`);
    }
    assert.equal(psql(`select kos_today || ':' || (day = ${UTC_TODAY}) from public.rivalry_contributions where user_id = '${B}'`).out, "10:true", "ten a UTC day, whatever the zone");
    assert.equal(pulled(), before + 30, "two packs of 15, then the daily cap (40) refuses the rest");
    assert.equal(psql(`select count(*) from public.pack_pull_cards where user_id = '${B}' and pulled_on > ${UTC_TODAY}`).out, "0", "no row filed under a later day");
  }],
  ["community caps: parallel requests from one player cannot slip past a cap (one call at a time per player)", async () => {
    const C = GHOST; // a normal (non-anonymous) sign-in here, with no rows yet
    const pulls = await Promise.all(Array.from({ length: 20 }, () => playerAsync(C, `select public.file_pack_pulls(array_fill('${CARD}'::text, array[15]))`)));
    assert.equal(pulls.filter((answer) => answer.error === null).length, 2, "15 + 15 fit; a third would pass 40");
    assert.equal(psql(`select count(*) from public.pack_pull_cards where user_id = '${C}'`).out, "30");
    const ghosts = await Promise.all(Array.from({ length: 10 }, () => playerAsync(C, `select public.file_ladder_ghost(2, '${FIGHTER}', array['${CARD}'], 5)`)));
    assert.equal(ghosts.filter((answer) => answer.error === null).length, 1, "one ghost every 30 seconds, even all at once");
    assert.equal(psql(`select count(*) from public.ladder_ghosts where user_id = '${C}'`).out, "1");
    const kos = await Promise.all(Array.from({ length: 10 }, () => playerAsync(C, "select public.file_rivalry_kos('day-shift', 3) ->> 'counted'")));
    assert.ok(kos.every((answer) => answer.error === null));
    assert.equal(psql(`select kos_today from public.rivalry_contributions where user_id = '${C}'`).out, "10", "ten a day, even all at once");
  }],
];

// ---------- Live: Migration 4 (hardening), after migration 3's checks ----------
const HARDENING_CHECKS = [
  ["hardening: the fold keys handles and feeds the word lists", () => {
    const named = (sub, name, number) => player(sub, `update public.agent_profiles set display_name = ${quote(name)}, discriminator = ${number} returning discriminator`);
    const root = NAMES.moderation.blockedRoots[0];
    for (const name of [root.split("").join("."), `Ink ${root.replace(/i/g, "1").replace(/o/g, "0")}`, NAMES.moderation.reservedNames[0].split("").join(" ")]) {
      age();
      assert.match(named(A, name, 12).error ?? "", /paper_fu_name_refused/, name);
    }
    age();
    assert.equal(named(A, "Ink Wolf", 555).out, "555");
    age();
    const lookAlike = named(B, "1nk.W0lf", 555);
    assert.equal(lookAlike.error, null);
    assert.notEqual(lookAlike.out, "555", "a look-alike spelling of a taken handle is given another number");
  }],
  ["hardening: a blocked number is never given", () => {
    age();
    const answer = player(A, "update public.agent_profiles set discriminator = 69 returning discriminator");
    assert.equal(answer.error, null);
    assert.notEqual(answer.out, "69");
  }],
  ["hardening: ghost decks are sized and capped per card, and a player keeps a few per floor", () => {
    age();
    assert.match(fileGhost(A, { deck: `array_fill('${CARD}'::text, array[${COMMUNITY_LIMITS.ghostCopiesMax + 1}])` }).error ?? "", /paper_fu_ghost_invalid/);
    age();
    assert.match(fileGhost(A, { deck: "array[]::text[]" }).error ?? "", /paper_fu_ghost_invalid/);
    for (let n = 0; n < COMMUNITY_LIMITS.ghostsPerFloorPerPlayer + 2; n += 1) { age(); assert.equal(fileGhost(A, { floor: 6, seed: 900 + n }).error, null); }
    assert.equal(psql(`select count(*) from public.ladder_ghosts where user_id = '${A}' and floor = 6`).out, String(COMMUNITY_LIMITS.ghostsPerFloorPerPlayer));
    assert.equal(psql(`select max(run_seed) from public.ladder_ghosts where user_id = '${A}' and floor = 6`).out, String(900 + COMMUNITY_LIMITS.ghostsPerFloorPerPlayer + 1), "the newest stay");
  }],
  ["hardening: ghosts show the day filed, never the time", () => {
    assert.match(player(B, "select created_at from public.ladder_ghosts").error ?? "", /permission denied/);
    assert.match(player(B, "select filed_on from public.ladder_ghosts limit 1").out, /^\d{4}-\d{2}-\d{2}$/);
  }],
];

/** The setup SQL and the migrations, in the order the owner runs them. */
const MIGRATIONS = [["setup", SQL], ["migration 2", PROFILE_SQL], ["migration 3", COMMUNITY_SQL], ["migration 4", HARDENING_SQL]];

const SCENARIOS = [
  { name: "automatic grants on, owner without BYPASSRLS", autoGrant: true, ownerBypassesRls: false },
  { name: "automatic grants off, owner with BYPASSRLS", autoGrant: false, ownerBypassesRls: true },
];

for (const scenario of SCENARIOS) test(`live (${scenario.name}): the setup SQL holds against a Supabase-like Postgres`, { skip: target ? false : "set PAPER_FU_TEST_POSTGRES to run against a scratch Postgres" }, async (t) => {
  const reset = () => { psql(`drop database if exists ${DB}`, { database: "postgres" }); for (const role of ROLES) psql(`drop role if exists ${role}`, { database: "postgres" }); };
  reset();
  t.after(reset);
  assert.equal(psql(`create database ${DB}`, { database: "postgres" }).error, null);
  assert.equal(psql(emulation(scenario)).error, null);
  for (let run = 1; run <= 2; run += 1) for (const [label, sql] of MIGRATIONS) assert.equal(psql(sql, { user: "policy_owner" }).error, null, `${label} run ${run} (it must be safe to run again)`);

  await t.test("players create their own rows", () => {
    assert.equal(player(A, `insert into public.player_saves (user_id, save) values ('${A}', ${quote(GOOD)}) returning revision`).out, "1");
    assert.equal(player(B, `insert into public.player_saves (user_id, save) values ('${B}', ${quote(GOOD)}) returning revision`).out, "1");
  });

  await t.test("the public key alone reads, writes and deletes nothing", () => {
    for (const sql of ["select user_id from public.player_saves", `insert into public.player_saves (user_id, save) values ('${A}', ${quote(GOOD)})`, "select public.delete_my_account()"]) {
      assert.match(as("anon", null, sql).error ?? "", /permission denied/, sql);
    }
  });

  await t.test("a signed-in player never reaches another player's row", () => {
    assert.equal(player(A, "select string_agg(user_id::text, ',') from public.player_saves").out, A, "sees only their own row");
    assert.equal(player(A, `update public.player_saves set save = ${quote(GOOD)}, revision = revision + 1 where user_id = '${B}' returning 1`).out, "");
    assert.match(player(A, `insert into public.player_saves (user_id, save) values ('${B}', ${quote(GOOD)}) on conflict (user_id) do update set save = excluded.save`).error, /paper_fu_save_not_yours/);
    assert.match(player(A, `delete from public.player_saves where user_id = '${B}'`).error, /permission denied/);
    age();
    assert.match(player(A, `update public.player_saves set user_id = '${B}' where user_id = '${A}'`).error, /permission denied/, "the owner column is not writable");
    assert.match(player(A, "update public.player_saves set created_at = '2000-01-01'").error, /permission denied/);
    assert.match(player(A, "select public.check_player_save()").error, /permission denied/);
  });

  await t.test("writes move the revision by one, at most once every 5 seconds, and cannot be reset by delete + insert", () => {
    age();
    assert.match(player(A, `update public.player_saves set save = ${quote(GOOD)}, revision = revision + 5 where user_id = '${A}'`).error, /paper_fu_save_conflict/);
    assert.equal(player(A, `update public.player_saves set save = ${quote(GOOD)}, revision = revision + 1 where user_id = '${A}' returning revision`).out, "2");
    assert.match(player(A, `update public.player_saves set save = ${quote(GOOD)}, revision = revision + 1 where user_id = '${A}'`).error, /paper_fu_save_rate_limited/);
    assert.match(player(A, `delete from public.player_saves where user_id = '${A}'`).error, /permission denied/);
  });

  await t.test("malformed and oversized saves are refused", () => {
    const bad = {
      "wrong format": { format: "x", version: 1, keys: {} },
      "an extra field": { format: "paper-fu-profile", version: 1, keys: {}, evil: 1 },
      "a record that is not text": { format: "paper-fu-profile", version: 1, keys: { a: { b: 1 } } },
      "a record name outside the pattern": { format: "paper-fu-profile", version: 1, keys: { __proto__x: "x" } },
      "savedAt that is not text": { format: "paper-fu-profile", version: 1, keys: {}, savedAt: { a: 1 } },
      "stamps that are not an object": { format: "paper-fu-profile", version: 1, keys: {}, stamps: [] },
      "201 records": { format: "paper-fu-profile", version: 1, keys: Object.fromEntries(Array.from({ length: 201 }, (_, index) => [`k${index}`, "v"])) },
      "over 1 MB": { format: "paper-fu-profile", version: 1, keys: { k: "x".repeat(1_100_000) } },
    };
    for (const [label, save] of Object.entries(bad)) {
      age();
      assert.match(player(A, `update public.player_saves set save = ${quote(JSON.stringify(save))}, revision = revision + 1 where user_id = '${A}'`).error ?? "", /paper_fu_save_(invalid|too_large)|player_saves_save_shape/, label);
    }
  });

  await t.test("the site's pre-flight agrees with the database on every edge, and a veteran's client-built save is taken", () => {
    // app/platform/cloud-save-rules.ts must say "refused" exactly when this database refuses (decision 309).
    for (const [label, save] of Object.entries(boundarySaves())) {
      age();
      const answer = player(A, `update public.player_saves set save = ${quote(JSON.stringify(save))}, revision = revision + 1 where user_id = '${A}' returning revision`);
      const problem = cloudSaveProblem(save);
      assert.equal(answer.error === null, problem === null, `${label}: database ${answer.error?.split("\n")[0] ?? "took it"}, pre-flight ${problem?.words ?? "takes it"}`);
      if (/paper_fu_save_too_large/.test(answer.error ?? "")) assert.equal(problem.rule, "size", label);
    }
    const storage = memoryStorage(veteranStorageEntries());
    runSaveMigrations(storage);
    const veteran = mergeSaves(cloudSaveOf(listRecords(storage), readStamps(storage)), null);
    age();
    assert.equal(player(A, `update public.player_saves set save = ${quote(JSON.stringify(veteran))}, revision = revision + 1 where user_id = '${A}' returning (select count(*) from jsonb_object_keys(save -> 'keys'))`).out, String(Object.keys(veteran.keys).length));
    assert.equal(psql(`select octet_length(save::text) from public.player_saves where user_id = '${A}'`).out, String(cloudSaveBytes(veteran)), "the site counts the size exactly as the database does");
    age();
    const old = structuredClone(veteran);
    old.keys["auto-style:c985fe8bbc61c3537c78a92e3be4d320"] = "tempo";
    assert.match(player(A, `update public.player_saves set save = ${quote(JSON.stringify(old))}, revision = revision + 1 where user_id = '${A}'`).error ?? "", /paper_fu_save_invalid/, "the Dec 12 refusal, reproduced");
  });

  await t.test("anonymous sign-ins cannot store saves", () => {
    assert.match(as("authenticated", { sub: GHOST, is_anonymous: true }, `insert into public.player_saves (user_id, save) values ('${GHOST}', ${quote(GOOD)})`).error, /paper_fu_save_not_yours/);
  });

  const profile = (sub, name, number) => player(sub, `insert into public.agent_profiles (user_id, display_name, discriminator, avatar) values ('${sub}', ${quote(name)}, ${number}, 'ink-fist') returning discriminator`);
  const rename = (sub, name) => { age(); return player(sub, `update public.agent_profiles set display_name = ${quote(name)} returning display_name`); };

  await t.test("agent profiles: one per player, handles unique in any letter case, readable by every signed-in player", () => {
    assert.equal(profile(A, "Laminated Tiger", 4821).out, "4821");
    const second = profile(B, "laminated tiger", 4821);
    assert.equal(second.error, null);
    assert.notEqual(second.out, "4821", "a taken handle is given a free number");
    assert.ok(Number(second.out) >= 1 && Number(second.out) <= 9999 && ![69, 420, 1488, 6969, 8008].includes(Number(second.out)));
    assert.equal(player(B, "select display_name || '#' || discriminator from public.agent_profiles where name_key = 'laminatedtiger' and discriminator = 4821").out, "Laminated Tiger#4821", "friend search reads other handles");
    for (const sql of ["select user_id from public.agent_profiles", "select * from public.agent_profiles", "select updated_at from public.agent_profiles", `select 1 from public.agent_profiles where user_id = '${A}'`]) {
      assert.match(player(B, sql).error ?? "", /permission denied/, `no account id or times for other players: ${sql}`);
    }
    assert.match(profile(A, "Second Profile", 1).error ?? "", /duplicate key|agent_profiles_pkey/, "one profile per sign-in");
  });

  await t.test("agent profiles: only the owner writes; the public key and anonymous sign-ins read nothing; no e-mail reachable", () => {
    assert.match(as("anon", null, "select display_name from public.agent_profiles").error ?? "", /permission denied/);
    assert.equal(as("authenticated", { sub: GHOST, is_anonymous: true }, "select count(*) from public.agent_profiles").out, "0");
    assert.match(as("authenticated", { sub: GHOST, is_anonymous: true }, `insert into public.agent_profiles (user_id, display_name, discriminator) values ('${GHOST}', 'Ghost Agent', 7)`).error ?? "", /paper_fu_profile_not_yours/);
    assert.match(player(A, `insert into public.agent_profiles (user_id, display_name, discriminator) values ('${GHOST}', 'Impostor Tiger', 7)`).error ?? "", /paper_fu_profile_not_yours|row-level security/);
    age();
    assert.equal(player(A, `update public.agent_profiles set display_name = 'Hijacked Name' where name_key = 'laminated tiger' and discriminator <> 4821 returning 1`).out, "", "another player's profile is out of reach");
    assert.match(player(A, `update public.agent_profiles set user_id = '${B}' where user_id = '${A}'`).error ?? "", /permission denied/);
    assert.match(player(A, "update public.agent_profiles set created_at = '2000-01-01'").error ?? "", /permission denied/);
    assert.match(player(A, `delete from public.agent_profiles where user_id = '${A}'`).error ?? "", /permission denied/);
    assert.match(player(A, "select email from auth.users").error ?? "", /permission denied/);
    assert.equal(psql("select count(*) from information_schema.columns where table_name = 'agent_profiles' and column_name ilike '%mail%'").out, "0");
  });

  await t.test("agent profiles: refused names never land, accents are welcome, one change every 5 seconds", () => {
    for (const name of ["Super Admin", "Tiger 1488", "Fuck Ninja", "Ninja--Tiger", "<b>Tiger</b>", "Ti", "Paper-Fu Agent", "Moderator"]) {
      assert.match(rename(A, name).error ?? "", /paper_fu_name_refused|agent_profiles_shape/, name);
    }
    assert.equal(rename(A, "José Núñez").out, "José Núñez");
    assert.match(player(A, "update public.agent_profiles set display_name = 'Stapled Lotus'").error ?? "", /paper_fu_profile_rate_limited/);
  });

  for (const [name, check] of COMMUNITY_CHECKS) await t.test(name, check);
  for (const [name, check] of HARDENING_CHECKS) await t.test(name, check);

  await t.test("delete_my_account deletes the caller's save and sign-in, and nobody else's", () => {
    assert.equal(player(A, "select public.delete_my_account()").error, null);
    assert.equal(psql("select string_agg(user_id::text, ',') from public.agent_profiles").out, B, "the profile leaves with the account");
    assert.equal(psql("select string_agg(user_id::text, ',') from public.player_saves").out, B);
    assert.equal(psql(`select count(*) from auth.users where id = '${A}'`).out, "0");
    assert.equal(psql(`select count(*) from auth.users where id = '${B}'`).out, "1");
    communityLeftWithTheAccount();
    assert.match(as("authenticated", {}, "select public.delete_my_account()").error, /not signed in/, "a token without a player id deletes nothing");
  });
});

test("migration 4: its word lists are the site's own (content/agent-names.json), and it keeps the rules it names", () => {
  const listOf = (name) => {
    const body = HARDENING_SQL.match(new RegExp(`${name} text\\[\\] := array\\[([^\\]]*)\\];`))[1];
    return [...body.matchAll(/'((?:[^']|'')*)'/g)].map((match) => match[1].replace(/''/g, "'"));
  };
  const lists = { blocked_words: "blockedWords", blocked_roots: "blockedRoots", blocked_numbers: "blockedNumbers", reserved_words: "reservedWords", reserved_roots: "reservedRoots", reserved_names: "reservedNames" };
  for (const [sqlName, contentName] of Object.entries(lists)) assert.deepEqual(listOf(sqlName), NAMES.moderation[contentName], sqlName);
  for (const fn of HARDENING_SQL.match(/create or replace function[\s\S]*?\$\$;/g)) assert.match(fn, /set search_path = ''/, fn.slice(0, 60));
  assert.match(HARDENING_SQL, new RegExp(`cardinality\\(ghost_deck\\) < ${COMMUNITY_LIMITS.ghostDeckMin} `));
  assert.match(HARDENING_SQL, new RegExp(`having count\\(\\*\\) > ${COMMUNITY_LIMITS.ghostCopiesMax}\\)`));
  assert.match(HARDENING_SQL, new RegExp(`mine\\.floor = ghost_floor\\n\\s+order by mine\\.created_at desc, mine\\.id offset ${COMMUNITY_LIMITS.ghostsPerFloorPerPlayer}\\)`));
  assert.match(HARDENING_SQL, /check \(discriminator <> all \(array\[69, 420, 1488, 8008, 6969\]\)\)/);
  assert.deepEqual(HARDENING_SQL.match(/\bgrant\b[^;]*\bto\s+anon\b/g) ?? [], [], "nothing to anon");
  assert.ok(doc.includes("docs/supabase-migration-4.sql"), "the setup guide points to it");
});
