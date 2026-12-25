// Every record the site keeps in browser storage, in one list (docs/platform-plan.md, section 2.1).
//
// Each record has a name (stored as `paper-fu:<name>`, see saveKey), the area it lives in (`local` survives closing the
// browser, `visit` is sessionStorage and ends with the tab), and a policy that says where a copy may travel:
//
//   career   - the career: merged with the career merge (largest of each counter, union of cards; nothing removed)
//   progress - a mode's progress: travels in save files and the cloud; newest copy wins
//   setting  - a preference: travels like progress; newest copy wins
//   device   - this device only: the save file carries it, the cloud never does (matches in progress)
//   account  - the signed-in account only: the cloud save carries it; save files, #save/ links, transfer codes and QR
//              codes never do (the player's own picture: it should not travel in a file they share)
//   internal - bookkeeping: never exported or synced (the career's own backup, format number, stamps, prints)
//   private  - secrets: never exported, synced or shown (sign-in tokens)
//
// tests/save-manifest.test.mjs fails when the code uses a record name that is not listed here, and when a name that
// has shipped disappears without a `renamedFrom` entry. That stops a repeat of Dec 3, when every record was renamed and
// nothing carried the old saves over.

export const SAVE_PREFIX = "paper-fu:";
/**
 * Where releases before the repository move (Dec 12) kept every record. Save migration "prefix move" (app/platform/save-store.ts
 * moveSavePrefix) copies each one under SAVE_PREFIX once and never removes the old copy in this release.
 *
 * The site's origin (nullableninja.github.io) is shared with the classic game at /dojo-deckbuilder-classic/, which keeps
 * bare `paper-fu-*` and `ddb-*` records (no colon). Never use a `dojo-deckbuilder:` prefix here.
 */
export const LEGACY_SAVE_PREFIX = "dojo-deckbuilder-v2:";

/** The full storage key of a record: the one helper every module uses to name its storage key. */
export const saveKey = (name: string) => `${SAVE_PREFIX}${name}`;

export type SaveArea = "local" | "visit";
type SavePolicy = "career" | "progress" | "setting" | "device" | "account" | "internal" | "private";
type SaveRecordSpec = {
  name: string;
  area: SaveArea;
  policy: SavePolicy;
  /** Left out of the transfer code (kept in the save file): replays, postcards, matches in progress. */
  heavy?: boolean;
  /** Earlier names of this record under the prefix. Migrations copy them over (app/platform/save-store.ts). */
  renamedFrom?: string[];
  /** A family of records that share a prefix (`ddb-reloaded-<build>`). */
  family?: boolean;
  /** Belongs to the player rather than the device, whatever its policy: it moves with the account slot (below). */
  player?: boolean;
  /**
   * Copies merge instead of newest-wins. "union": a list of strings that only grows (the granted cosmetics). An
   * `entriesBy` record: each named list is unioned by its entries' own id (the fields named), so what either copy filed
   * stands once; every other field is the newer copy's, and a field that is a map takes both copies' keys.
   */
  merge?: "union" | KeyedMerge;
};

/**
 * A record whose lists merge by their entries' own ids: list name to the fields that name an entry. `tombstones`: a list
 * of entries taken back (unioned like the others) that, after the union, removes each entry of `removes` with the same
 * id whose `until` field is not later than the tombstone's, so a merge never brings back what either copy took back.
 */
export type KeyedMerge = { entriesBy: Record<string, readonly string[]>; tombstones?: { list: string; removes: string; until: string } };

const local = (policy: SavePolicy, names: string[], extra: Partial<SaveRecordSpec> = {}): SaveRecordSpec[] =>
  names.map((name) => ({ name, area: "local", policy, ...extra }));
const visit = (names: string[], extra: Partial<SaveRecordSpec> = {}): SaveRecordSpec[] =>
  names.map((name) => ({ name, area: "visit", policy: "device", ...extra }));

export const SAVE_RECORDS: readonly SaveRecordSpec[] = [
  ...local("career", ["paper-fu-career-v1"]),
  ...local("progress", [
    "paper-fu-field-test-v1", "paper-fu-cases-v1", "paper-fu-kata-v1", "paper-fu-daily-v1", "paper-fu-job-board-v1",
    "paper-fu-quarterly-review-v1", "paper-fu-fundamentals-v1", "paper-fu-story-mode-v1", "paper-fu-personnel-v1",
    "paper-fu-living-dojo-v1", "finished-bouts-v1", "paper-fu-banter-v1", "paper-fu-orientation-v1",
    "paper-fu-cosmetics-v1", "paper-fu-card-picks-v1", "dojo-binder-v1", "paper-fu-forge-v3", "paper-fu-forge-v1",
    "paper-fu-forge-field-v1", "paper-fu-rules-certified-v1", "ddb-saved-teams",
  ]),
  // The Workshop (app/forge/workshop.ts): Gold Star grants, spends and refinements, each by its own id, so a Gold Star
  // spent or granted on either device stands once after a sync (SP-3) and neither device's spend is dropped.
  ...local("progress", ["paper-fu-forge-workshop-v1"], {
    merge: {
      entriesBy: { grants: ["source"], spends: ["kind", "target", "option"], refinements: ["catalogId"], returned: ["kind", "target", "option", "at"] },
      // A spend returned in its visit stays returned on every device; its refinement and pick go with it (cleanWorkshop).
      tombstones: { list: "returned", removes: "spends", until: "at" },
    },
  }),
  // Story Mode v2, the Saga (app/story/story-store.ts, engine/story/saga.mjs SAGA_KEY): won chapters, Gold Stars and the run in
  // progress as seed + actions. The story archive (ARCHIVE_KEY) keeps the v1 Story Mode save's permanent finds,
  // union-merged on every load by absorbV1.
  // The retired Classic boards' record (paper-fu-story-mode-v1) is still read to carry a device's Classic progress in;
  // its backup is the copy taken before the first carry.
  ...local("progress", ["paper-fu-story-saga-v1", "paper-fu-story-archive-v1", "paper-fu-story-mode-v1-backup"]),
  // The Office Pool on the Bulletin (app/home/office-pool-store.ts): this week's bracket picks and the settled results.
  ...local("progress", ["paper-fu-office-pool-v1"]),
  // Department Rivalry on the Bulletin (app/home/rivalry-store.ts): this season's side, your capped K.O.s by day, stamps won.
  ...local("progress", ["paper-fu-rivalry-v1"]),
  // How Story Mode v2 plays here (app/story/story-prefs.ts): Auto-roll, Auto-steer and Fast animations.
  ...local("setting", ["paper-fu-story-play-v1"]),
  // How fast this player watches a Ladder bout reel (app/ladder/ladder-reel-speed.ts, W1-10).
  ...local("setting", ["paper-fu-ladder-reel-speed-v1"]),
  // Guided tours (docs/spotlight-tutorial-plan.md §3.4): where each spotlight tour stands (in progress at a step,
  // declined, skipped or completed).
  ...local("progress", ["paper-fu-tours-v1"]),
  // The unlock reveal (app/play/mode-reveal.ts): the modes whose reveal has played (once per mode, on any device), and the
  // revealed modes whose first visit still owes a welcome.
  ...local("progress", ["paper-fu-mode-reveals-v1"]),
  // "Your cards were reprinted" (app/cards/reprinted-cards-data.ts): the one-time note about renamed cards has been read, or
  // was never owed (a career that held no renamed card).
  ...local("progress", ["paper-fu-reprints-seen-v1"]),
  // What's new (app/platform/whats-new.ts): the newest entry this save has opened the sheet on; until then the Field Agent
  // card's What's new row wears a dot. Progress, so each save keeps its own mark.
  ...local("progress", ["paper-fu-whats-new-seen-v1"]),
  ...local("progress", ["paper-fu-postcards-v1", "paper-fu-replays-v1"], { heavy: true }),
  // The Highlight Binder (app/story/story-binder.ts): up to ten kept Story bouts as replay codes, at most 64 KB.
  ...local("progress", ["paper-fu-highlight-binder-v1"], { heavy: true }),
  // Time away (app/career/away.ts): the away clock, the drilled fighter, sparring reports waiting and the last sheet's slip.
  ...local("progress", ["paper-fu-away-v1"]),
  // The Temp contract (app/ladder/hiring/temp-contract-store.ts): the open contract, contracts signed today, the record.
  ...local("progress", ["paper-fu-temp-contract-v1"]),
  // Office Memos (app/play/office-memos/memo-store.ts): the house memos saved here and the memo the next friendly plays under.
  ...local("setting", ["paper-fu-office-memos-v1"]),
  // The last pass-and-play slip (app/play/pass-and-play-slip.ts): names, fighters, Escalate and how defenses are answered.
  // The friends' names are this player's, so the slip moves with the account slot and never shows to the next player.
  ...local("setting", ["paper-fu-pass-and-play-slip-v1"], { player: true }),
  ...local("setting", [
    "paper-fu-theme", "paper-fu-sound-v1", "paper-fu-edition-v1", "ddb-experiments", "paper-fu-library-layout-v1",
    "paper-fu-card-layout-v1", "paper-fu-card-face-v1", "paper-fu-commentary-v1", "paper-fu-field-test-watch", "ddb-field-settings",
    "ddb-vfx-mode", "ddb-selected-game-mode",
  ]),
  // The basic table's once-only "full table" note (app/play/basic-table.ts): whether this player was dealt a basic table and
  // has seen the note. It is the player's, so it moves with the account slot and a veteran never inherits a guest's note.
  ...local("setting", ["paper-fu-full-table-note-v1"], { player: true }),
  // The agent profile (app/platform/user-preferences.ts): the agent's name, avatar, title and accent, with the presentation
  // choices filed beside them. A setting by policy, but it says who the player is, so it moves with the account slot.
  ...local("setting", ["paper-fu-user-profile-v1"], { player: true }),
  // Second Printing Combo offers: a Breakthrough waits as a quiet chip or opens its draft sheet at once.
  ...local("setting", ["combo-offers-open-v1"]),
  // Reminders (app/today/app-reminders.ts): the opt-in, and the day this device last showed one.
  ...local("setting", ["reminders-v1"]),
  ...local("device", ["reminder-last-day-v1"]),
  // First-visit cards and briefings already read (app/ui/first-visit.ts): Story and Ladder hero cards, the Floor 1 briefing.
  ...local("setting", ["first-visits-v1"]),
  // The player's own picture (app/platform/picture-store.ts): an upload, a Gravatar hash or "use my sign-in photo". It rides the
  // cloud save to the player's other devices, never a save file, a link or a code.
  ...local("account", ["paper-fu-picture-v1"]),
  // The "Coffee break?" slip on Home (app/platform/support.ts): when this device first saw the profile, when the slip last showed.
  ...local("device", ["paper-fu-coffee-v1"]),
  // The last pack whose reveal reached its summary (app/collection/pack-seen.ts): a newer one waits as "Your last pack".
  // Its serial is one career's, so it moves with the account slot; it names the career, and stays on this device.
  ...local("device", ["paper-fu-pack-seen-v1"], { player: true }),
  // The cosmetics an event granted (app/collection/granted-cosmetics.ts): a list that only grows, so two devices' copies union.
  ...local("progress", ["paper-fu-granted-cosmetics-v1"], { merge: "union" }),
  // The latest day this device's own clock reached (app/today/local-day.ts): the Internal Audit's clock check. Internal: never
  // exported, synced or loaded from a save, so another device's clock never reads as this one rolling back.
  ...local("internal", ["paper-fu-own-latest-day-v1"]),
  // Keeping a save safe on this device (app/platform/save-safety.ts): the browser's answer to keeping storage, the last
  // backup made here, and when the Saves badge may show again. About this device only: never exported or synced.
  ...local("internal", ["paper-fu-save-safety-v1"]),
  // Story bout odds measured on this device (app/story/story-odds.ts): a cache, shown as approximate after a reload until a
  // fresh measure lands. About this device only: never exported or synced.
  ...local("internal", ["paper-fu-story-odds-v1"]),
  // The sign-in reminder's snooze (app/platform/signin-reminder.ts): how many times "Not now", until when, or "Don't ask again".
  ...local("setting", ["signin-reminder-v1"]),
  // The Card Forge builder's layout: the five steps one at a time, or all on one page (docs/card-forge-v6-plan.md).
  ...local("setting", ["paper-fu-forge-layout-v1"]),
  // Auto battle (docs/auto-battle-plan.md): the watch speed, and the style each career profile used last
  // (`auto-style.<profile>`, autoStyleRecord below). Until Dec 12 the style was kept as `auto-style:<profile>`: the
  // cloud refuses a colon in a record name, and that one record blocked every upload (decision 309). Those old copies
  // stay on the device (listed first, so the family below never claims them) until save migration 2 renames them.
  ...local("setting", ["auto-speed"]),
  ...local("device", ["auto-style:"], { family: true }),
  ...local("setting", ["auto-style"], { family: true }),
  // Standing Orders for auto-continue on the Corporate Ladder, and the Watch or Brief view (app/ladder/ladder-orders.ts).
  ...local("setting", ["paper-fu-ladder-orders-v1"]),
  // "Finish it" on the Ladder's auto reels (app/ladder/ladder-finish-it.tsx): the Standing Orders switch, and this
  // device's own count of chains and offers for the proposal's measure (never exported or synced).
  ...local("setting", ["paper-fu-ladder-finish-it-v1"]),
  ...local("internal", ["paper-fu-ladder-finish-it-count-v1"]),
  ...local("device", ["paper-fu-mat-layout", "paper-fu-recent-searches-v1"]),
  // The last sync on this device (when, the cloud row's revision) and whose account it was: this device's bookkeeping,
  // never exported or synced. A save file or transfer code never carries the account id, and a save loaded on another
  // browser never makes it look signed in before (app/platform/account-slots.ts offers that progress to its first account).
  ...local("internal", ["cloud-sync-v1"]),
  ...local("device", ["paper-fu-celebrated-series-v1"], { player: true }),
  // Lost & Found (app/collection/lost-and-found-pack.ts): this install's salt for the daily found pack, and the last day's
  // pick. Per-install bookkeeping, like cloud-sync-v1 (decision 378): never exported or synced, so a save file or transfer
  // code never hands another device this install's tray. The picked card itself lives in the career and travels with it.
  ...local("internal", ["paper-fu-lost-and-found-v1"]),
  // Matches in progress and the Forge's unfinished draft: this player's play, so they move with the account slot.
  ...local("device", ["ddb-engine-duel", "ddb-field-match", "paper-fu-forge-draft-v2", "paper-fu-hotseat-v1"], { heavy: true, player: true }),
  // Where a bout reel was left (app/mat/reel-position.ts): a reload reopens it at that beat. This device's bookkeeping:
  // a save opened elsewhere never reopens an old reel there.
  ...local("internal", ["paper-fu-reel-position-v1"]),
  // A bout Auto finished while its player was away (its card waits), and the ledger that files each result once.
  ...local("device", ["auto-finished-v1", "filed-matches-v1"], { heavy: true, player: true }),
  // Redo the Meeting (app/result/redo.ts): the moments the player took over again, listed under Kata Problems. Practice only.
  ...local("device", ["paper-fu-redos-v1"], { heavy: true, player: true }),
  // The career as it was before the one-collection migration (cut-over M11): kept once, in the save file, to restore by hand.
  ...local("device", ["paper-fu-career-v1-before-one-collection"], { heavy: true, player: true }),
  // The Job Board record as it was before the version 3 migration retired Dispatch (app/today/job-settle.ts): kept once, likewise.
  ...local("device", ["paper-fu-job-board-v1-backup"], { heavy: true, player: true }),
  // The career's previous good record (app/career/career.ts restores a damaged career from it): the player's, like the career.
  ...local("internal", ["paper-fu-career-v1-backup"], { player: true }),
  // Saved progress this build could not read, kept aside before it was written over (app/platform/unreadable-saves.ts):
  // one stash per record (`paper-fu-unreadable-v1.<record>`, the latest text only). On this device only: never synced,
  // never in a save file or code.
  ...local("internal", ["paper-fu-unreadable-v1."], { family: true }),
  // Account slots (app/platform/account-slots.ts): which account the records in use belong to and whether the guest's progress
  // was offered, and one stash per account (`paper-fu-slot-v1.<account id>`) and for the guest (`paper-fu-slot-v1.guest`).
  // Device bookkeeping: never exported or synced.
  ...local("internal", ["paper-fu-slots-v1"]),
  ...local("internal", ["paper-fu-slot-v1."], { family: true }),
  ...local("internal", ["paper-fu-career-v1-probe", "paper-fu-career-v1-source", "paper-fu-design-lab-v2", "save-format", "save-stamps", "save-prints", "save-prefix-moved", "paper-fu-cotd-v1"]),
  // The pre-Dec-3 rescue's answer. The rescue was retired Dec 12; the name stays listed so a stale copy is never exported.
  ...local("internal", ["save-rescue-v1"]),
  // Former Employees (app/ladder/former-employees.ts): ghosts of your own finished Ladder runs. Local to this device
  // until the cloud ghosts lane decides how they travel; losing the file only means fewer former employees on floors.
  ...local("internal", ["paper-fu-former-employees-v1"]),
  ...local("private", ["cloud-session-v1", "cloud-pkce-v1"]),
  // Crash reports (app/platform/crash-reporter.ts): this install's anonymous random id, never exported or synced, and
  // this tab's count of reports sent and their fingerprints (five per session).
  ...local("internal", ["crash-install-id-v1"]),
  ...visit(["crash-reports-sent-v1"]),
  // Ghosts this player reported (app/platform/cloud-community.ts): hidden for this visit; nothing is sent. Kept to the tab
  // for now: a local record would change the save round-trip digest (tests/equivalence), a lane of its own.
  ...visit(["cloud-hidden-ghosts-v1"]),
  ...visit([
    "paper-fu-launch-v1", "ddb-stale-build-retry-at", "ddb-ticket-toast", "fundamentals-file-seen", "fundamentals-exam-fighter",
    "paper-fu-quickstart-setup", "paper-fu-quickstart-step", "job-board-fighter", "paper-fu-library-tab", "paper-fu-settings-tab", "paper-fu-save-imported", "paper-fu-today-tab",
    "paper-fu-collection-printing", "paper-fu-collection-tab", "paper-fu-forge-draft",
    "paper-fu-forge-desk-v2", "paper-fu-forge-practice-opponent", "paper-fu-collection-filter", "paper-fu-pack-counter-series",
    "dojo-backstory-chapter", "ddb-dev-service-worker-cleared", "live-bout-view", "paper-fu-reference-match", "paper-fu-hotseat-on-mat-v1",
    // When this visit began, so the "Coffee break?" slip never shows in a profile's first visit (app/platform/support-links.tsx).
    "coffee-visit-start",
    // The Desk drawer the player had open (app/shell/desk.tsx), for the rest of the visit.
    "desk-drawer",
    // Play showed the mat when this tab last unloaded, so a reload reopens the kept match (app/play/play-opening.ts).
    "play-mat-on-screen",
    // The sign-in reminder has shown in this tab (it shows at most once per visit).
    "signin-reminder-shown",
    // A sign-in link merged this device with the account: the ID card opens on "Welcome back" after the reload, once.
    "cloud-arrival",
    // The service signed this device out and the page reloaded: the card says why, once (app/platform/cloud-runtime.ts).
    "cloud-signed-out",
    // Kept-aside notices not yet dismissed (app/platform/unreadable-saves.ts), so a reload never drops one unseen.
    "paper-fu-kept-aside-v1",
    // A sync brought progress the page shows only after a refresh, and the note saying so has shown (app/platform/sync-notice.ts).
    "cloud-arrival-noted",
    // The phone pages' folder tabs (docs/design/pages/pages-plan.md): Home's lower folder, Personnel Files.
    "paper-fu-home-folder", "paper-fu-personnel-tab",
    // A level-up a match result owes its ceremony, played once the player leaves the result (app/collection/deferred-ceremony.ts).
    "paper-fu-ceremony-owed-v1", "paper-fu-ceremony-level-v1",
    // The match result the Instant Replay was opened from, for its "‹ Back to the result", and the result on screen, for
    // a reload (app/result/result-return.ts).
    "paper-fu-result-return-v1", "paper-fu-replay-practice-return-v1", "paper-fu-result-shown-v1",
  ]),
  ...visit(["ddb-reloaded-"], { family: true }),
];

const byName = new Map(SAVE_RECORDS.filter((spec) => !spec.family).map((spec) => [`${spec.area}:${spec.name}`, spec]));
const families = SAVE_RECORDS.filter((spec) => spec.family);

/** The record a name belongs to in an area, or null for a name the manifest does not list. */
export function recordSpec(name: string, area: SaveArea = "local"): SaveRecordSpec | null {
  return byName.get(`${area}:${name}`) ?? families.find((spec) => spec.area === area && name.startsWith(spec.name)) ?? null;
}

/** The record name inside a full storage key, or null for a key outside the site's prefix. */
export const recordName = (key: string) => (key.startsWith(SAVE_PREFIX) ? key.slice(SAVE_PREFIX.length) : null);

/** Policies whose records carry a change time and travel between devices. */
const SYNCED: ReadonlySet<SavePolicy> = new Set(["career", "progress", "setting", "account"]);
/** Policies a save file carries. Unknown names travel too, so nothing new is ever left behind. */
const EXPORTED: ReadonlySet<SavePolicy> = new Set(["career", "progress", "setting", "device"]);

export const isSynced = (name: string) => SYNCED.has(recordSpec(name)?.policy ?? "device");
export function isExported(name: string) {
  const spec = recordSpec(name);
  if (spec) return EXPORTED.has(spec.policy);
  return recordSpec(name, "visit") === null; // a visit record written to the device by an older build stays behind
}
/**
 * Records that belong to one player, kept per account on a shared browser (app/platform/account-slots.ts): the career, every
 * mode's progress and the account's own picture by policy, plus the records flagged `player` (the agent profile, the
 * career's backup, matches in progress). Everything else is the device's and stays when the account changes: settings
 * such as the theme, sound, layouts and speeds, the device's bookkeeping (stamps, the ledger source, the format
 * number) and the sign-in tokens.
 */
const PLAYER_POLICIES: ReadonlySet<SavePolicy> = new Set(["career", "progress", "account"]);
export function movesWithPlayer(name: string) {
  const spec = recordSpec(name);
  return Boolean(spec && !spec.family && (spec.player || PLAYER_POLICIES.has(spec.policy)));
}
/** Records that belong to the signed-in account: they leave the device when the account signs out. */
export const ACCOUNT_ONLY_RECORDS = SAVE_RECORDS.filter((spec) => spec.policy === "account").map((spec) => spec.name);
export const isHeavy = (name: string) => Boolean(recordSpec(name)?.heavy);

/**
 * The record that keeps the Auto style a career profile used last. A profile id is 32 hex digits; an imported career
 * may carry any text, so anything outside the cloud's record-name letters is replaced by a short hash of it.
 */
export function autoStyleRecord(player: string) {
  const id = player || "guest";
  if (/^[a-z0-9][a-z0-9._-]{0,63}$/.test(id)) return `auto-style.${id}`;
  let hash = 0x811c9dc5; // FNV-1a, 32 bits
  for (let index = 0; index < id.length; index += 1) hash = Math.imul(hash ^ id.charCodeAt(index), 0x01000193) >>> 0;
  return `auto-style.id-${hash.toString(16).padStart(8, "0")}`;
}
/** The pre-Dec-12 name of the same record (`auto-style:<profile>`), read once and renamed. */
export const legacyAutoStyleRecord = (player: string) => `auto-style:${player || "guest"}`;
