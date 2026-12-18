// The Card Inspector's card column and its Copy ID control, kept beside app/cards/card-inspector.tsx so that dialog
// reads as its layout. Only the inspector imports this, so it loads in the inspector's lazy chunk.
import { useRef, useState, type ReactNode } from "react";

/** Copies the catalog ID; where the clipboard is refused, selects the ID's text so the player can copy it by hand. */
export function useCopyCatalogId(catalogId: string) {
  const catalogCode = useRef<HTMLElement>(null);
  const [copiedId, setCopiedId] = useState("");
  const copyId = async () => {
    try { await navigator.clipboard.writeText(catalogId); setCopiedId(catalogId); }
    catch { selectContents(catalogCode.current); }
  };
  return { catalogCode, copied: copiedId === catalogId, copyId };
}

function selectContents(element: HTMLElement | null) {
  if (!element) return;
  element.focus();
  const range = document.createRange();
  range.selectNodeContents(element);
  const selected = window.getSelection();
  selected?.removeAllRanges();
  selected?.addRange(range);
}

/** The card itself: its face or print, the Filed stamp, any overlay, and the Dojo Binder star with its hint. */
export function InspectorCardStage({ card, imageUrl, face, stageOverlay, reveal, saved, freshlyFiled, hint, star }: {
  card: { catalogId: string; name: string }; imageUrl: string; face?: ReactNode; stageOverlay?: ReactNode; reveal: boolean; saved: boolean; freshlyFiled: boolean; hint: ReactNode; star: ReactNode;
}) {
  return <section className="card-inspector-card-stage" aria-label={`${card.name} card image`}>
          <div className="card-inspector-card-wrap">
            <span className={`card-inspector-print${reveal ? " is-revealing" : ""}`} key={reveal ? card.catalogId : undefined}>
              {face ?? <img src={imageUrl} alt={card.name} decoding="async" />}
              {saved && <span className={`card-inspector-filed${freshlyFiled ? " is-fresh" : ""}`} aria-hidden="true">Filed<small>Dojo Binder</small></span>}
            </span>
            {stageOverlay}
            {!face && star}
          </div>
          {/* A digital face keeps its price tag and badge clear: its star sits beside the card, not on it. */}
          {face ? <div className="card-inspector-save-row">{star}{hint}</div> : hint}
        </section>;
}
