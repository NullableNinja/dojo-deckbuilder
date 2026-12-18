// Sensei's Review: after a match, replay its tape (app/replay/replay-tape.ts) and look at each of your decisions next
// to what else the engine would have allowed at that moment. It reports the few that cost the most HP (or a Belt, or Focus), and one
// moment worth framing. Uses the engine's own previews on private copies; nothing here decides a rule.
import type { EngineAction, EngineGame, SavedSession } from "../mat/engine-session.ts";
import { eventsOf, replayTapeWatching, type BeforeDecision } from "../replay/replay-tape.ts";
import { incomingAttack, livePreviews } from "../mat/mat-view.ts";
import { sessionCardName } from "../mat/session-card-name.ts";

type ReviewNote = {
  kind: "block" | "unthrown" | "promotion" | "focus" | "praise-hit" | "praise-block";
  round: number;
  /** The decision this note is about (its index in the saved decisions), for jumping there in a replay. */
  at: number;
  /** HP (or HP-equivalent) at stake; notes are ranked by it. */
  weight: number;
  title: string;
  text: string;
};

type Names = { card: (catalogId: string) => string };

const handName = (game: EngineGame, seat: number, instanceId: string | undefined) => game.players[seat].hand.find((card) => card.instanceId === instanceId)?.name ?? "a card";

/**
 * Looks at every decision of the reviewed seat. Returns the top notes (most costly first) and the best moment.
 * At most three notes, one per round (owner decision 113). A praised hit needs 5+ damage, the same bar the Instant
 * Replay reel uses for a big hit (app/replay/replay-reel.ts).
 */
export function senseiReview(saved: SavedSession, seat = saved.setup.humanSeats[0] ?? 0, names?: Names): { notes: ReviewNote[]; praise: ReviewNote | null } {
  const notes: ReviewNote[] = [];
  const praises: ReviewNote[] = [];
  let boughtThisTurn = 0;
  // Each decision is weighed against the table it found, before it is replayed.
  const weigh: BeforeDecision = (decision, at, game) => {
    const belts = game.definition.progression.belts;
    game.advanceAutomaticEvents();
    const pending = game.pendingChoice;
    const mine = pending ? pending.playerId === seat : game.activePlayer === seat;
    if (mine) {
      if (pending && (pending.kind === "defense" || pending.kind === "reaction") && decision.kind === "choice") {
        // A strike was coming: compare the HP it cost with the best answer in hand.
        const previews = livePreviews(game, seat);
        const costOf = (optionId: string) => optionId === "pass" ? previews.takeTheHit?.amount ?? null : previews.byCard[optionId]?.amount ?? null;
        const chosen = costOf(decision.optionId);
        const answers = pending.options.map((option) => ({ id: option.id, cost: costOf(option.id) })).filter((entry): entry is { id: string; cost: number } => entry.cost !== null);
        const best = answers.reduce<{ id: string; cost: number } | null>((low, entry) => !low || entry.cost < low.cost ? entry : low, null);
        const incoming = incomingAttack(game, seat)?.name;
        if (chosen !== null && best && best.id !== decision.optionId && chosen - best.cost >= 2) {
          notes.push({ kind: "block", round: game.round, at, weight: chosen - best.cost, title: `Round ${game.round} · a block left in hand`, text: `You took ${chosen}${incoming ? ` from ${incoming}` : ""}. ${handName(game, seat, best.id)} would have held it to ${best.cost}.` });
        }
        const unblocked = previews.takeTheHit?.amount ?? 0;
        if (chosen !== null && decision.optionId !== "pass" && unblocked - chosen >= 4) {
          praises.push({ kind: "praise-block", round: game.round, at, weight: unblocked - chosen, title: `Round ${game.round} · the save of the match`, text: `${handName(game, seat, decision.optionId)} turned a ${unblocked}-damage strike into ${chosen}.` });
        }
      } else if (!pending && decision.kind === "action") {
        const legal = game.getLegalActions(seat);
        if (decision.action.type === "purchase") boughtThisTurn += 1;
        if (decision.action.type === "pass" && game.phase === "Yell") {
          // Ending Yell with Attacks that would have landed.
          const previews = livePreviews(game, seat);
          const open = Object.entries(previews.byCard).filter(([, line]) => line.amount > 0).sort((a, b) => b[1].amount - a[1].amount);
          if (open.length) {
            const total = open.reduce((sum, [, line]) => sum + line.amount, 0);
            notes.push({ kind: "unthrown", round: game.round, at, weight: total, title: `Round ${game.round} · Attacks left unthrown`, text: `You ended Yell holding ${open.map(([id]) => handName(game, seat, id)).join(" and ")}, worth about ${total} damage against an open guard. Attacks you keep are discarded at Hide anyway.` });
          }
        }
        if (decision.action.type === "pass" && game.phase === "Ascend") {
          if (legal.some((action: EngineAction) => action.type === "promote")) {
            const next = belts[game.players[seat].beltIndex + 1]?.name ?? "the next";
            notes.push({ kind: "promotion", round: game.round, at, weight: 4, title: `Round ${game.round} · a promotion left on the desk`, text: `You finished Ascend able to promote to ${next} Belt. A Belt's reward is permanent, and the next exam starts sooner.` });
          }
          const buys = legal.filter((action: EngineAction) => action.type === "purchase");
          const focus = game.players[seat].focus;
          if (!boughtThisTurn && buys.length && focus >= 3) {
            const pick = buys.map((action: EngineAction) => game.market.find((card) => card.instanceId === action.cardId)).filter(Boolean).sort((a, b) => game.purchaseCost(game.players[seat], b!) - game.purchaseCost(game.players[seat], a!))[0];
            notes.push({ kind: "focus", round: game.round, at, weight: Math.min(3, focus / 2), title: `Round ${game.round} · Focus left in the drawer`, text: `You ended Ascend with ${focus} Focus and bought nothing${pick ? `; ${pick.name} was in reach` : ""}. Focus resets to 0 at Hide.` });
          }
          boughtThisTurn = 0;
        }
      }
    }
  };
  const played = replayTapeWatching(saved, weigh);
  if (!played) return { notes: [], praise: null };
  const { game, tape } = played;
  // Cards are named as the match's own printing dealt them, unless the caller names them itself.
  const cardName = names?.card ?? ((catalogId: string) => sessionCardName(game, catalogId));
  tape.records.forEach((record, at) => {
    const round = record.status.round;
    for (const event of eventsOf(played, at)) {
      if (event.type === "attack" && event.attacker === seat && Number(event.damage) >= 5) {
        praises.push({ kind: "praise-hit", round: Number(event.round) || round, at, weight: Number(event.damage), title: `Round ${Number(event.round) || round} · the hit of the match`, text: `${cardName(String(event.card))} landed for ${event.damage}${event.zone ? ` ${String(event.zone).toLowerCase()}` : ""}.` });
      }
    }
  });
  // A habit (the same missed promotion or idle Focus turn after turn) is one note that says how long it lasted.
  const folded: ReviewNote[] = [];
  for (const note of notes) {
    const habit = note.kind === "promotion" || note.kind === "focus" || note.kind === "unthrown" ? folded.find((entry) => entry.kind === note.kind) : undefined;
    if (!habit) { folded.push({ ...note }); continue; }
    habit.weight += note.weight / 2;
    habit.text = habit.text.replace(/( It happened in \d+ rounds\.)?$/, ` It happened in ${(habit.text.match(/in (\d+) rounds/)?.[1] ? Number(habit.text.match(/in (\d+) rounds/)![1]) : 1) + 1} rounds.`);
  }
  const ranked = folded.sort((a, b) => b.weight - a.weight || a.round - b.round);
  // One note per round, so the review does not dwell on a single bad turn.
  const seen = new Set<number>();
  const top = ranked.filter((note) => !seen.has(note.round) && seen.add(note.round)).slice(0, 3).sort((a, b) => a.round - b.round);
  // Ties go to the earlier moment, and a save goes before a hit of the same decision (the order they happened in).
  const hitLast = (note: ReviewNote) => (note.kind === "praise-hit" ? 1 : 0);
  const praise = praises.sort((a, b) => b.weight - a.weight || a.at - b.at || hitLast(a) - hitLast(b))[0] ?? null;
  return { notes: top, praise };
}
