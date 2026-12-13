// Host capabilities: Statuses, status stacks: apply, remove, read and name them.
// One of the capability adapters that make up Game.host() (engine/effects/host/index.mjs): the interface effect
// programs (engine/effects/effect-program.mjs) use to read and change the game. Each takes the game and returns
// plain functions; none of them reads a card's name or ID.
import { POSITIVE_STATUSES, ZONES } from "./shared.mjs";
import { statusName, statusesOf } from "../status-service.mjs";

export function statusesCapabilities(game) {
  const seat = (id) => game.players[id];
  return {
    statusStacks: (id, name) => game.statusStacks(seat(id), name),
    applyStatus: (run, id, status, amount, options) => game.giveStatus(seat(id), status, amount, { zone: ZONES.includes(options.zone) ? options.zone : null }),
    removeStatus: (run, id, status, amount) => {
      const before = game.statusStacks(seat(id), status);
      game.takeStatus(seat(id), status, amount);
      // Your own effect clearing a negative status from your own fighter ("if you removed a negative status earlier this turn").
      if (id === run.actorId && before > game.statusStacks(seat(id), status) && !POSITIVE_STATUSES.has(statusName(game.statusRules, status))) game.sp().cleansed[id] = true;
    },
    canGainStatus: (id, name) => {
      const player = seat(id);
      if (!player || player.hp <= 0) return false;
      const canonical = statusName(game.statusRules, name);
      return game.host().statusApplicable(id, canonical) && game.statusStacks(player, canonical) < (game.statusRules.caps[canonical] ?? Infinity);
    },
    statusSnapshot: (id) => Object.fromEntries(statusesOf(game.sp().ledger, id).map((token) => [token.name, token.stacks])),
    statusName: (name) => { try { return statusName(game.statusRules, name); } catch { return name; } },
    cleansedThisTurn: (id) => Boolean(game.sp().cleansed[id]),
    /** Whether applying a status now would take (Laminate's reapplication lock refuses it). */
    statusApplicable: (id, name) => statusName(game.statusRules, name) !== "Laminate" || game.sp().ledger.honor >= (game.sp().ledger.seats[id]?.laminateLockedUntilHonor ?? 0),
  };
}
