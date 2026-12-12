// The brass certification stamp (Paper-Fu's `--pf-brass*` tokens): a Field Commendation, a refined card, the Gold Star
// counter. Brass on paper in light mode, brass on ink in dark mode; never green. Its accessible name says what it means.
import type { ReactNode } from "react";

export function BrassStamp({ label, children }: { label: string; children: ReactNode }) {
  return <span className="workshop-stamp" role="img" aria-label={label}><span aria-hidden="true">{children}</span></span>;
}
