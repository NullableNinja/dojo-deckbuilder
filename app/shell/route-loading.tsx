// The words a lazy page shows while its file loads (the mat, a reference page, the Card Forge). A move that took the
// focused control with it (Take over on a watched reel, a link that left with the old page) leaves focus on <body>
// for as long as the file loads: the loading status takes it, so a keyboard or screen-reader player hears what is
// happening and is never stranded, and the page's heading takes it over when the page arrives (A11Y-D25, A11Y-D29).
// A page nobody has used yet keeps the browser's own start (A11Y-D28).
import { useRef } from "react";
import { useLandFocus } from "../ui/focus-landing";

function RouteLoading({ title, line }: { title: string; line: string }) {
  const status = useRef<HTMLDivElement>(null);
  useLandFocus(status);
  return <div ref={status} className="mat-loading" role="status" tabIndex={-1}><b>{title}</b><span>{line}</span></div>;
}

export const MatLoading = () => <RouteLoading title="Unfolding the mat…" line="Filing your fighter paperwork." />;
/** A reference page's words while its file loads. */
export const PageLoading = () => <RouteLoading title="Pulling the file…" line="The clerk is checking the cabinet." />;
/** The Card Forge's own words while its page loads (the mat's would promise a match). */
export const ForgeLoading = () => <RouteLoading title="Opening the Forge…" line="Laying out the requisition forms." />;
