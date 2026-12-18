// "Your last pack" (P2-03): one compact row above the Pack Counter's hero when a pack's reveal was left unfinished (a
// Back, a reload, a killed tab). Reveal them replays the same ceremony from the career's record and files nothing; Not
// now marks the pack seen. Presentation only: the Pack Counter (app/collection/pack-counter.tsx) owns the state.
import type { PackRecord } from "../career/career";
import { plural } from "../career/career-labels";
import "./last-pack-strip.css";

export function LastPackStrip({ pack, seriesName, onReveal, onNotNow }: { pack: PackRecord; seriesName: string; onReveal: () => void; onNotNow: () => void }) {
  const unseen = `${plural(pack.cards.length, "card")} you haven't seen`;
  return <aside className="last-pack-strip" aria-label={`Your last ${seriesName} pack: ${unseen}.`}>
    <p className="last-pack-strip__copy"><span className="eyebrow">Your last pack</span><b>{unseen}</b></p>
    <div className="last-pack-strip__actions">
      <button type="button" className="button primary" onClick={onReveal}>Reveal them</button>
      <button type="button" className="button ghost" onClick={onNotNow}>Not now</button>
    </div>
  </aside>;
}
