import { useState } from "react";
import { CharacterCard } from "../cards/character-card";
import { sagaCard, sagaCardFacts, useSagaCardText } from "./story-assets";
import { SagaCardInspect, SagaCardPicture, SagaCardText } from "./story-card";

/**
 * Who fights the arc (SM2-166): the lead's character card, ability and fighter stats, and the starter deck every
 * chapter begins with, each card a button that opens it. Folded under one line on the arc screen.
 */
export function LeadFile({ leadId, starterDeck, rows, stamps }: { leadId: string; starterDeck: string[]; rows: (deck: string[]) => { cardId: string; copies: number }[]; /** "Story loan": the lead is lent for the arc. */ stamps?: string[] }) {
  const [inspect, setInspect] = useState<string | null>(null);
  useSagaCardText();
  const facts = sagaCardFacts(leadId);
  const lead = sagaCard(leadId);
  return <details className="saga-lead-file">
    <summary><b>Who fights</b> <span>{facts.name.split(",")[0]} · {facts.stats.find((stat) => stat.label === "HP")?.value ?? "?"} HP · {starterDeck.length}-card starter deck</span></summary>
    <div className="saga-lead-file-body">
      <button type="button" className="saga-card-look" onClick={() => setInspect(leadId)} aria-label={`Inspect ${facts.name}`}>{lead?.cardType === "Character" ? <CharacterCard fighter={lead} stamps={stamps} decorative /> : <SagaCardPicture id={leadId} facts={facts} />}</button>
      <SagaCardText facts={{ ...facts, rules: facts.rules ? `Ability: ${facts.rules}` : null }} />
    </div>
    <ul className="saga-deck-list" aria-label="Starter deck">
      {rows(starterDeck).map((row) => <li key={row.cardId}><button type="button" onClick={() => setInspect(row.cardId)}><span>{sagaCardFacts(row.cardId).name}</span><b>×{row.copies}</b></button></li>)}
    </ul>
    {inspect && <SagaCardInspect id={inspect} onClose={() => setInspect(null)} />}
  </details>;
}
