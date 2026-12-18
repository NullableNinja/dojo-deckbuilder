// The one reader of World Changes for every mode (framework §1.3): the Job Board, the Corporate Ladder, banter, the
// mat's location backdrops and Home read the Saga's world through these functions and gate their own data on it
// (`requires: { worldFlag: "world.<name>" }`). No mode reads the Saga save itself, and no code names a flag. Small and
// framework-free on purpose: importing it never pulls in the story engine.

const EMPTY = /* @__PURE__ */ Object.freeze({ flags: Object.freeze([]), variants: Object.freeze({}), pinned: Object.freeze([]), bulletins: Object.freeze([]) });

/** The world part of a Saga save, from the save object or its stored JSON text; an unreadable save is an empty world. */
export function worldState(save) {
  let saga = save;
  if (typeof save === "string") { try { saga = JSON.parse(save); } catch { saga = null; } }
  const world = saga && typeof saga === "object" ? saga.world : null;
  if (!world || typeof world !== "object") return EMPTY;
  const list = (value) => (Array.isArray(value) ? value.filter((entry) => typeof entry === "string") : []);
  return {
    flags: list(world.flags), pinned: list(world.pinned),
    variants: world.variants && typeof world.variants === "object" ? world.variants : {},
    bulletins: Array.isArray(world.bulletins) ? world.bulletins.filter((entry) => entry && typeof entry.id === "string") : [],
  };
}

/** The world flags set so far. */
export const worldFlags = (save) => new Set(worldState(save).flags);

/** The variant a World Change gave a location (its backdrop's other look), or null. */
export const worldVariant = (save, location) => worldState(save).variants[location] ?? null;

/**
 * Whether a piece of content gated on the world may show: no `requires`, or every `worldFlag` it names is set and no
 * `notWorldFlag` is. A list of flags (`worldFlag: ["a", "b"]`) needs all of them.
 */
export function worldAllows(requires, flags) {
  if (!requires) return true;
  const all = (value) => (Array.isArray(value) ? value : value ? [value] : []);
  return all(requires.worldFlag).every((flag) => flags.has(flag)) && !all(requires.notWorldFlag).some((flag) => flags.has(flag));
}
