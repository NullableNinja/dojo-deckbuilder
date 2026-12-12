// Quick Start's starter example cards on the Second Printing (cut-over milestone 3): the two starter cards the lesson
// names, drawn as the digital card faces the mat deals, loaded with the runtime pack only when this printing teaches
// the lesson. The First Printing lesson keeps its printed card images.
import { useEffect, useState } from "react";
import { CardFace, type FaceCard } from "../cards/card-face";

export default function QuickstartStarterFaces({ catalogIds }: { catalogIds: string[] }) {
  const [cards, setCards] = useState<FaceCard[] | null>(null);
  useEffect(() => {
    let live = true;
    import("../../content/editions/second-printing/runtime.json").then((module) => {
      const byId = new Map((module.default as unknown as { cards: FaceCard[] }).cards.map((card) => [card.catalogId, card]));
      if (live) setCards(catalogIds.map((id) => byId.get(id)).filter((card): card is FaceCard => Boolean(card)));
    });
    return () => { live = false; };
  }, [catalogIds.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!cards) return <div className="starter-card-pair" aria-busy="true" />;
  return <div className="starter-card-pair">{cards.map((card) => <figure key={card.catalogId} className="starter-real-card is-face"><CardFace card={card} /><figcaption>{card.name} · {card.catalogId}</figcaption></figure>)}</div>;
}
