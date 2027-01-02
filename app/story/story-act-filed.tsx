// The Night Book page that closes an act (RT-P3, docs/decisions/story-retention.md): Ida's entry for the act just
// filed, its words from the package (package.json `saga.actPages`), stamped Filed, with one docked step on to the arc
// complete screen. Loaded lazily by app/story/story-home.tsx only when a completion opens a new act.
import { useEffect, useRef } from "react";

import type { ActPageView } from "./story-act-page.ts";
import { COMING_SOON_NEXT_STEP } from "./story-docket-words.ts";
import { scrollPageTo } from "../ui/page-scroll";

export function SagaActFiled({ page, onContinue }: { page: ActPageView; onContinue: () => void }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  // The page reads from its top: the screen scrolls there and focus moves to the heading.
  useEffect(() => { scrollPageTo(0); headingRef.current?.focus({ preventScroll: true }); }, []);
  return <section className="saga-act-filed" aria-labelledby="saga-act-filed-title">
    <div className="saga-act-filed-paper">
      <header className="saga-act-filed-head">
        <span className="saga-eyebrow">Night Book · Act {page.act}</span>
        <h1 id="saga-act-filed-title" ref={headingRef} tabIndex={-1}>{page.title}</h1>
        <b className="saga-act-filed-stamp" aria-hidden="true">Filed</b>
      </header>
      {page.lines.map((line) => <p key={line}>{line}</p>)}
    </div>
    <div className="saga-sheet-actions is-docked">
      {page.comingSoon && <p className="saga-note is-on-ink">{page.comingSoon}. {COMING_SOON_NEXT_STEP}.</p>}
      <button type="button" className="saga-primary" onClick={onContinue}>Continue</button>
    </div>
  </section>;
}
