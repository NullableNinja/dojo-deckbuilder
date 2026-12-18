// A long reference block folded on a phone: one disclosure whose summary is the block's own heading, so a folded page
// still scans, and opens in place with a tap. On a wider screen the block shows as it is. The fold is the Ladder's
// one-line fold (app/ladder/ladder.css field-notes-fold) made reusable: a paper strip, a 44px summary, tokens only.
import type { ReactNode } from "react";
import { useMediaQuery } from "./use-media-query";
import "./phone-fold.css";

/** Phones: the width the page-length budget is held at (scripts/measure/phone-budget.mjs, 360 and 390). */
export const PHONE_FOLD_QUERY = "(max-width: 600px)";

/** `title` is the folded block's heading; `hint` a short note after it ("8 steps", "worked example"). */
export function PhoneFold({ title, hint, className, children }: { title: ReactNode; hint?: ReactNode; className?: string; children: ReactNode }) {
  const phone = useMediaQuery(PHONE_FOLD_QUERY);
  if (!phone) return <>{children}</>;
  return <details className={`phone-fold${className ? ` ${className}` : ""}`}>
    <summary><span>{title}</span>{hint && <small>{hint}</small>}</summary>
    <div className="phone-fold-body">{children}</div>
  </details>;
}
