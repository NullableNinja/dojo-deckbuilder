// The words of "Next on the docket" (SM2-160): the engine's next step (engine/story/saga.mjs nextOnDocket) as Home's
// line and the place it links to. Pure; app/story/story-docket.ts feeds it the package outline and this device's save.
import { alignArcs, nextOnDocket, parseSaga } from "../../engine/story/saga.mjs";
import type { SiteRoute } from "../shell/routing";
import { chapterLabel } from "./story-chapter-label.ts";

export type Docket = { line: string; detail: string | null; route: SiteRoute; fighterId: string | null; inProgress: boolean };

/** The docket line for a Saga save (its stored JSON text). */
export function docketFor(pkg: any, text: string | null): Docket { // eslint-disable-line @typescript-eslint/no-explicit-any
  const next = nextOnDocket(pkg, alignArcs(pkg, parseSaga(text)));
  if (next.kind === "caught-up") return { line: "Every written chapter is filed", detail: "More are being written", route: { page: "campaigns", story: { view: "ledger" } }, fighterId: null, inProgress: false };
  const arc = pkg.arcs.get(next.arcId);
  const title = chapterLabel(arc?.chapters ?? [], next.chapterId, pkg.chapters.get(next.chapterId)?.title ?? next.chapterId);
  if (next.kind === "run" || next.kind === "night") {
    const snap = next.snapshot;
    return { line: next.kind === "night" ? `Continue tonight's Night Shift: ${title}` : `Continue ${title}`, detail: snap ? `Lap ${snap.lap} · ${snap.hp}/${snap.maxHp} HP · level ${snap.level}` : null, route: { page: "campaigns", story: { view: "board" } }, fighterId: arc?.protagonistId ?? null, inProgress: true };
  }
  return { line: `Next on the docket: ${title}`, detail: arc?.title ?? null, route: { page: "campaigns", story: {} }, fighterId: arc?.protagonistId ?? null, inProgress: false };
}

