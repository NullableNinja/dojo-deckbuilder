// The session a launch opens on the mat (app/mat/match-table.tsx): the match it names, set up once, with the launch's
// say over Auto battle (docs/auto-battle-plan.md §3.9). Framework-free, so Node tests check who gets Auto and how a
// bout launched on Auto begins.
import { EngineSession, newSeed, type SavedSession, type SessionMode, type SessionSetup, type TableOptions } from "./engine-session.ts";
import { handToAuto, readAutoStyle } from "./auto-battle-controls.ts";
import type { AutoLaunch } from "../play/launch-queue.ts";
import type { FriendMeta } from "../play/friend-duel.ts";
import { auditRuleForLaunch, launchRefusal } from "../play/launch-guard.ts";
import { reportAudit } from "../platform/internal-audit.ts";
import { NEWCOMER_TABLE } from "../play/basic-table.ts";
import { playableOpeningSeed } from "./opening-deal.ts";

/** A launch can fix the seed, table and difficulty (the Daily Bout, puzzles, Case Files); otherwise the player's settings apply. */
export type MatLaunch = {
  mode?: SessionMode; fighterId: string; opponentId: string; team?: string[]; opponentTeam?: string[]; seed?: number; table?: TableOptions; difficulty?: string;
  event?: SessionSetup["event"]; restore?: SavedSession; resultOnly?: true; viewSeat?: number; friends?: FriendMeta; bossProfiles?: string[]; bossStages?: SessionSetup["bossStages"];
  encounters?: SessionSetup["encounters"]; bossRevision?: SessionSetup["bossRevision"]; bossEncounters?: SessionSetup["bossEncounters"]; bossTier?: SessionSetup["bossTier"]; position?: SessionSetup["position"]; opponents?: string[]; characterCards?: SessionSetup["characterCards"];
  /** Auto battle for this bout: offered (the default against the computer), hidden (`offer: false`), or started on Auto. */
  auto?: AutoLaunch;
  /** A goal Auto plays to in a seat (a Daily Bout's challenge): kept on the setup, so a resumed save plays to it too. */
  autoGoal?: SessionSetup["autoGoal"];
  hotseatExpectedId?: string | null;
  /** A new player's basic table (app/play/basic-table.ts): its table is laid over by the host, and its deal opens with an Attack. */
  basicTable?: true;
  /** The first full-table Quick Duel after a basic one: the mat shows the once-only "full table" note. Presentation only. */
  fullTableNote?: true;
};

/** The player's settings a launch falls back on, and whose remembered Auto style a bout launched on Auto plays. */
type MatDefaults = { rulesVersion: string; table: TableOptions; difficulty: string; player: string };

/** The setup a launch names. `offer: false` is stored on the setup, so a resumed save still offers no Auto. */
export function matSetup(start: MatLaunch, { rulesVersion, table, difficulty }: Omit<MatDefaults, "player">): SessionSetup {
  const mode = start.mode ?? "quick-duel";
  const rosters = mode === "tag-team" ? [start.team!, start.opponentTeam!] : mode === "dojo-drama" ? [start.team!] : undefined;
  const fighters = rosters ? rosters.map((roster) => roster[0]) : mode === "standard-clash" && start.opponents?.length ? [start.fighterId, ...start.opponents] : [start.fighterId, start.opponentId];
  return {
    mode, seed: start.seed ?? newSeed(), fighters, ...(rosters ? { rosters } : {}), humanSeats: [0], rulesVersion, table: start.table ?? table, difficulty: start.difficulty ?? difficulty,
    ...(start.event ? { event: start.event } : {}), ...(start.bossProfiles ? { bossProfiles: start.bossProfiles } : {}), ...(start.bossStages ? { bossStages: start.bossStages } : {}),
    ...(start.encounters ? { encounters: start.encounters } : {}), ...(start.bossRevision ? { bossRevision: start.bossRevision } : {}), ...(start.bossEncounters ? { bossEncounters: start.bossEncounters } : {}), ...(start.bossTier ? { bossTier: start.bossTier } : {}), ...(start.position ? { position: start.position } : {}), ...(start.autoGoal ? { autoGoal: start.autoGoal } : {}), ...(start.characterCards ? { characterCards: start.characterCards } : {}),
    ...(start.auto?.offer === false ? { auto: { allowed: false } } : {}),
  };
}

// The seed each launch without one was dealt, by launch. The mat opens its session while it renders, and React may run
// that render again (one it set aside, a development double render): the same launch must deal the same bout.
const launchSeeds = new WeakMap<MatLaunch, number>();
function launchSeed(start: MatLaunch): number {
  const seed = launchSeeds.get(start) ?? newSeed();
  launchSeeds.set(start, seed);
  return seed;
}

/**
 * A new session for a launch. `auto.start` hands the player's seat to Auto before the first bell (Story Mode's "Watch"),
 * in its style or the player's last one; where Auto is not allowed, the bout simply starts with the player.
 */
export function newMatSession(start: MatLaunch, defaults: MatDefaults, storage?: Storage | null): EngineSession {
  const checked = checkedLaunch(start);
  const session = new EngineSession(dealtSetup(start, matSetup(checked.seed === undefined ? { ...checked, seed: launchSeed(start) } : checked, defaults)));
  if (start.auto?.start) handToAuto(session, 0, start.auto.start.style ?? readAutoStyle(defaults.player, storage).id);
  return session;
}

/** A basic table with no fixed seed deals the first nearby seed whose opening hand can attack; any other setup is unchanged. */
function dealtSetup(start: MatLaunch, setup: SessionSetup): SessionSetup {
  if (!start.basicTable || start.seed !== undefined) return setup;
  return { ...setup, seed: playableOpeningSeed(setup, NEWCOMER_TABLE.openingHand) };
}

/**
 * A launch as the mat may start it (app/play/launch-guard.ts). A queued launch is kept where the player can edit it, so
 * one this build refuses (an unknown kind, a mode sealed at this Clearance Level, a clock-keyed paying kind that does not
 * name today's match) starts as an ordinary match: no event and a fresh seed, so it neither pays as that event nor
 * deals a chosen table. Every other launch is unchanged.
 */
export function checkedLaunch(start: MatLaunch): MatLaunch {
  if (!start.event || start.seed === undefined) return start;
  const refusal = launchRefusal({ seed: start.seed, event: start.event as { kind: string; id?: string; day?: number } });
  if (refusal === null) return start;
  const audit = auditRuleForLaunch(refusal);
  if (audit) reportAudit(audit);
  const { event: _refused, seed: _chosen, position: _position, autoGoal: _goal, ...ordinary } = start;
  return ordinary;
}
