// The Arc Ledger (framework §6.2, SM2-158): every act of the Saga in order, each with its arcs and their chapters, the
// Gold Stars each chapter and arc has paid (read from the Saga's grant keys, so a v1 chapter carried over shows as won
// without stars), the best winning receipt of each chapter, the v1 Archive shelf for acts the package has not written
// yet, and the finale. Pure: reads the package and the Saga, changes neither, names no arc, chapter or act.
import { arcGrantKey, chapterGrantKey, sagaSpine } from "./saga.mjs";

/** The Gold Stars a reward list pays (its forgeMaterial rewards). */
const starsIn = (rewards) => (rewards ?? []).filter((reward) => reward.kind === "forgeMaterial").reduce((sum, reward) => sum + (reward.amount ?? 0), 0);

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

/** A receipt as the Ledger prints it: its case number, rolls, laps, level, bouts won of fought and how they were played. */
export function receiptLine(receipt) {
  if (!receipt) return null;
  const bouts = receipt.bouts ?? [];
  const how = {};
  for (const bout of bouts) how[bout.how ?? "hand"] = (how[bout.how ?? "hand"] ?? 0) + 1;
  return { caseNumber: receipt.caseNumber ?? null, rolls: receipt.rolls ?? 0, laps: receipt.laps ?? 0, level: receipt.level ?? 0, boutsWon: bouts.filter((bout) => bout.won).length, bouts: bouts.length, how };
}

/**
 * The Ledger. `acts` is the Saga's acts in order (`{ id, title }`, from the story data: the package's own acts come
 * first if the list is empty) and `finale` an optional `{ title }`. Each act lists the package's arcs filed under it
 * (`arc.act`) and, for an act with no arcs yet, its Archive shelf entry from v1. Totals count Gold Stars paid and to be
 * paid, and chapters won of playable.
 */
export function arcLedger(pkg, saga, { acts = [], finale = null } = {}) {
  const spine = new Map(sagaSpine(pkg, saga).map((arc) => [arc.id, arc]));
  const paid = (key) => Boolean(saga.grants?.[key]);
  const order = acts.length ? acts : [...new Set([...pkg.arcs.values()].map((arc) => arc.act).filter(Boolean))].map((id) => ({ id, title: null }));
  const arcEntry = (arc) => {
    const saved = saga.arcs?.[arc.id] ?? { chapters: {} };
    const chapters = arc.chapters.map((id, index) => {
      const chapter = pkg.chapters.get(id);
      const record = saved.chapters?.[id] ?? {};
      const stars = starsIn(chapter?.rewards?.firstClear);
      return {
        id, number: index + 1, title: chapter?.title ?? id, playable: Boolean(chapter?.playable), won: Boolean(record.won), fromV1: Boolean(record.fromV1),
        stars: { paid: paid(chapterGrantKey(pkg, id)) ? stars : 0, possible: stars }, shards: saga.shards?.[id] ?? 0, best: receiptLine(record.bestReceipt),
      };
    });
    const arcStars = starsIn(arc.rewards?.onComplete);
    const starsPaid = chapters.reduce((sum, chapter) => sum + chapter.stars.paid, 0) + (paid(arcGrantKey(pkg, arc.id)) ? arcStars : 0);
    const starsPossible = chapters.reduce((sum, chapter) => sum + chapter.stars.possible, 0) + arcStars;
    return {
      id: arc.id, title: arc.title, protagonistId: arc.protagonistId, open: Boolean(spine.get(arc.id)?.open), complete: Boolean(saved.complete),
      stars: { paid: starsPaid, possible: starsPossible, arc: arcStars }, chapters,
    };
  };
  const arcsByAct = new Map();
  for (const id of pkg.meta.saga?.arcs ?? [...pkg.arcs.keys()]) {
    const arc = pkg.arcs.get(id);
    if (arc) arcsByAct.set(arc.act, [...(arcsByAct.get(arc.act) ?? []), arcEntry(arc)]);
  }
  const shelf = new Map((saga.archiveShelf ?? []).map((entry) => [entry.act, entry]));
  const ledgerActs = order.map((act) => {
    const arcs = arcsByAct.get(act.id) ?? [];
    return { id: act.id, title: act.title ?? null, written: arcs.length > 0, arcs, archive: arcs.length ? null : shelf.get(act.id) ?? null };
  });
  const allArcs = ledgerActs.flatMap((act) => act.arcs);
  const allChapters = allArcs.flatMap((arc) => arc.chapters);
  return {
    acts: ledgerActs,
    finale: finale ? { title: finale.title ?? null, written: false } : null,
    totals: {
      starsPaid: allArcs.reduce((sum, arc) => sum + arc.stars.paid, 0), starsPossible: allArcs.reduce((sum, arc) => sum + arc.stars.possible, 0),
      chaptersWon: allChapters.filter((chapter) => chapter.won).length, chaptersPlayable: allChapters.filter((chapter) => chapter.playable).length,
      arcsComplete: allArcs.filter((arc) => arc.complete).length, arcs: allArcs.length,
    },
  };
}
