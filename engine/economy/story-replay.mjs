/**
 * Story replay pay (packs.json earnRules.storyReplay): what a story chapter's bout pays when it, or its chapter, has
 * paid before. Two counts, the lower share wins:
 * - the chapter's finishes (`meritShares[finishes so far]`; owner, Dec 12: "maybe 1 replay for 50% and then subsequent
 *   replays gain no merit");
 * - the fight's own pays across runs (`slotShares[pays so far]`, lead's calls, Dec 22): each fight of a chapter (its
 *   `slot`, engine/story/spaces.mjs boutSlot) pays in full once, half once, then nothing, whether or not the chapter
 *   was won, so Story pays for its content once over. Wins and losses keep separate counts, so a loss never uses up
 *   the win's pay (a boss lost, then won on a Spare Uniform, pays the win in full). A win that has paid before pays no
 *   Tickets or Stubs.
 * And the act's pay scale (earnRules.storyActs, economy-story-curve.md): every Story bout's Merit is scaled by its
 * chapter's act (`receipt.act`), so an act is priced to its share of the level curve as data. Every act is at 1 today.
 * Part of createEconomy (collection.mjs): a function that takes `e` reads the economy context. Pure.
 */

const count = (value) => Math.max(0, Math.floor(Number(value) || 0));
const shareAt = (shares, index) => shares[Math.min(index, shares.length - 1)] ?? 1;

/**
 * The share a story chapter's bout pays. `key` is the chapter under its event kind and `slotKey` the fight within it
 * and its result (null when the receipt names no slot); both null for any other match.
 */
export function replayShare(e, state, receipt) {
  const rules = e.earn.storyReplay;
  if (!rules?.events?.includes(receipt.event) || typeof receipt.chapter !== "string" || !receipt.chapter) return { key: null, slotKey: null, finishes: 0, slotPays: 0, share: 1, slotShare: 1 };
  const key = `${receipt.event}:${receipt.chapter}`;
  // A chapter won before the career counted finishes is known to its mode: the receipt says so (`finishedBefore`).
  const finishes = Math.max(count(state.storyFinishes?.[key]), count(receipt.finishedBefore));
  const chapterShare = shareAt(rules.meritShares ?? [1], finishes);
  const slotKey = typeof receipt.slot === "string" && receipt.slot ? `${key}:${receipt.slot}:${receipt.result === "win" ? "win" : "loss"}` : null;
  const slotPays = slotKey ? count(state.storySlots?.[slotKey]) : 0;
  const slotShare = slotKey ? shareAt(rules.slotShares ?? [1], slotPays) : 1;
  return { key, slotKey, finishes, slotPays, share: Math.min(chapterShare, slotShare), slotShare };
}

/**
 * What a story chapter's bouts pay now if won, as a share of their Merit (1 for a chapter never finished): with
 * `slot`, that fight's own share too.
 */
export function chapterReplayShare(e, state, event, chapter, finishedBefore = 0, slot = undefined) {
  const { replayShare } = e;
  return replayShare(state, { event, chapter, finishedBefore, result: "win", ...(slot ? { slot } : {}) }).share;
}

/** The Merit scale of a story bout's act (earnRules.storyActs.acts[act].payScale); 1 for any other match or act. */
export function storyActScale(e, receipt) {
  if (!e.earn.storyReplay?.events?.includes(receipt.event) || typeof receipt.act !== "string") return 1;
  const scale = Number(e.earn.storyActs?.acts?.[receipt.act]?.payScale);
  return Number.isFinite(scale) && scale >= 0 ? scale : 1;
}

/**
 * What a story bout would pay if won, as a share of its unscaled Merit, by the same two rules the payroll applies (the
 * replay share and the act's scale): the bout card's forecast, so it can never promise more or less than the receipt.
 */
export function storyBoutShare(e, state, event, chapter, finishedBefore = 0, slot = undefined, act = undefined) {
  const { replayShare, storyActScale } = e;
  const receipt = { event, chapter, finishedBefore, result: "win", ...(slot ? { slot } : {}), ...(act ? { act } : {}) };
  const replay = replayShare(state, receipt).share;
  const scale = storyActScale(receipt);
  return { replay, act: scale, share: replay * scale };
}

/** The career's fight pays with one more for `slotKey`. */
export const countSlotPay = (slots, slotKey) => ({ ...(slots ?? {}), [slotKey]: count(slots?.[slotKey]) + 1 });
