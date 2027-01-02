// Which Night Book act page a Saga change files (RT-P3): when a completion opens a new act, the act before it is
// closed, and the package's page for that act (package.json `saga.actPages`) is shown before the arc complete screen.
// Pure; the act gates are the engine's (engine/story/saga.mjs actsOpened).
import { actsOpened } from "../../engine/story/saga.mjs";
import { comingSoonLine } from "./story-docket-words.ts";

/** `comingSoon`: when the act this one opens is not playable yet, what is still being written (comingSoonLine); else null. */
export type ActPageView = { act: string; title: string; lines: string[]; comingSoon: string | null };

/** The page of the act a Saga change closed: the act before the first one it opened, when the package writes one. */
export function actPageClosedBy(pkg: any, before: unknown, after: unknown): ActPageView | null { // eslint-disable-line @typescript-eslint/no-explicit-any
  const acts: string[] = pkg.meta.saga?.acts ?? [];
  const first = actsOpened(pkg, before, after)[0];
  const opened = first?.act;
  const closed = opened ? acts[acts.indexOf(opened) - 1] : undefined;
  const page = closed ? pkg.meta.saga?.actPages?.[closed] : undefined;
  return closed && page ? { act: closed, title: page.title, lines: [...page.lines], comingSoon: first.comingSoon ? comingSoonLine(pkg) : null } : null;
}

/** An act line on the arc complete screen (engine actsOpened's entries). */
export type OpenedAct = { act: string; arcs: number; comingSoon?: boolean };

/**
 * The act lines the arc complete screen shows: an act still coming soon is said only when no next lead is offered, so a
 * live case still to play never sits under "coming soon" (UX review, #665). Read from the data; acts that open always show.
 */
export function actNotices(opened: OpenedAct[], hasNextLead: boolean): OpenedAct[] {
  return hasNextLead ? opened.filter((act) => !act.comingSoon) : opened;
}
