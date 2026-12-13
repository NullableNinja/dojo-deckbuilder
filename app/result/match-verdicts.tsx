// The verdict under a special match's result certificate, by event kind (app/result/match-events.ts names the kinds).
// Each entry turns the finished match into its event's own receipt: the Daily Bout's score, a Case File's verdict,
// a Classic Story Mode chapter, a Corporate Ladder bout, the Quarterly Review's damage, a Job Board contract.
import type { ReactNode } from "react";
import { matchIdFor } from "../career/career";
import { CaseVerdict } from "./case-verdict";
import { DailyReceipt } from "../today/daily-bout-ui";
import { ExamVerdict } from "./exam-verdict";
import type { EngineGame, SessionSetup } from "../mat/engine-session";
import type { FiledMatch } from "./match-filing";
import type { CaseFiling, ContractFiling, LadderFiling } from "./match-kind-filers";
import { FieldTestVerdict } from "../ladder/ladder-verdict";
import { knockoutHp } from "../career/spare-uniform";
import { JobVerdict } from "../today/job-verdict";
import { OrientationDiploma } from "../learn/orientation-diploma";
import { QuarterlyVerdict } from "../today/quarterly-review-panel";
import { ClassicChapterVerdict } from "../story/classic-chapter-verdict";
import { mechanicsHandled } from "../../engine/bosses/boss-v2-tally.mjs";
import { catalogCardName } from "../play/fighter-roster";

/**
 * What a verdict knows: the finished game, its setup, the human seat, a stable id for this result, and what was filed
 * the moment the match ended (app/result/match-filing.ts), which the verdict shows instead of filing again.
 */
type Finished = { game: EngineGame; setup: SessionSetup; human: number; resultId: string; id: string; held: boolean; assisted: boolean; filed: FiledMatch | null };
const VERDICTS: Record<string, (match: Finished) => ReactNode> = {
  daily: ({ game, setup, assisted, filed }) => <DailyReceipt game={game} setup={setup} assisted={assisted} official={filed?.daily?.official} />,
  orientation: ({ game, human }) => <OrientationDiploma won={game.winner === human} />,
  case: ({ game, human, id, filed }) => <CaseVerdict game={game} caseId={id} won={game.winner === human} filed={filed?.event as CaseFiling | undefined} />,
  // A chapter of the retired Classic boards still on the mat: its win is filed. Their board bouts ("story-mode") had
  // nothing to file once the run they belonged to was retired.
  story: ({ game, human, id }) => <ClassicChapterVerdict game={game} eventId={id} won={game.winner === human} />,
  "field-test": ({ game, setup, human, id, filed }) => <FieldTestVerdict eventId={id} opponentId={setup.fighters[1]} won={game.winner === human} hpAfter={game.players[human].hp} opponentHpAfter={knockoutHp(game.players as { hp?: number; isBoss?: boolean }[], human)} filed={filed?.event as LadderFiling | undefined} />,
  weekly: ({ game, setup, resultId, id }) => <QuarterlyVerdict week={id} {...weeklyScore(game, setup)} fighterId={setup.fighters[0]} resultId={resultId} />,
  exam: ({ game, human, resultId, id }) => <ExamVerdict examinerId={id} won={game.winner === human} resultId={resultId} />,
  contract: ({ game, human, id, filed }) => <JobVerdict eventId={id} won={game.winner === human} filed={filed?.event as ContractFiling | undefined} />,
};
/**
 * A Quarterly Review's score: the damage to the Boss's seat (the Regional Manager, seat 1; a raid's Boss seat), and for a
 * raid (Boss rules revision 2, docs/quarterly-review-v2.md) its mechanics handled and its Boss's name.
 */
function weeklyScore(game: EngineGame, setup: SessionSetup) {
  const boss = game.players.find((seat) => seat.isBoss) ?? game.players[1];
  const damage = Math.max(0, boss.maxHp - boss.hp);
  if (!setup.bossRevision) return { damage };
  return { damage, handled: mechanicsHandled(game.events).handled as number, target: catalogCardName(boss.character.catalogId)?.split(",")[0] ?? "the raid Boss" };
}
// Kinds whose verdict needs no event id.
const NEEDS_NO_ID = new Set(["daily", "orientation"]);

/**
 * The verdict for a finished special match, or null for an ordinary one. `decisions` makes the result id unique.
 * `held` is true while something else is still on top of the result (the payroll pop-up): scenes wait for it.
 */
/**
 * `assisted`: Auto played some of the player's turns (the Daily Bout marks its score Assisted). `filed`: what the mat
 * filed when the match ended; a verdict files for itself only when it is absent.
 */
export function EventVerdict({ game, setup, human, decisions, held = false, assisted = false, filed = null }: { game: EngineGame; setup: SessionSetup; human: number; decisions: number; held?: boolean; assisted?: boolean; filed?: FiledMatch | null }) {
  const kind = setup.event?.kind;
  // The mat has already noted this result (app/result/finished-bouts.ts), so it survives a verdict that fails to load.
  const verdict = kind ? VERDICTS[kind] : undefined;
  const id = setup.event?.id ?? "";
  if (!verdict || (!id && !NEEDS_NO_ID.has(kind!))) return null;
  return <>{verdict({ game, setup, human, resultId: `${matchIdFor(setup)}:${decisions}`, id, held, assisted, filed })}</>;
}
