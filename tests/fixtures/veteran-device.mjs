// A veteran's phone, as the owner's was on Dec 12 (Level 12 career, signed in, an uploaded picture, Auto and Ladder
// play): every record the save manifest lists holds a realistic amount of text, the career is large, the uploaded
// picture is at the upload cap (in its own record, paper-fu-picture-v1), and Auto has kept a style under the
// pre-Dec-12 name `auto-style:<profile>`. Built with the real modules, so a record added to app/platform/save-manifest.ts is filled too.
import { crc32, economy } from "../../app/career/career.ts";
import { UPLOAD_LIMIT } from "../../app/platform/avatar-picture.ts";
import { autoStyleRecord, legacyAutoStyleRecord, SAVE_RECORDS } from "../../app/platform/save-manifest.ts";
import { saveKey } from "../../app/platform/save-store.ts";
import { cleanPicture, PICTURE_RECORD } from "../../app/platform/picture-store.ts";

export const PROFILE_ID = "c985fe8bbc61c3537c78a92e3be4d320";
const AT = "2026-12-12T06:04:00.000Z";

/** A random-looking base64 picture of exactly `length` characters (an upload is a data: URI, base64 of WebP bytes). */
export function uploadedPicture(length = UPLOAD_LIMIT - 1) {
  const head = "data:image/webp;base64,";
  let seed = 12345, body = "";
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  while (body.length < length - head.length) { seed = (seed * 1103515245 + 12345) >>> 0; body += alphabet[seed % 64]; }
  return head + body;
}

/** A Level 12 career with a long history: hundreds of receipts, packs, card stamps and cards. */
export function veteranCareer() {
  const base = economy.newCareer({ profileId: PROFILE_ID, createdAt: "2026-11-20T00:00:00Z", rngSeed: 77 });
  const cards = Array.from({ length: 420 }, (_, index) => `DDB-SP-${String(index).padStart(4, "0")}`);
  const state = {
    ...base,
    merit: 48_000,
    opened: [...new Set([...base.opened, ...cards])],
    foils: cards.slice(0, 60),
    usage: Object.fromEntries(cards.slice(0, 300).map((card, index) => [card, { plays: 40 + index, wins: 20 + (index % 17) }])),
    packHistory: Array.from({ length: 160 }, (_, index) => ({ serial: index + 1, series: `series-${index % 9}`, cards: cards.slice(index % 400, (index % 400) + 5), at: AT })),
    receipts: Array.from({ length: 200 }, (_, index) => ({ matchId: `m-${index}-${PROFILE_ID.slice(0, 8)}`, mode: index % 3 ? "ladder" : "quick-duel", result: index % 4 ? "win" : "loss", merit: 120, tickets: 1, stubs: 2, at: AT, control: index % 2 ? "auto" : "person" })),
    stats: { wins: 310, losses: 92, byMode: { ladder: { wins: 180, losses: 40 }, "quick-duel": { wins: 130, losses: 52 } } },
    modesUsed: ["quick-duel", "ladder", "story", "forge", "kata", "field-test"],
  };
  return JSON.stringify({ checksum: crc32(JSON.stringify(state)), data: state });
}

/**
 * Records whose own reader runs when a save is loaded (app/platform/record-screen.ts keeps aside what it can't read), so they
 * hold a value that reader reads rather than filler: the Forge binder (its reader loads with every save load) and a
 * Pass-and-Play friendly in progress (a long tape of decisions, as a heavy record is).
 */
const READ_ON_LOAD = {
  "paper-fu-forge-v3": () => JSON.stringify({ v: 3, nextSerial: 1, designs: [], five: [], fiveOn: true, menuRevision: "veteran-device" }),
  "paper-fu-hotseat-v1": () => JSON.stringify({
    meta: { id: "friendly-veteran", kind: "hotseat", names: ["Morgan", "Jules"], orders: ["ask", "ask"] },
    saved: { format: 2, setup: { mode: "quick-duel", seed: 7, rulesVersion: "v2.3-r5", fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-012"], humanSeats: [0, 1], event: { kind: "hotseat", id: "friendly-veteran" } },
      decisions: Array.from({ length: 900 }, (_, index) => ({ seat: index % 2, kind: "action", index: index % 7 })) },
    viewSeat: 0,
  }),
};

const filler = (name, size) => JSON.stringify({ record: name, entries: Array.from({ length: Math.ceil(size / 40) }, (_, index) => `${name.slice(0, 12)}-${index}-${"z".repeat(16)}`) });

/** The veteran's records, by storage key: every local record in the manifest, plus Auto's style under its old name. */
export function veteranStorageEntries({ picture = uploadedPicture() } = {}) {
  const entries = {};
  for (const spec of SAVE_RECORDS) {
    // The device is from before account slots (app/platform/account-slots.ts): it has no slot records yet.
    if (spec.area !== "local" || spec.family || ["save-format", "save-stamps", "save-prints", "paper-fu-slots-v1"].includes(spec.name)) continue;
    entries[saveKey(spec.name)] = READ_ON_LOAD[spec.name]?.() ?? filler(spec.name, spec.heavy ? 40_000 : 3_000);
  }
  entries[saveKey("paper-fu-career-v1")] = veteranCareer();
  entries[saveKey("paper-fu-user-profile-v1")] = JSON.stringify({ name: "Laminated Tiger", avatar: "ink-fist", title: "founder" });
  // The uploaded picture in its own account-only record (app/platform/picture-store.ts, decision 302), as cleanPicture keeps it.
  entries[saveKey(PICTURE_RECORD)] = JSON.stringify(cleanPicture({ source: "upload", upload: picture }));
  entries[saveKey("paper-fu-theme")] = "dark";
  entries[saveKey("auto-speed")] = "2";
  entries[saveKey(legacyAutoStyleRecord(PROFILE_ID))] = "tempo";
  entries[saveKey(legacyAutoStyleRecord(""))] = "balanced";
  entries[saveKey("cloud-session-v1")] = JSON.stringify({ accessToken: "secret", refreshToken: "secret" });
  // Every synced record was changed on this device at some point.
  const stamps = Object.fromEntries(Object.keys(entries).map((key) => [key.slice(saveKey("").length), AT]));
  entries[saveKey("save-stamps")] = JSON.stringify(stamps);
  return entries;
}

export const NEW_STYLE_RECORD = autoStyleRecord(PROFILE_ID);

/** A Storage-like store over a Map (what app/platform/save-store.ts and the Auto controls read and write). */
export function memoryStorage(entries = {}) {
  const map = new Map(Object.entries(entries));
  return {
    map,
    get length() { return map.size; },
    key: (index) => [...map.keys()][index] ?? null,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)); },
    removeItem: (key) => { map.delete(key); },
  };
}
