// What players may play (owner, Dec 18: "lock anything after act 1 and anything incomplete"): one gate over a content
// flag. A Story package stages its acts in `saga.actStatus` (act name to "live" or "coming-soon") and each arc
// says its own `status`. An arc is live when both say "live"; anything unsaid is coming soon, so new content starts
// locked. A package that stages nothing (a fork's, a test fixture) is all live. Never branches on an act or arc id.
// Pure.

const LIVE = "live";

/** Whether a package stages its acts at all (`saga.actStatus`); an unstaged package is all live. */
const staged = (sagaMeta) => Boolean(sagaMeta?.actStatus);

/** Whether an act is live in a package's saga block. */
export const actIsLive = (sagaMeta, act) => !staged(sagaMeta) || sagaMeta.actStatus[act] === LIVE;

/** Whether an arc (its raw file) is live: its act is live and the arc says so. */
export const arcIsLive = (sagaMeta, arc) => Boolean(arc) && (!staged(sagaMeta) || (arc.status === LIVE && actIsLive(sagaMeta, arc.act)));

/** Whether an indexed package's arc is live. */
export const arcLive = (pkg, arcId) => arcIsLive(pkg.meta.saga, pkg.arcs.get(arcId));

/**
 * The act of the first arc, in the Saga's order, that is not live yet (its name): an act that ships case by case is
 * still the one coming soon until its last case is live. Null when every arc is live (or nothing is staged).
 */
export function nextComingSoonAct(pkg) {
  if (!staged(pkg.meta.saga)) return null;
  const order = pkg.meta.saga.arcs ?? [...pkg.arcs.keys()];
  return pkg.arcs.get(order.find((id) => pkg.arcs.has(id) && !arcLive(pkg, id)))?.act ?? null;
}

/**
 * What is still being written once every live case is filed: the next act coming soon (`act`) and, when the act
 * named by nextComingSoonAct is already live with only its side cases left to ship (`path: "side"`), that act as
 * `sidesOf`, so the words name both. Null when nothing is staged or every arc is live. Read from the data alone.
 */
export function comingSoonPending(pkg) {
  const act = nextComingSoonAct(pkg);
  if (!act) return null;
  const meta = pkg.meta.saga;
  const waiting = [...pkg.arcs.values()].filter((arc) => arc.act === act && !arcLive(pkg, arc.id));
  if (!actIsLive(meta, act) || !waiting.every((arc) => arc.path === "side")) return { act, sidesOf: null };
  const order = meta.arcs ?? [...pkg.arcs.keys()];
  const later = order.map((id) => pkg.arcs.get(id)).find((arc) => arc && !actIsLive(meta, arc.act));
  return { act: later?.act ?? null, sidesOf: act };
}

/** Throws when a run would start in an arc players may not play (the store's way into a board). */
export function assertLive(pkg, arcId, chapterId) {
  if (!arcLive(pkg, arcId) || pkg.arcOfChapter.get(chapterId) !== arcId) throw new Error(`Story: ${arcId}/${chapterId} is not live (coming soon).`);
}

/** Whether a saved run is in an arc players may not play now. */
const lockedRun = (pkg, run) => Boolean(run?.arcId) && !arcLive(pkg, run.arcId);

/**
 * Closes every saved run in a case now coming soon (the run on the board, the arc run parked behind a night, parked
 * nights), each with a "case-reassigned" receipt marked `comingSoon`, so the Story home can say so once. Grants already
 * made stay. The Saga unchanged when nothing is in a locked case.
 */
export function closeComingSoonRuns(pkg, saga) {
  const nights = Object.entries(saga.parkedNights ?? {});
  const closed = [saga.run, saga.parkedRun, ...nights.map(([, run]) => run)].filter((run) => lockedRun(pkg, run));
  if (!closed.length) return saga;
  const receipts = closed.map((run) => ({ kind: "case-reassigned", arcId: run.arcId, chapterId: run.chapterId, seed: run.seed, comingSoon: true, noticed: false }));
  return {
    ...saga, run: lockedRun(pkg, saga.run) ? null : saga.run, parkedRun: lockedRun(pkg, saga.parkedRun) ? null : saga.parkedRun,
    parkedNights: Object.fromEntries(nights.filter(([, run]) => !lockedRun(pkg, run))), receipts: [...(saga.receipts ?? []), ...receipts],
  };
}

/** The closed run the Story home has not told the player about yet (its arc), or null. */
export const comingSoonNotice = (saga) => (saga.receipts ?? []).find((receipt) => receipt.comingSoon && !receipt.noticed) ?? null;

/** Marks every coming-soon closure as told, so the notice shows once. */
export const noticeShown = (saga) => ({ ...saga, receipts: (saga.receipts ?? []).map((receipt) => (receipt.comingSoon ? { ...receipt, noticed: true } : receipt)) });
