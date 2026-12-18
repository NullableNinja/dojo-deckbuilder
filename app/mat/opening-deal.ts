// The basic table's opening deal (P1-06): seat 0's first hand holds an Attack. The engine's own mulligan is unchanged;
// instead the deal is picked by trial, seed, seed + 1, … up to a few tries, and the chosen seed is stored on the setup,
// so a save, a resume and a replay rebuild the same game. Deterministic: the same seed in gives the same seed out.
import { cardKind } from "./card-kind.ts";
import { EngineSession, type SessionSetup } from "./engine-session.ts";

export type OpeningNeeds = { seat: number; needsKinds: string[]; seedTries: number };

const handHolds = (session: EngineSession, { seat, needsKinds }: OpeningNeeds) => {
  const kinds = new Set(session.game.players[seat].hand.map(cardKind));
  return needsKinds.every((kind) => kinds.has(kind));
};

/** The first seed from `setup.seed` on whose deal the seat's hand holds every needed kind; the original seed if none does. */
export function playableOpeningSeed(setup: SessionSetup, needs: OpeningNeeds): number {
  for (let offset = 0; offset < needs.seedTries; offset += 1) {
    const seed = setup.seed + offset;
    if (handHolds(new EngineSession({ ...setup, seed }), needs)) return seed;
  }
  return setup.seed;
}
