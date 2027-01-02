// The words of "Next on the docket" (SM2-160): the engine's next step (engine/story/saga.mjs nextOnDocket) as Home's
// line and the place it links to. Pure; app/story/story-docket.ts feeds it the package outline and this device's save.
import { comingSoonPending } from "../../engine/story/availability.mjs";
import { alignArcs, nextOnDocket, parseSaga, sagaSpine } from "../../engine/story/saga.mjs";
import type { SiteRoute } from "../shell/routing";
import { chapterLabel } from "./story-chapter-label.ts";

/**
 * What is still being written, in the player's words (one source for Home's line and the receipt's note): the next
 * act, and the side cases of an act whose key line is filed, when those are still coming ("Act IV side cases and
 * Act V: coming soon").
 */
export function comingSoonWords(pending: { act: string | null; sidesOf: string | null } | null): string | null {
  if (!pending) return null;
  const parts = [pending.sidesOf ? `Act ${pending.sidesOf} side cases` : null, pending.act ? `Act ${pending.act}` : null].filter(Boolean);
  return parts.length ? `${parts.join(" and ")}: coming soon` : null;
}

/** The step offered beside "coming soon", in every place that says it (the receipt, the act page, the arc complete screen, Home). */
export const COMING_SOON_NEXT_STEP = "Replay a filed case while it is written";

/** What the package still has coming, in the player's words, read from the package alone; null when nothing is staged. */
export function comingSoonLine(pkg: any): string | null { // eslint-disable-line @typescript-eslint/no-explicit-any
  return comingSoonWords(comingSoonPending(pkg));
}

/** `state`: the line in a word or two, for a place too small for the title (Home's Story medallion, app-feel); `line` stays whole for screen readers there. */
export type Docket = { line: string; state: string; detail: string | null; route: SiteRoute; fighterId: string | null; inProgress: boolean };

/**
 * The act an arc opens for the player, when nothing in that act has been played yet and it is not the Saga's first act
 * (RT-P4: Home says "Act II is open" the first time it points into a new act); otherwise null. Read from the spine.
 */
function actJustOpened(pkg: any, saga: any, arcId: string): string | null { // eslint-disable-line @typescript-eslint/no-explicit-any
  const spine: { id: string; won: number; complete: boolean }[] = sagaSpine(pkg, saga);
  const actOf = (id: string): string | undefined => pkg.arcs.get(id)?.act;
  const act = actOf(arcId);
  if (!act || act === actOf(spine[0]?.id)) return null;
  return spine.some((arc) => actOf(arc.id) === act && (arc.won > 0 || arc.complete)) ? null : act;
}

/** The docket line for a Saga save (its stored JSON text). */
export function docketFor(pkg: any, text: string | null): Docket { // eslint-disable-line @typescript-eslint/no-explicit-any
  const saga = alignArcs(pkg, parseSaga(text));
  const next = nextOnDocket(pkg, saga);
  // Every live case filed: name the act still being written and point at the cases to replay, never into it.
  const soon = next.kind === "caught-up" ? comingSoonWords(next.pending) : null;
  if (soon) return { line: soon, state: "Coming soon", detail: COMING_SOON_NEXT_STEP, route: { page: "campaigns", story: {} }, fighterId: null, inProgress: false };
  if (next.kind === "caught-up") return { line: "Every written chapter is filed", state: "All filed", detail: "More are being written", route: { page: "campaigns", story: { view: "ledger" } }, fighterId: null, inProgress: false };
  const arc = pkg.arcs.get(next.arcId);
  const title = chapterLabel(arc?.chapters ?? [], next.chapterId, pkg.chapters.get(next.chapterId)?.title ?? next.chapterId);
  if (next.kind === "run" || next.kind === "night") {
    const snap = next.snapshot;
    return { line: next.kind === "night" ? `Continue tonight's Night Shift: ${title}` : `Continue ${title}`, state: next.kind === "night" ? "Night Shift" : "In progress", detail: snap ? `Lap ${snap.lap} · ${snap.hp}/${snap.maxHp} HP · level ${snap.level}` : null, route: { page: "campaigns", story: { view: "board" } }, fighterId: arc?.protagonistId ?? null, inProgress: true };
  }
  const opened = actJustOpened(pkg, saga, next.arcId);
  return { line: opened ? `Act ${opened} is open: ${title}` : `Next on the docket: ${title}`, state: opened ? `Act ${opened} open` : "Next case", detail: arc?.title ?? null, route: { page: "campaigns", story: {} }, fighterId: arc?.protagonistId ?? null, inProgress: false };
}

