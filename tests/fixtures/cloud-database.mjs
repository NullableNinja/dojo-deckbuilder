// The cloud database's save checks, read straight from the setup SQL in docs/supabase-setup.md (the
// `player_saves_save_shape` constraint and `check_player_save`), for tests that need "what would the database say".
// Written apart from app/platform/cloud-save-rules.ts on purpose: the numbers, the record-name pattern and the field list are
// taken from the SQL text here, and the size is the length of the text Postgres prints for a jsonb value, so a test
// that compares the two catches a drift on either side.
import { readFileSync } from "node:fs";

const doc = readFileSync(new URL("../../docs/supabase-setup.md", import.meta.url), "utf8");
export const SETUP_SQL = doc.match(/```sql\n([\s\S]*?)```/)[1];
export const SHAPE_CONSTRAINT = SETUP_SQL.match(/add constraint player_saves_save_shape check \(([\s\S]*?)\n\);/)[1];
export const CHECK_FUNCTION = SETUP_SQL.match(/function public\.check_player_save\(\)[\s\S]*?end \$\$;/)[0];
/** The trigger's shape condition, one clause per line (`if ... then raise paper_fu_save_invalid`). */
export const SHAPE_CLAUSES = CHECK_FUNCTION.match(/end if;\s*if (jsonb_typeof\(new\.save\)[\s\S]*?)\n\s*then\s*raise exception 'paper_fu_save_invalid'/)[1]
  .split(/\n\s*or /).map((clause) => clause.trim().replace(/\s+/g, " "));

const one = (pattern, text = CHECK_FUNCTION) => { const match = text.match(pattern); if (!match) throw new Error(`not in the setup SQL: ${pattern}`); return match[1]; };
export const DB = {
  maxBytes: Number(one(/if octet_length\(new\.save::text\) > (\d+) then\s*raise exception 'paper_fu_save_too_large'/)),
  constraintMaxBytes: Number(one(/octet_length\(save::text\) <= (\d+)/, SHAPE_CONSTRAINT)),
  format: one(/new\.save ->> 'format' is distinct from '([^']+)'/),
  constraintFormat: one(/save ->> 'format' = '([^']+)'/, SHAPE_CONSTRAINT),
  version: Number(one(/new\.save -> 'version' is distinct from '(\d+)'::jsonb/)),
  fields: one(/field not in \(([^)]*)\)/).split(",").map((field) => field.trim().replace(/^'|'$/g, "")),
  maxRecords: Number(one(/\(select count\(\*\) from jsonb_object_keys\(new\.save -> 'keys'\)\) > (\d+)/)),
  recordName: new RegExp(one(/rec\.key !~ '([^']+)'/)),
  maxStamps: Number(one(/\(select count\(\*\) from jsonb_object_keys\(coalesce\(new\.save -> 'stamps', '\{\}'::jsonb\)\)\) > (\d+)/)),
  writeGapSeconds: Number(one(/old\.updated_at > now\(\) - interval '(\d+) seconds'/)),
};

/** The text Postgres prints for a jsonb value (`save::text`): a space after every `:` and `,`. */
export function jsonbText(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(jsonbText).join(", ")}]`;
  return `{${Object.entries(value).filter(([, item]) => item !== undefined).map(([key, item]) => `${JSON.stringify(key)}: ${jsonbText(item)}`).join(", ")}}`;
}

const plainObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const storable = (text) => !text.includes("\u0000") && text === Buffer.from(text, "utf8").toString("utf8");

/** What the database answers to this save on a write: null (taken), or the error it raises. Owner, rate and revision aside. */
export function databaseRefusal(save) {
  if (typeof save === "object" && save !== null) {
    const strings = [];
    const walk = (value) => { if (typeof value === "string") strings.push(value); else if (value && typeof value === "object") for (const [key, item] of Object.entries(value)) { strings.push(key); walk(item); } };
    walk(save);
    if (!strings.every(storable)) return "invalid input syntax for type json"; // Postgres refuses NUL and broken surrogates before any check
  }
  if (Buffer.byteLength(jsonbText(save), "utf8") > DB.maxBytes) return "paper_fu_save_too_large";
  if (!plainObject(save) || save.format !== DB.format || save.version !== DB.version || !plainObject(save.keys)
    || ("savedAt" in save && typeof save.savedAt !== "string") || ("stamps" in save && !plainObject(save.stamps))
    || Object.keys(save).some((field) => !DB.fields.includes(field))
    || Object.keys(save.keys).length > DB.maxRecords
    || Object.entries(save.keys).some(([name, value]) => typeof value !== "string" || !DB.recordName.test(name))
    || Object.keys(save.stamps ?? {}).length > DB.maxStamps
    || Object.values(save.stamps ?? {}).some((value) => typeof value !== "string")) return "paper_fu_save_invalid";
  return null;
}

/** Saves at every edge of every rule, each with the answer the database gives. */
export function boundarySaves() {
  const base = (extra = {}) => ({ format: "paper-fu-profile", version: 1, savedAt: "2026-12-12T06:04:00.000Z", keys: { "paper-fu-career-v1": "{}" }, stamps: {}, ...extra });
  const records = (count) => Object.fromEntries(Array.from({ length: count }, (_, index) => [`record-${index}`, "x"]));
  const stamps = (count) => Object.fromEntries(Array.from({ length: count }, (_, index) => [`record-${index}`, "2026-12-12T00:00:00.000Z"]));
  // The largest save, to the byte: grow one record until the database's text is exactly at the limit.
  const sized = (bytes, letter = "x") => {
    const save = base({ keys: { "paper-fu-career-v1": "" } });
    const room = bytes - Buffer.byteLength(jsonbText(save), "utf8");
    save.keys["paper-fu-career-v1"] = letter.repeat(Math.floor(room / Buffer.byteLength(letter))) + "x".repeat(room % Buffer.byteLength(letter));
    return save;
  };
  return {
    "a plain save": base(),
    "no stamps or savedAt at all": { format: "paper-fu-profile", version: 1, keys: {} },
    "200 records": base({ keys: records(200) }),
    "201 records": base({ keys: records(201) }),
    "200 change times": base({ stamps: stamps(200) }),
    "201 change times": base({ stamps: stamps(201) }),
    "exactly 1,000,000 bytes": sized(1_000_000),
    "1,000,001 bytes": sized(1_000_001),
    "1,000,000 bytes of accented text": sized(1_000_000, "é"),
    "1,000,001 bytes of accented text (under a million characters)": sized(1_000_001, "é"),
    "an 80-character record name": base({ keys: { [`a${"b".repeat(79)}`]: "x" } }),
    "an 81-character record name": base({ keys: { [`a${"b".repeat(80)}`]: "x" } }),
    "a colon in a record name (the Dec 12 auto-style record)": base({ keys: { "auto-style:c985fe8bbc61c3537c78a92e3be4d320": "tempo" } }),
    "the renamed auto-style record": base({ keys: { "auto-style.c985fe8bbc61c3537c78a92e3be4d320": "tempo" } }),
    "an upper-case record name": base({ keys: { "Paper-fu-theme": "dark" } }),
    "a record name starting with a dot": base({ keys: { ".hidden": "x" } }),
    "a record name starting with a dash": base({ keys: { "-x": "x" } }),
    "an empty record name": base({ keys: { "": "x" } }),
    "a record that is not text": base({ keys: { "paper-fu-theme": 1 } }),
    "a change time that is not text": base({ stamps: { "paper-fu-theme": 5 } }),
    "an extra field": base({ evil: 1 }),
    "wrong format": base({ format: "paper-fu" }),
    "version 2": base({ version: 2 }),
    "records as a list": base({ keys: [] }),
    "change times as a list": base({ stamps: [] }),
    "savedAt that is not text": base({ savedAt: 5 }),
    "a NUL character in a record": base({ keys: { "paper-fu-theme": "da\u0000rk" } }),
    "emoji in a record": base({ keys: { "paper-fu-user-profile-v1": JSON.stringify({ name: "Agent 🥋 Ninja" }) } }),
  };
}
