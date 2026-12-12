// Idea 6, Lost & Found (dev only): once a day a coworker's opened pack is shown face up, then turned face down and
// shuffled; you spend one claim slip to take one card blind. Real Second Printing card faces and rarities; the "pack"
// is a seeded pick from the catalog (one Rare or better guaranteed), not the pack opener.
import { useMemo, useState } from "react";
import { DECK_CARDS, pickSome, seededRng } from "./engine-bouts.ts";
import { RealFace } from "./parts.tsx";

const DAY = 20261212;
const COWORKERS = ["Desk 4B", "the Mailroom", "Night Audit", "Facilities", "Legal (2nd floor)"];

export default function LostFound() {
  const pack = useMemo(() => {
    const rare = pickSome(DECK_CARDS.filter((card) => card.rarity && card.rarity !== "Common" && card.rarity !== "Uncommon"), 1, DAY)[0];
    const rest = pickSome(DECK_CARDS.filter((card) => card !== rare), 4, DAY + 1);
    return [rare, ...rest].filter(Boolean).map((card) => card.catalogId);
  }, []);
  const from = COWORKERS[Math.floor(seededRng(DAY)() * COWORKERS.length)];
  const [stage, setStage] = useState<"look" | "shuffled" | "claimed">("look");
  const [order, setOrder] = useState(pack);
  const [claimed, setClaimed] = useState<number | null>(null);
  const [slips, setSlips] = useState(3);

  const shuffle = () => { setOrder(pickSome(pack, pack.length, DAY + 7)); setStage("shuffled"); };
  const claim = (index: number) => { setClaimed(index); setSlips(slips - 1); setStage("claimed"); };

  return <>
    <section className="il-sheet il-sheet--clip" aria-labelledby="lf-title">
      <span className="il-tape" aria-hidden="true" />
      <h2 id="lf-title">Lost & Found</h2>
      <p className="il-small">{stage === "look" ? `Left on the copier by ${from}: one opened pack. Have a look, then it goes in the tray face down.` : stage === "shuffled" ? "Face down and shuffled. Spend one claim slip to take one." : "Claimed. The other four go back to the copier."}</p>
      <p className="il-small"><b>Claim slips:</b> <span aria-hidden="true">{"▮".repeat(slips)}{"▯".repeat(3 - slips)}</span> {slips} of 3 <span className="il-muted">(one per three bouts filed)</span></p>
      <ul className="lf-tray" aria-label="The pack">
        {order.map((id, index) => {
          const faceUp = stage === "look" || (stage === "claimed");
          const mine = stage === "claimed" && claimed === index;
          return <li key={`${id}-${index}`} className={`lf-slot${mine ? " is-mine" : ""}${stage === "claimed" && !mine ? " is-left" : ""}`}>
            {stage === "shuffled"
              ? <button type="button" className="lf-back" onClick={() => claim(index)} aria-label={`Claim card ${index + 1} of ${order.length}`}><span>Inter-office</span></button>
              : faceUp && <RealFace catalogId={id} width={120} />}
            {mine && <span className="il-stamp il-stamp--brass lf-claim">Claimed</span>}
          </li>;
        })}
      </ul>
      <div className="il-actions">
        {stage === "look" && <button type="button" className="il-btn il-btn--primary il-btn--wide" onClick={shuffle}>Turn them over</button>}
        {stage === "claimed" && <button type="button" className="il-btn" onClick={() => { setStage("look"); setOrder(pack); setClaimed(null); }} disabled={slips <= 0}>Tomorrow's tray (demo)</button>}
      </div>
    </section>
    <p className="il-small il-muted">One tray a day, the same for everyone, like the Daily Bout. The claimed card goes into the collection; a duplicate shreds into Series progress as usual.</p>
  </>;
}
