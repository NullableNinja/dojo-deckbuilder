// The Daily Bout rotation's proof (docs/design/daily-bout-v2.md): play a challenge's exact bout, as the browser deals it,
// with the challenge-seeking side in seat 0 and the Certified computer in seat 1, and say whether it met the challenge.
// The generator (scripts/build/build-daily-rotation.mjs), the check (npm run daily:check) and the slow test share it.
// Node only: it plays headless, with no career and the full catalog, as every Daily Bout table does.
import { EngineSession, type BotPolicy, type SessionSetup } from "../../app/mat/engine-session.ts";
import { playOut } from "../../app/mat/play-out.ts";
import { withEdition } from "../../app/play/editions.ts";
import { difficultyPolicy } from "../../engine/bots/difficulty.mjs";
import { seatedPolicy } from "../../engine/bout/policy.mjs";
import { challengePolicy, challengeVerdict } from "../../engine/daily/challenge.mjs";
import { DAILY_DIFFICULTY } from "../../app/today/daily-bout.ts";
import { challengeStart, challengeTable, type DailyChallenge } from "../../app/today/daily-challenge.ts";
import type { ChallengePart } from "../../app/today/daily-reward.ts";

const STEP_LIMIT = 6000;

/** The session setup of a challenge's bout: the same one the Daily Bout launches (app/today/daily-launch.ts). */
export function challengeSetup(challenge: DailyChallenge): SessionSetup {
  return {
    mode: "quick-duel", seed: challenge.seed, fighters: [challenge.fighterId, challenge.opponentId], humanSeats: [], rulesVersion: "daily-proof",
    table: withEdition(challengeTable(challenge), "second-printing"), difficulty: DAILY_DIFFICULTY, position: challengeStart(challenge), career: false,
  };
}

/** Plays the challenge's bout to the end; `met` when seat 0 met the challenge. */
export function proveChallenge(challenge: DailyChallenge) {
  EngineSession.cardPoolSource = () => null;
  EngineSession.careerSource = () => false;
  const challenger = challengePolicy(challenge.type, challenge.card.catalogId, difficultyPolicy("master"));
  const computer = difficultyPolicy(DAILY_DIFFICULTY);
  const session = playOut(challengeSetup(challenge), { computer: seatedPolicy((seat: number) => (seat === 0 ? challenger : computer)) as unknown as BotPolicy, limit: STEP_LIMIT });
  const verdict = challengeVerdict(session.game as never, 0, challenge.type, challenge.card) as { met: boolean; parts: ChallengePart[] };
  return { ...verdict, rounds: session.game.round, winner: session.game.winner };
}
