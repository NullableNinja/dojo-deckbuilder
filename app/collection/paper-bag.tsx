// The booster pack as a printed object: a kraft paper bag with a folded, taped top, the Dojo mark and a label. It looks
// the same in both themes (decision 190: the pack is one printed object), so its colours are its own, not theme tokens.
// A series may print its own tape and ink colours and a stamp on the bag (content/editions/second-printing/series.json
// `look`); without one the bag wears the house navy tape and ink.
import type { CSSProperties } from "react";
import type { SeriesLook } from "../career/career";
import "./paper-bag.css";

export function PaperBag({ name, note, size = "md", look = null }: { name: string; note?: string; size?: "sm" | "md" | "lg"; look?: SeriesLook | null }) {
  const style = look ? ({ "--bag-tape": look.tape, "--bag-ink": look.ink } as CSSProperties) : undefined;
  return <span className={`paper-bag paper-bag--${size}`} style={style} data-look={look ? "series" : undefined} aria-hidden="true">
    <span className="paper-bag-fold" />
    <span className="paper-bag-tape" />
    <span className="paper-bag-mark">Dojo<br /><small>Deckbuilder</small></span>
    <b className="paper-bag-label">{name}</b>
    {note && <small className="paper-bag-note">{note}</small>}
    {look && <span className="paper-bag-stamp">{look.stamp}</span>}
    <span className="paper-bag-crimp" />
  </span>;
}
