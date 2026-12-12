// The database protections in docs/supabase-setup.md (step 2): nobody can read or write another player's save with
// the public key, the save's shape and size are checked, and "Delete my account" only ever deletes the caller.
// Migration 2 (step 2b, agent profiles): signed-in players read every handle, only the owner writes theirs, handles
// stay unique, refused names never land, no e-mail anywhere, and the profile leaves with the account.
//
// The static checks always run. The live checks run the setup SQL against a throwaway Postgres made to look like
// Supabase (API roles, auth.users, auth.uid(), auth.jwt(); automatic grants on and off) and attack it, when
// PAPER_FU_TEST_POSTGRES names a psql connection to a superuser on a scratch cluster, for example:
//   PAPER_FU_TEST_POSTGRES="host=/tmp/pg port=5499 user=postgres" npm test
// It creates and drops the database paper_fu_policy_check and the roles anon, authenticated, service_role,
// authenticator and policy_owner: never point it at a real project.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { cloudSaveBytes, cloudSaveProblem } from "../../app/platform/cloud-save-rules.ts";
import { cloudSaveOf, mergeSaves } from "../../app/platform/cloud-sync.ts";
import { listRecords, readStamps, runSaveMigrations } from "../../app/platform/save-store.ts";
import { boundarySaves } from "../fixtures/cloud-database.mjs";
import { memoryStorage, veteranStorageEntries } from "../fixtures/veteran-device.mjs";

const doc = readFileSync(new URL("../../docs/supabase-setup.md", import.meta.url), "utf8");
const SQL = doc.match(/```sql\n([\s\S]*?)```/)[1];
const statements = (pattern) => SQL.split(";").filter((statement) => pattern.test(statement));
const PROFILE_SQL = doc.match(/```sql\n(-- Migration 2 \(agent profiles\)[\s\S]*?)```/)[1];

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
  assert.equal(policies.length, 3);
  for (const policy of policies.filter((entry) => !/for select/.test(entry))) assert.match(policy, /\(select auth\.uid\(\)\) = user_id/, policy);
  assert.match(policies.find((entry) => /for select/.test(entry)), /is_anonymous/, "anonymous sign-ins read nothing");
  for (const fn of PROFILE_SQL.match(/create or replace function[\s\S]*?\$\$;/g)) assert.match(fn, /set search_path = ''/);
  assert.match(PROFILE_SQL, /revoke all on function public\.check_agent_profile\(\) from public, anon, authenticated;/);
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
/** Run `sql` the way the Data API does for a request: as the role, with the token's claims set for the transaction. */
function as(role, claims, sql) {
  const set = claims ? `set local "request.jwt.claims" = ${quote(JSON.stringify({ role, ...claims }))};` : "";
  return psql(`begin; set local role ${role}; ${set} ${sql}; commit;`, { user: "authenticator" });
}
const player = (sub, sql) => as("authenticated", { sub }, sql);
/** As the database owner, with triggers off: put a row's last write in the past so the next one is not rate limited. */
const age = () => psql("set session_replication_role = replica; update public.player_saves set updated_at = now() - interval '1 minute'; update public.agent_profiles set updated_at = now() - interval '1 minute';");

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
${autoGrant ? `alter default privileges for role policy_owner in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges for role policy_owner in schema public grant all on functions to anon, authenticated, service_role;` : `alter default privileges for role policy_owner in schema public revoke execute on functions from public;`}
insert into auth.users values ('${A}', 'a@example.test'), ('${B}', 'b@example.test'), ('${GHOST}', null);`;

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
  for (let run = 0; run < 2; run += 1) {
    assert.equal(psql(SQL, { user: "policy_owner" }).error, null, `setup run ${run + 1} (it must be safe to run again)`);
    assert.equal(psql(PROFILE_SQL, { user: "policy_owner" }).error, null, `migration 2 run ${run + 1} (it must be safe to run again)`);
  }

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
  const rename = (sub, name) => { age(); return player(sub, `update public.agent_profiles set display_name = ${quote(name)} where user_id = '${sub}' returning display_name`); };

  await t.test("agent profiles: one per player, handles unique in any letter case, readable by every signed-in player", () => {
    assert.equal(profile(A, "Laminated Tiger", 4821).out, "4821");
    const second = profile(B, "laminated tiger", 4821);
    assert.equal(second.error, null);
    assert.notEqual(second.out, "4821", "a taken handle is given a free number");
    assert.ok(Number(second.out) >= 1 && Number(second.out) <= 9999 && ![69, 420, 1488, 6969, 8008].includes(Number(second.out)));
    assert.equal(player(B, `select display_name || '#' || discriminator from public.agent_profiles where user_id = '${A}'`).out, "Laminated Tiger#4821", "friend search reads other handles");
    assert.match(profile(A, "Second Profile", 1).error ?? "", /duplicate key|agent_profiles_pkey/, "one profile per sign-in");
  });

  await t.test("agent profiles: only the owner writes; the public key and anonymous sign-ins read nothing; no e-mail reachable", () => {
    assert.match(as("anon", null, "select display_name from public.agent_profiles").error ?? "", /permission denied/);
    assert.equal(as("authenticated", { sub: GHOST, is_anonymous: true }, "select count(*) from public.agent_profiles").out, "0");
    assert.match(as("authenticated", { sub: GHOST, is_anonymous: true }, `insert into public.agent_profiles (user_id, display_name, discriminator) values ('${GHOST}', 'Ghost Agent', 7)`).error ?? "", /paper_fu_profile_not_yours/);
    assert.match(player(A, `insert into public.agent_profiles (user_id, display_name, discriminator) values ('${GHOST}', 'Impostor Tiger', 7)`).error ?? "", /paper_fu_profile_not_yours|row-level security/);
    age();
    assert.equal(player(A, `update public.agent_profiles set display_name = 'Hijacked Name' where user_id = '${B}' returning 1`).out, "", "another player's profile is out of reach");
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

  await t.test("delete_my_account deletes the caller's save and sign-in, and nobody else's", () => {
    assert.equal(player(A, "select public.delete_my_account()").error, null);
    assert.equal(psql("select string_agg(user_id::text, ',') from public.agent_profiles").out, B, "the profile leaves with the account");
    assert.equal(psql("select string_agg(user_id::text, ',') from public.player_saves").out, B);
    assert.equal(psql(`select count(*) from auth.users where id = '${A}'`).out, "0");
    assert.equal(psql(`select count(*) from auth.users where id = '${B}'`).out, "1");
    assert.match(as("authenticated", {}, "select public.delete_my_account()").error, /not signed in/, "a token without a player id deletes nothing");
  });
});
