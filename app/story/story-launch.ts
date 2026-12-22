// Story Mode v2 bouts on the real mat (framework §3.6, §8.2): the engine's boutSetup launched as the protagonist on a
// Story loan, with the run's modifiers as an engine position (HP, Focus, deck changes, hand, Equipment) and the run
// strip carried on the match's event so the mat shows it. The mat notes the result (app/result/finished-bouts.ts) and leads
// "Back to the board" (app/result/match-events.ts `saga`); the board files it (app/story/story-store.ts fileBoutResult). No rules
// here: every number is the engine's boutSetup.
import { editionFor } from "../play/edition-policy";
import { withEdition } from "../play/editions";
import type { EventContext, SavedSession, TableOptions } from "../mat/engine-session";
import { finishedBout } from "../result/finished-bouts";
import { knockoutHp } from "../career/spare-uniform";
import { boutSeating, type BossFight } from "./story-seating.ts";
import { navigate } from "../shell/routing";
import { activityIsSaved, openActivityBout, type ActivityHandoffOptions } from "../today/event-handoff";
import { sagaNames } from "./story-assets";
import { boutChapter } from "./story-chapter.ts";
import type { RunEnv, RunState } from "./story-view.ts";
import { chapterLabel } from "./story-chapter-label.ts";

/** The match event kind of a Story Mode v2 bout. */
export const SAGA_EVENT = "saga";

/**
 * The chapters' table: Tempo, Locations and a balanced Market, in the printing the policy gives Story Mode chapters (the
 * main printing, the Second: the printing app/story/story-package.ts sagaCatalog deals the run's cards from). The mat, Watch,
 * Quick-file and the odds all play this table.
 */
export const sagaTable = (): TableOptions => withEdition({ tempo: true, locations: true, balancedMarket: true, houseRules: [] }, editionFor(SAGA_EVENT));

/** The engine's bout setup, as far as the launch reads it. */
export type SagaBout = {
  kind: string; protagonistId: string; opponentId: string; difficulty: string; seed: number; opponentHp: number; chapterId?: string; chapterWon?: boolean;
  seats: Record<string, unknown>[]; bossFight?: BossFight | null;
};

/** The launch fields that seat a bout: Quick Duel against a fighter, or Boss Blitz against a Boss profile. */
function seatingRequest(bout: SagaBout) {
  const { mode, fighters, position, rosters, ...boss } = boutSeating(bout) as ReturnType<typeof boutSeating> & { rosters?: string[][] };
  return { mode, fighterId: fighters[0], opponentId: mode === "dojo-drama" ? fighters[0] : bout.opponentId, ...(rosters ? { team: rosters[0] } : {}), position: position as never, ...boss } as const;
}

const BOUT_WORDS: Record<string, string> = { fight: "Fight", elite: "Elite fight", boss: "Boss fight", carbon: "Fight" };
const signed = (amount: number) => `${amount >= 0 ? "+" : "−"}${Math.abs(amount)}`;

/** The run strip the mat shows during the bout: chapter, lap, level, the deck's changes and what the run brings in. */
export function boutContext(env: RunEnv, state: RunState, bout: SagaBout): EventContext {
  const chapter = env.pkg.chapters.get(state.chapterId);
  const arc = env.pkg.arcs.get(state.arcId);
  const you = (bout.seats[0] ?? {}) as { focus?: number; deck?: string[]; remove?: string[]; equipment?: string[] };
  const facts = [
    { label: BOUT_WORDS[bout.kind] ?? "Fight", value: `vs ${sagaNames.fighter(bout.opponentId)} · ${bout.bossFight ? "Boss fight" : `${bout.opponentHp} HP`}` },
    { label: "Lap", value: String(state.lapsDone + 1) },
    { label: "Level", value: String(state.level) },
    { label: "Deck", value: `${signed(you.deck?.length ?? 0)} / −${you.remove?.length ?? 0}` },
    ...(bout.bossFight?.corner?.length ? [{ label: "Corner", value: [bout.protagonistId, ...bout.bossFight.corner].map(sagaNames.fighter).join(" / ") }] : []),
    ...(you.focus ? [{ label: "Focus", value: signed(you.focus) }] : []),
    ...(you.equipment?.length ? [{ label: "Equipped", value: you.equipment.map(sagaNames.card).join(", ") }] : []),
    ...(state.perks.length ? [{ label: "Perks", value: String(state.perks.length) }] : []),
  ];
  return { title: `Story Mode · ${chapterLabel(arc?.chapters ?? [], state.chapterId, chapter?.title ?? state.chapterId)}`, badge: `Story loan: ${sagaNames.fighter(bout.protagonistId)}`, facts };
}

/** Sends the bout to the #play mat as the protagonist; `key` names the bout so its result is filed into it once. */
export function launchSagaBout(bout: SagaBout, key: string, context: EventContext, options: ActivityHandoffOptions) {
  return openActivityBout({
    ...seatingRequest(bout), seed: bout.seed, table: sagaTable(),
    difficulty: bout.difficulty, event: { kind: SAGA_EVENT, id: key, context, ...boutChapter(bout) },
  }, options);
}

/**
 * Take over (SM2-133): the watched bout continues on the #play mat from the beat it was stopped at, with the player in
 * the protagonist's seat. The save carries the bout's own event (its key, run strip and chapter), so the mat files its
 * result into the run like a bout fought by hand; the mat's Auto button hands it back (SM2-134).
 */
export function takeOverSagaBout(bout: SagaBout, key: string, context: EventContext, save: SavedSession, options: ActivityHandoffOptions) {
  const event = { kind: SAGA_EVENT, id: key, context, ...boutChapter(bout) };
  return openActivityBout({
    ...seatingRequest(bout), seed: bout.seed, table: sagaTable(),
    difficulty: bout.difficulty, event, restore: { ...save, setup: { ...save.setup, event } },
  }, options);
}

/** The mat's result for a bout, once it has one: whether the protagonist won, the HP they finished on, and the opponent's. */
export function sagaBoutResult(key: string) {
  const noted = finishedBout(SAGA_EVENT, key);
  if (!noted) return null;
  return { won: noted.winner === noted.human, hpAfter: Math.max(0, noted.seats[noted.human]?.hp ?? 0), opponentHpAfter: knockoutHp(noted.seats, noted.human), pay: noted.pay, how: noted.how };
}

/** Whether the mat holds this bout mid-fight (a reload or a trip back to the board left it there). */
export function boutOnMat(key: string): boolean {
  return activityIsSaved({ kind: SAGA_EVENT, id: key });
}

/** Back to a bout the mat is holding: #play resumes its saved duel. */
export const resumeSagaBout = (key: string) => { if (boutOnMat(key)) navigate({ page: "playtest", resume: true }); };
