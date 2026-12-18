// What "Rematch" starts after a bout that was resumed from its save (a reload mid-bout): the bout's own setup decides,
// never the fighter picked on #play. An event bout (a Case File, the Boss preview, a Quarterly raid) rematches as the
// same event on the same rules (app/play/launch-from-save.ts); an ordinary bout starts a new one of its mode, with its
// fighter and team. Framework-free, so Node tests it.
import type { SavedSession } from "../mat/engine-session.ts";
import type { MatLaunch } from "../mat/mat-session.ts";
import { launchFromSave } from "./launch-from-save.ts";

/** A new ordinary bout, as #play's `begin` takes it (Boss Blitz is the "boss-blitz" mode there). */
export type BeginOptions = { fighterId: string; mode: string; team?: string[]; opponents?: number };

export type ResumedRematch = { launch: MatLaunch } | { begin: BeginOptions };

export function resumedRematch(saved: SavedSession): ResumedRematch {
  const { setup } = saved;
  const launch = launchFromSave(saved);
  if (setup.event) return { launch: { ...launch, event: setup.event } };
  return { begin: {
    fighterId: launch.fighterId,
    mode: setup.mode === "dojo-drama" ? "boss-blitz" : setup.mode,
    ...(launch.team ? { team: launch.team } : {}),
    ...(setup.mode === "standard-clash" ? { opponents: setup.fighters.length - 1 } : {}),
  } };
}
