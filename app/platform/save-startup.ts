// What runs before the first page reads a save: migrations, then a check for writes made outside the adapter, then
// the profile's agent name (a new profile is dealt one). Also drops two retired IndexedDB databases (the save mirror and
// the automatic backups, removed Dec 12) so they do not linger.
import { moveSavePrefixes, noticeOutsideWrites, runSaveMigrations } from "./save-store.ts";
import { settleUserProfile } from "./user-preferences.ts";
import { softFailure } from "./soft-failure.ts";

const RETIRED_DATABASES = ["paper-fu-save-mirror", "paper-fu-backups"];

function dropRetiredDatabases() {
  try { for (const name of RETIRED_DATABASES) indexedDB.deleteDatabase(name); } catch { /* no IndexedDB here */ }
}

export function prepareSaves() {
  try {
    runSaveMigrations();
    moveSavePrefixes(); // this tab's visit records too (a reload across the update keeps them)
    noticeOutsideWrites();
    settleUserProfile();
  } catch (error) { softFailure("save-startup", error);
    // never stop the site from starting
  }
  dropRetiredDatabases();
}
