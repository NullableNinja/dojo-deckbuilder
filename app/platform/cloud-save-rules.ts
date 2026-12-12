// The rules a cloud save must meet: the same ones the database checks on every write (docs/supabase-setup.md, the
// `player_saves_save_shape` constraint and `check_player_save`). The site checks a save against them before it is
// sent, so it never uploads a save the database would refuse, and when one is refused it can say why in plain words.
//
// tests/platform/cloud-save-rules.test.mjs reads the SQL and fails when a number, the record-name pattern or the field list
// here differs from the database's. Change both together; the database stays the authority.
//
// Rules about the row rather than the save (whose row it is, one write every 5 seconds, the revision moving forward
// by exactly one) are the sync's job: app/platform/cloud-supabase.ts always writes the signed-in player's row at the revision
// it read plus one, and maps those refusals to "signed-out", "rate-limited" and "conflict".

export const CLOUD_SAVE_FORMAT = "paper-fu-profile";
export const CLOUD_SAVE_VERSION = 1;
/** The only top-level fields a cloud save may have. */
export const CLOUD_SAVE_FIELDS: readonly string[] = ["format", "version", "savedAt", "keys", "stamps"];
/** The largest save, in bytes of the database's own text for it (`octet_length(save::text)`). */
export const CLOUD_SAVE_MAX_BYTES = 1_000_000;
export const CLOUD_SAVE_MAX_RECORDS = 200;
export const CLOUD_SAVE_MAX_STAMPS = 200;
/** A record name the database accepts: lower-case letters, digits, dot, underscore and dash; no colon. */
export const CLOUD_RECORD_NAME = /^[a-z0-9][a-z0-9._-]{0,79}$/;
/** The database's least gap between two writes of one row. */
export const CLOUD_WRITE_GAP_SECONDS = 5;

/** What a save breaks: `size` is reported as "too large", every other rule as "refused". */
type CloudSaveRule = "shape" | "fields" | "records" | "record-name" | "record-text" | "stamps" | "stamp-text" | "size";
type CloudSaveProblem = { rule: CloudSaveRule; words: string };

const encoder = new TextEncoder();
const utf8 = (text: string) => encoder.encode(text).length;

/**
 * The size the database measures: its text for a jsonb value puts a space after every `:` and `,`, and counts bytes,
 * so a save with accented names or emoji is larger than its JavaScript length.
 */
export function cloudSaveBytes(value: unknown): number {
  if (value === null || typeof value !== "object") return utf8(JSON.stringify(value) ?? "null");
  if (Array.isArray(value)) return 2 + value.reduce<number>((sum, item) => sum + cloudSaveBytes(item), 0) + Math.max(0, value.length - 1) * 2;
  const entries = Object.entries(value).filter(([, item]) => item !== undefined);
  return 2 + entries.reduce((sum, [key, item]) => sum + utf8(JSON.stringify(key)) + 2 + cloudSaveBytes(item), 0) + Math.max(0, entries.length - 1) * 2;
}

/** Text the database can store: no NUL character and no half of a surrogate pair (it refuses both in jsonb). */
function storableText(text: string) {
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (code === 0) return false;
    if (code >= 0xdc00 && code <= 0xdfff) return false; // a low half with no high half before it
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = text.charCodeAt(index + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false;
      index += 1;
    }
  }
  return true;
}
const isPlainObject = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const shown = (name: string) => (name.length > 48 ? `${name.slice(0, 45)}...` : name);
const megabytes = (bytes: number) => `${(bytes / 1_000_000).toFixed(bytes < 10_000_000 ? 2 : 1)} MB`;

/** The first rule this save breaks, in plain words, or null when the database will take it. Size is checked before
    shape, in the database's own order. */
export function cloudSaveProblem(value: unknown): CloudSaveProblem | null {
  const bytes = cloudSaveBytes(value);
  if (bytes > CLOUD_SAVE_MAX_BYTES) return { rule: "size", words: `The save is ${megabytes(bytes)}; the cloud keeps at most ${megabytes(CLOUD_SAVE_MAX_BYTES)}.` };
  const save = value as Record<string, unknown>;
  if (!isPlainObject(save) || save.format !== CLOUD_SAVE_FORMAT || save.version !== CLOUD_SAVE_VERSION || !isPlainObject(save.keys)
    || ("savedAt" in save && (typeof save.savedAt !== "string" || !storableText(save.savedAt))) || ("stamps" in save && !isPlainObject(save.stamps))) {
    return { rule: "shape", words: "The save is not in the shape the cloud keeps (format, version, records and change times)." };
  }
  const extra = Object.keys(save).filter((field) => !CLOUD_SAVE_FIELDS.includes(field));
  if (extra.length) return { rule: "fields", words: `The save carries a part the cloud does not keep (${extra.map(shown).join(", ")}).` };
  const keys = save.keys;
  const names = Object.keys(keys);
  if (names.length > CLOUD_SAVE_MAX_RECORDS) return { rule: "records", words: `The save has ${names.length} records; the cloud keeps at most ${CLOUD_SAVE_MAX_RECORDS}.` };
  const badName = names.find((name) => !CLOUD_RECORD_NAME.test(name));
  if (badName !== undefined) return { rule: "record-name", words: `The record "${shown(badName)}" has a name the cloud does not accept.` };
  const badText = names.find((name) => typeof keys[name] !== "string" || !storableText(keys[name] as string));
  if (badText !== undefined) return { rule: "record-text", words: `The record "${shown(badText)}" is not plain text the cloud can keep.` };
  const stamps = isPlainObject(save.stamps) ? save.stamps : {};
  const stampNames = Object.keys(stamps);
  if (stampNames.length > CLOUD_SAVE_MAX_STAMPS) return { rule: "stamps", words: `The save has ${stampNames.length} change times; the cloud keeps at most ${CLOUD_SAVE_MAX_STAMPS}.` };
  const badStamp = stampNames.find((name) => typeof stamps[name] !== "string" || !storableText(stamps[name] as string) || !storableText(name));
  if (badStamp !== undefined) return { rule: "stamp-text", words: `The change time of "${shown(badStamp)}" is not plain text.` };
  return null;
}
