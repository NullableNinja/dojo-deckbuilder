// The veteran's records that a module of the app reads with a reader of its own (a defineRecord record, or one that
// declared registerReadable), each written in that record's real shape, as a Level 12 player who has played every mode
// for three weeks would have them on Dec 12: no placeholder text a reader would set aside. tests/fixtures/veteran-device.mjs
// stores them; tests/platform/veteran-device-fixture.test.mjs loads every reader and checks each one reads its record.
// Plain data on purpose: no reader module loads here, so a test that imports the fixture loads only what it loads itself.
import { emptySaga } from "../../engine/story/saga.mjs";

const AT = "2026-12-12T06:04:00.000Z";
const FIGHTERS = ["DDB-CHR-CORE-001", "DDB-CHR-CORE-012", "DDB-CHR-CORE-003", "DDB-CHR-CORE-004", "DDB-CHR-CORE-017", "DDB-CHR-CORE-030"];
/** Days since 1970 (app/today/daily-bout.ts utcDay): Dec 12 is day 20799, and the Rivalry's season 1 began on day 20794. */
const TODAY = 20799;
const SEASON_START = 20794;
const json = (value) => JSON.stringify(value);
const times = (count, make) => Array.from({ length: count }, (_, index) => make(index));

/** Every finished match the career filed (its receipts' match ids, as veteranCareer writes them). */
const filedMatches = (profileId) => times(200, (index) => `m-${index}-${profileId.slice(0, 8)}`);

/** A random-looking replay code of about `length` characters ("PFR1.z.<base64url>", app/replay/replay-code.ts). */
function replayCode(seed, length) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  let state = seed, body = "";
  while (body.length < length) { state = (state * 1103515245 + 12345) >>> 0; body += alphabet[state % 64]; }
  return `PFR1.z.${body}`;
}

/** Personnel Files (app/career/personnel.ts, version 2): six fighters played, their favourite cards, the last 400 matches. */
function personnel(profileId, cards) {
  const fighters = Object.fromEntries(FIGHTERS.map((fighter, rank) => [fighter, {
    matches: 70 - rank * 9, wins: 52 - rank * 7, damage: 2_400 - rank * 300, biggest: 14 - rank, fastestWin: 5 + rank, payGrade: Math.max(0, 4 - rank),
    cards: Object.fromEntries(cards.slice(rank * 8, rank * 8 + 8).map((card, index) => [`SP:${card}`, 30 - index * 3])), lastPlayed: AT,
  }]));
  return { version: 2, fighters, filed: filedMatches(profileId) };
}

/** Story Mode (engine/story/saga.mjs, version 2): one arc finished, the next two chapters in, between runs. */
function saga() {
  const won = (chapters) => Object.fromEntries(chapters.map((chapter) => [chapter, { won: true, bestReceipt: null, retry: null }]));
  const arc = (chapters, complete) => ({ chapters: won(chapters), complete, keepsake: null, card: null, flags: [], offer: { deskItems: [], cards: [] }, ...(complete ? { retired: null } : {}) });
  const grants = ["saga:chapter:003-chapter-1", "saga:chapter:003-chapter-2", "saga:chapter:003-chapter-3", "saga:chapter:DDB-CHR-CORE-003:003-ending",
    "saga:arc:DDB-CHR-CORE-003:arc-003", "saga:chapter:004-chapter-1", "saga:chapter:004-chapter-2"];
  return {
    ...emptySaga({ id: "act-one-invoices", version: "0.1.0" }), revision: 6, lastComplete: "arc-003",
    arcs: { "arc-003": arc(["ch-003-1", "ch-003-2", "ch-003-3", "ch-003-4"], true), "arc-004": arc(["ch-004-1", "ch-004-2"], false) },
    arcRun: { "arc-003": { drawn: [] }, "arc-004": { drawn: [] } },
    grants: Object.fromEntries(grants.map((key) => [key, true])),
  };
}

/** The Office Pool (app/home/office-pool.ts) for week 2: a full bracket picked, the Quarterfinals settled. */
const officePool = {
  week: 2,
  picks: [["DDB-CHR-CORE-013", "DDB-CHR-CORE-008", "DDB-CHR-CORE-030", "DDB-CHR-CORE-033"], ["DDB-CHR-CORE-013", "DDB-CHR-CORE-030"], ["DDB-CHR-CORE-030"]],
  results: [["DDB-CHR-CORE-013", "DDB-CHR-CORE-035", "DDB-CHR-CORE-030", "DDB-CHR-CORE-033"], [null, null], [null]],
  view: 1,
};

/** The Department Rivalry (app/home/rivalry.ts) in season 1: a side picked, K.O.s filed each day, season 0 won. */
const rivalry = (profileId) => ({
  season: 1, side: "Facilities",
  kos: Object.fromEntries(times(TODAY - SEASON_START + 1, (index) => [String(SEASON_START + index), [5, 3, 4.5, 5, 2, 5][index]])),
  filed: filedMatches(profileId).slice(-40),
  stamps: [{ season: 0, side: "Shipping & Receiving", score: 52, rivalScore: 47 }],
});

/** Each record's stored text, by record name. `profileId` and `cards` are the veteran career's. */
export function readableRecords({ profileId, cards }) {
  return {
    "paper-fu-forge-v3": json({ v: 3, nextSerial: 1, designs: [], five: [], fiveOn: true, menuRevision: "veteran-device" }),
    // A Pass-and-Play friendly in progress: a long tape of decisions, as a heavy record is.
    "paper-fu-hotseat-v1": json({
      meta: { id: "friendly-veteran", kind: "hotseat", names: ["Morgan", "Jules"], orders: ["ask", "ask"] },
      saved: { format: 2, setup: { mode: "quick-duel", seed: 7, rulesVersion: "v2.3-r5", fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-012"], humanSeats: [0, 1], event: { kind: "hotseat", id: "friendly-veteran" } },
        decisions: times(900, (index) => ({ seat: index % 2, kind: "action", index: index % 7 })) },
      viewSeat: 0,
    }),
    "paper-fu-pass-and-play-slip-v1": json({ version: 1, names: ["Morgan", "Jules"], fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-012"], escalate: true, defending: "ask" }),
    "paper-fu-fundamentals-v1": json({ version: 1,
      passed: { "training-dummy": "2026-11-20T00:20:00.000Z", "training-alice": "2026-11-21T19:02:00.000Z", "training-bob": "2026-11-24T20:45:00.000Z" },
      attempts: { "training-dummy": 1, "training-alice": 2, "training-bob": 4, "training-formless": 3 } }),
    "paper-fu-personnel-v1": json(personnel(profileId, cards)),
    "paper-fu-living-dojo-v1": json({ version: 1, seenPostCredits: ["001-post-credits"], campaigns: {
      "DDB-CHR-CORE-001": { nodes: ["001-chapter-1", "001-chapter-2", "001-chapter-3"], startedAt: "2026-11-22T18:00:00.000Z", completedAt: "2026-11-29T21:10:00.000Z" },
      "DDB-CHR-CORE-012": { nodes: ["012-chapter-1"], startedAt: "2026-12-06T17:30:00.000Z", completedAt: "" },
    } }),
    // Its forged cards were later scrapped (forge-ledger forgetCard), so the ledger keeps only the matches it filed.
    "paper-fu-forge-field-v1": json({ v: 1, cards: {}, recorded: times(60, (index) => `forge-${index}-${profileId.slice(0, 8)}`) }),
    "paper-fu-story-saga-v1": json(saga()),
    "paper-fu-office-pool-v1": json(officePool),
    "paper-fu-rivalry-v1": json(rivalry(profileId)),
    "paper-fu-ladder-reel-speed-v1": json(2),
    "paper-fu-reprints-seen-v1": json({ seen: true }),
    "paper-fu-whats-new-seen-v1": json("2026-12-12|One collection: every card you own is filed in the Second Printing"),
    // The Incident Archive's last dozen matches, each with its replay code (a heavy record: about 40 KB).
    "paper-fu-replays-v1": json(times(12, (index) => ({
      id: `quick-duel:${900 + index}:${FIGHTERS[index % 6]}+${FIGHTERS[(index + 1) % 6]}`, at: AT, mode: index % 3 ? "ladder" : "quick-duel",
      fighters: [FIGHTERS[index % 6], FIGHTERS[(index + 1) % 6]], human: 0, winner: index % 4 ? 0 : 1, rounds: 6 + (index % 5), code: replayCode(900 + index, 3_100),
    }))),
    "paper-fu-library-layout-v1": json("list"),
    // Stored as written for older builds (app/cards/card-style.ts): "index", not JSON.
    "paper-fu-card-layout-v1": "index",
    "paper-fu-card-face-v1": json({ face: "standard", caseFileGranted: true, noticeShown: true }),
    // Every pack the career opened (serials 1 to 160) was revealed here.
    "paper-fu-pack-seen-v1": json({ profileId, serial: 160 }),
    "paper-fu-granted-cosmetics-v1": json(["title:audit-time-traveller"]),
    "paper-fu-own-latest-day-v1": json("2026-12-12"),
    // The veteran career completes no series yet, so the record holds none.
    "paper-fu-celebrated-series-v1": json([]),
  };
}
