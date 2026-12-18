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

/** The first act, in the Saga's order, that is not live yet (its name), or null when every act is (or nothing is staged). */
export function nextComingSoonAct(pkg) {
  const sagaMeta = pkg.meta.saga;
  if (!staged(sagaMeta)) return null;
  return (sagaMeta.acts ?? Object.keys(sagaMeta.actStatus)).find((act) => !actIsLive(sagaMeta, act)) ?? null;
}

/** Throws when a run would start in an arc players may not play (the store's way into a board). */
export function assertLive(pkg, arcId, chapterId) {
  if (!arcLive(pkg, arcId) || pkg.arcOfChapter.get(chapterId) !== arcId) throw new Error(`Story: ${arcId}/${chapterId} is not live (coming soon).`);
}
