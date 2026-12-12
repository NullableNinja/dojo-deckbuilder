// The Story engine's shared contract: the small pieces several of its modules need, kept in one dependency-free leaf
// so the modules no longer import each other in a circle (the Ledger and the Saga; the board, the spaces and the
// effects).
//
// - `betterReceipt`: which winning receipt a chapter keeps (the Saga files it, the Arc Ledger shows it).
// - `spaceResolvers`: what the peg does on a space (landOn, passOver, enterStart) and how a bout is queued
//   (queueBout). spaces.mjs owns them and files them here when it loads; the board walks the peg and the effects queue
//   bouts through this table, so neither imports spaces.mjs. Every chapter run loads spaces.mjs (chapter-run.mjs), so
//   the table is full before the first move. Pure and framework-free; names no chapter, space or card.

/**
 * Which of two winning receipts is the better one to keep: fewer rolls, then a higher level, then fewer bouts lost, then
 * fewer laps. The first wins a tie, so a later run of the same quality does not replace the record.
 */
export function betterReceipt(kept, candidate) {
  if (!kept) return candidate ?? null;
  if (!candidate) return kept;
  const lost = (receipt) => (receipt.bouts ?? []).filter((bout) => !bout.won).length;
  const order = [(receipt) => receipt.rolls, (receipt) => -receipt.level, lost, (receipt) => receipt.laps];
  for (const measure of order) {
    const difference = (measure(candidate) ?? 0) - (measure(kept) ?? 0);
    if (difference) return difference < 0 ? candidate : kept;
  }
  return kept;
}

const NOT_LOADED = (name) => () => { throw new Error(`engine/story: ${name} was called before spaces.mjs loaded`); };

/** The space resolvers, filed by spaces.mjs at load. */
export const spaceResolvers = {
  landOn: NOT_LOADED("landOn"),
  passOver: NOT_LOADED("passOver"),
  enterStart: NOT_LOADED("enterStart"),
  queueBout: NOT_LOADED("queueBout"),
};

/** Files the space resolvers (spaces.mjs calls it once, when it loads). */
export const fileSpaceResolvers = (resolvers) => { Object.assign(spaceResolvers, resolvers); };
