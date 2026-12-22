// The Story home's one-time notice for a saved run closed because its case is coming soon (engine/story/availability.mjs
// closeComingSoonRuns): which case, that what was earned is kept, and what is playable now. Shown once: it marks
// itself told as it appears, and stays up until the player leaves the page.
import { useEffect, useRef, useState } from "react";
import { comingSoonNotice, noticeShown } from "../../engine/story/availability.mjs";
import { navigate } from "../shell/routing";
import { commitSaga, type Saga } from "./story-store.ts";
import type { RunEnv } from "./story-view.ts";

export function ClosedRunNotice({ env, saga }: { env: RunEnv; saga: Saga }) {
  const [notice] = useState(() => comingSoonNotice(saga));
  const [open, setOpen] = useState(true);
  const ref = useRef<HTMLElement>(null);
  // Closing unmounts the notice under the focus: hand focus to the arc's heading (tabIndex -1) first, never to <body>.
  const replay = () => { ref.current?.closest(".saga-arcs")?.querySelector<HTMLElement>("h1")?.focus(); setOpen(false); };
  useEffect(() => { if (notice) commitSaga((stored) => noticeShown(stored) as Saga); }, [notice]);
  if (!notice || !open) return null;
  const arc = env.pkg.arcs.get(notice.arcId);
  return <section ref={ref} className="saga-act-opened saga-closed-notice" role="status">
    <p><b>Act {arc?.act ?? ""}: coming soon</b> Your saved run in {arc?.title ?? "that case"} was closed; anything you earned is kept.</p>
    <div className="saga-closed-actions">
      <button type="button" className="saga-ghost" onClick={replay}>Replay a case</button>
      <button type="button" className="saga-ghost" onClick={() => navigate({ page: "fieldtest" })}>Corporate Ladder</button>
    </div>
  </section>;
}
