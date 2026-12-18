// Which Night Book act page a Saga change files (RT-P3): when a completion opens a new act, the act before it is
// closed, and the package's page for that act (package.json `saga.actPages`) is shown before the arc complete screen.
// Pure; the act gates are the engine's (engine/story/saga.mjs actsOpened).
import { actsOpened } from "../../engine/story/saga.mjs";

export type ActPageView = { act: string; title: string; lines: string[] };

/** The page of the act a Saga change closed: the act before the first one it opened, when the package writes one. */
export function actPageClosedBy(pkg: any, before: unknown, after: unknown): ActPageView | null { // eslint-disable-line @typescript-eslint/no-explicit-any
  const acts: string[] = pkg.meta.saga?.acts ?? [];
  const opened = actsOpened(pkg, before, after)[0]?.act;
  const closed = opened ? acts[acts.indexOf(opened) - 1] : undefined;
  const page = closed ? pkg.meta.saga?.actPages?.[closed] : undefined;
  return closed && page ? { act: closed, title: page.title, lines: [...page.lines] } : null;
}
