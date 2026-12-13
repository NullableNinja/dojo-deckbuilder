// Game.host(): the interface effect programs use to read and change a game, composed from capability adapters.
// A new host capability goes into the adapter it belongs to (or a new adapter listed here), not into game.mjs.
import { seatsCapabilities } from "./seats.mjs";
import { statusesCapabilities } from "./statuses.mjs";
import { strikeCapabilities } from "./strike.mjs";
import { zonesCapabilities } from "./zones.mjs";
import { durabilityCapabilities } from "./durability.mjs";
import { sceneCapabilities } from "./scene.mjs";
import { combosCapabilities } from "./combos.mjs";

/** Every host capability for this game (no two adapters name the same capability). */
export function composeHost(game) {
  return {
    ...seatsCapabilities(game),
    ...statusesCapabilities(game),
    ...strikeCapabilities(game),
    ...zonesCapabilities(game),
    ...durabilityCapabilities(game),
    ...sceneCapabilities(game),
    ...combosCapabilities(game),
  };
}
