// The live SQL checks' scratch database (tests/platform/supabase-policies.test.mjs): a psql connection to a superuser on
// a scratch cluster (PAPER_FU_TEST_POSTGRES), made to look like Supabase, and the ways a test acts in it.
import { execFile, execFileSync } from "node:child_process";

export const target = process.env.PAPER_FU_TEST_POSTGRES;
export const DB = "paper_fu_policy_check";
export const A = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", B = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb", GHOST = "cccccccc-cccc-cccc-cccc-cccccccccccc";
export const GOOD = JSON.stringify({ format: "paper-fu-profile", version: 1, savedAt: "2026-12-11T00:00:00Z", keys: { "paper-fu-career-v1": "{}" }, stamps: {} });
export const ROLES = ["authenticator", "policy_owner", "anon", "authenticated", "service_role"];

export function psql(sql, { database = DB, user } = {}) {
  const conninfo = `${target} dbname=${database}${user ? ` user=${user}` : ""}`;
  try {
    return { out: execFileSync("psql", [conninfo, "-qAtX", "-v", "ON_ERROR_STOP=1"], { input: `${sql.trim().replace(/;$/, "")};\n`, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim(), error: null };
  } catch (error) {
    return { out: "", error: String(error.stderr || error.message) };
  }
}
export const quote = (text) => `'${text.replace(/'/g, "''")}'`;
/** Like `player`, but asynchronous, so many requests from one player really run at the same time. */
export function playerAsync(sub, sql) {
  const set = `set local "request.jwt.claims" = ${quote(JSON.stringify({ role: "authenticated", sub }))};`;
  const input = `begin; set local role authenticated; ${set} ${sql}; commit;\n`;
  return new Promise((resolve) => {
    const child = execFile("psql", [`${target} dbname=${DB} user=authenticator`, "-qAtX", "-v", "ON_ERROR_STOP=1"], { encoding: "utf8" }, (error, stdout, stderr) => resolve({ out: stdout.trim(), error: error ? String(stderr || error.message) : null }));
    child.stdin.end(input);
  });
}
/** Run `sql` the way the Data API does for a request: as the role, with the token's claims set for the transaction. */
export function as(role, claims, sql) {
  const set = claims ? `set local "request.jwt.claims" = ${quote(JSON.stringify({ role, ...claims }))};` : "";
  return psql(`begin; set local role ${role}; ${set} ${sql}; commit;`, { user: "authenticator" });
}
export const player = (sub, sql) => as("authenticated", { sub }, sql);
/** As the database owner, with triggers off: put a row's last write in the past so the next one is not rate limited. */
export const age = () => psql("set session_replication_role = replica; update public.player_saves set updated_at = now() - interval '1 minute'; update public.agent_profiles set updated_at = now() - interval '1 minute'; update public.ladder_ghosts set created_at = created_at - interval '1 minute';");

/**
 * A scratch database made to look like Supabase. `autoGrant`: new tables and functions are granted to the API roles
 * automatically (Supabase's long-standing default; newer projects can turn it off). `ownerBypassesRls`: the role that
 * runs the setup SQL has BYPASSRLS, as Supabase's own "postgres" role does.
 */
export const emulation = ({ autoGrant, ownerBypassesRls }) => `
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
