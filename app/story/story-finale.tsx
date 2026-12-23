// The arc's finale, loaded as one lazy chunk by app/story/story-home.tsx when an arc is won (the Story board's
// first-paint budget): the Night Book page of the act it closed, when it closed one (RT-P3), then the arc complete
// screen. The page is read once per finale; story-home keys this by arc, so each finale starts on its page.
import { useState, type ReactNode } from "react";
import { SagaActFiled } from "./story-act-filed";
import { SagaArcComplete, type ArcCompleteView } from "./story-arc-complete";

export function SagaFinale({ view, onMeet, onForge, onChapters, extra }: { view: ArcCompleteView; onMeet: () => void; onForge: () => void; onChapters: () => void; extra?: ReactNode }) {
  const [pageRead, setPageRead] = useState(false);
  // The act's page stands alone: the run's notes (`extra`) wait for the arc complete screen, inside its paper.
  if (view.filed && !pageRead) return <SagaActFiled page={view.filed} onContinue={() => setPageRead(true)} />;
  return <SagaArcComplete view={view} onMeet={onMeet} onForge={onForge} onChapters={onChapters} extra={extra} />;
}
