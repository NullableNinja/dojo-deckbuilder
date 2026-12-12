// Idea 8, Exit Interview (dev only): a run ends in a loss, and you file one "Former Employee" memo made from three
// parts of the final deck: the price from one card, the stat line from another, the rule from a third. The deck is the
// real final deck of a lost seeded engine bout; the composed card is a preview the Card Forge's checks would settle.
import { useMemo, useState } from "react";
import { CARD_BY_ID, newSession, shortName, type LabCard } from "./engine-bouts.ts";
import { MiniCard } from "./parts.tsx";

const FIGHTERS: [string, string] = ["DDB-CHR-CORE-028", "DDB-CHR-CORE-019"];
const PARTS = [
  { key: "cost", title: "Keep whose price?", hint: "The memo costs what this card costs." },
  { key: "stats", title: "Keep whose stat line?", hint: "Type, zone and Power or Guard come from this card." },
  { key: "rule", title: "Keep whose rule?", hint: "The rules text comes from this card." },
] as const;

function lostDeck() {
  for (let seed = 50; seed < 80; seed += 1) {
    const session = newSession({ seed, fighters: FIGHTERS });
    session.runToEnd();
    if (session.game.winner !== 1) continue;
    const seat = session.game.players[0];
    const ids = [...seat.deck, ...seat.hand, ...seat.discard, ...seat.played, ...seat.equipment].map((card) => card.catalogId);
    const unique = [...new Set(ids)].map((id) => CARD_BY_ID.get(id)).filter((card): card is LabCard => Boolean(card?.rulesText) && card?.designType !== "Junk");
    return { seed, round: session.game.round, cards: unique };
  }
  throw new Error("no lost bout");
}

export default function ExitInterview() {
  const run = useMemo(lostDeck, []);
  const [chosen, setChosen] = useState<LabCard[]>([]);
  const [filed, setFiled] = useState(false);
  const step = chosen.length;
  const [cost, stats, rule] = chosen;
  const preview: LabCard | null = step === 3 ? {
    catalogId: "PREVIEW", name: `Ex-${shortName(FIGHTERS[0])}'s ${stats.name}`, cardType: stats.cardType, designType: stats.designType,
    rarity: "Former Employee", fpCost: cost.fpCost, zone: stats.zone, rail: stats.rail, rulesText: rule.rulesText,
  } : null;

  return <>
    <section className="il-sheet il-sheet--clip" aria-labelledby="ei-title">
      <span className="il-tape" aria-hidden="true" />
      <h2 id="ei-title">Exit Interview</h2>
      <p className="il-small">{shortName(FIGHTERS[0])}'s run ended in round {run.round} against {shortName(FIGHTERS[1])}. Before you clear the desk, file one memo from what was in the deck.</p>
      {step < 3 && <>
        <h3>{step + 1} of 3 · {PARTS[step].title}</h3>
        <p className="il-small il-muted">{PARTS[step].hint}</p>
        <div className="il-choices">
          {run.cards.filter((card) => !chosen.includes(card)).slice(0, 9).map((card) => <button key={card.catalogId} type="button" className="il-choice" onClick={() => setChosen([...chosen, card])}><span className="il-sr">{PARTS[step].title} </span><MiniCard card={card} /></button>)}
        </div>
      </>}
      {step > 0 && <p className="il-small" style={{ marginTop: 10 }}>{chosen.map((card, index) => `${PARTS[index].key}: ${card.name}`).join(" · ")}</p>}
      {step > 0 && !filed && <div className="il-actions"><button type="button" className="il-btn il-btn--quiet" onClick={() => setChosen(chosen.slice(0, -1))}>Undo</button></div>}
    </section>
    {preview && <section className="il-sheet il-sheet--manila" aria-labelledby="ei-memo">
      <h2 id="ei-memo">The memo</h2>
      <div style={{ maxWidth: 220 }}><MiniCard card={preview} /></div>
      <p className="il-small" style={{ marginTop: 8 }}>The Forge checks it like any forged card: prices that do not match the effect are adjusted, and rules that do not fit the type are refused.</p>
      {!filed ? <div className="il-actions"><button type="button" className="il-btn il-btn--primary il-btn--wide" onClick={() => setFiled(true)}>File it</button></div>
        : <p><span className="il-stamp il-stamp--brass">Filed</span> <span className="il-small">It can turn up in the Market of a later run (about one run in five), with a little note: "left by a former {shortName(FIGHTERS[0])}".</span></p>}
    </section>}
  </>;
}
