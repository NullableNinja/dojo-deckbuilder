// Dev-only harness (character-cards-dev.html; never in a build): every fighter in both printings and every
// Fundamentals examiner as a character card at each size the face has, so scripts/check/character-card-check.mjs can
// measure text sizes and overflow in both themes.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import firstPrinting from "../../content/cards.json";
import secondPrinting from "../../content/editions/second-printing/cards.json";
import fundamentals from "../../content/fundamentals.json";
import { CharacterCard } from "../cards/character-card";
import { examinerCharacter, type CharacterCardData } from "../cards/character-card-model.ts";
import type { CardFaceStyle } from "../cards/card-style";
import "../ui/globals.css";

const params = new URLSearchParams(location.search);
const theme = params.get("theme") === "dark" ? "dark" : "light";
document.documentElement.dataset.theme = theme;
document.documentElement.style.colorScheme = theme;
const face = (params.get("face") ?? "standard") as CardFaceStyle;
const only = (params.get("only") ?? "").toLowerCase();
const WIDTHS = (params.get("widths") ?? "92,104,150,190,234,343").split(",").map(Number);

type Card = CharacterCardData & { cardType?: string };
const fighters = (cards: Card[]) => cards.filter((card) => card.cardType === "Character");
const SETS: [string, CharacterCardData[]][] = [
  ["first-printing", fighters((firstPrinting as unknown as { cards: Card[] }).cards)],
  ["second-printing", fighters((secondPrinting as unknown as { cards: Card[] }).cards)],
  ["examiners", (fundamentals as unknown as { examiners: Parameters<typeof examinerCharacter>[0][] }).examiners.map(examinerCharacter)],
];

function Harness() {
  return <main style={{ padding: 16, background: "var(--pf-canvas)", color: "var(--pf-ink)", minHeight: "100vh" }}>
    {SETS.map(([set, list]) => <section key={set} data-set={set}>
      <h2 style={{ font: "700 14px var(--pf-label)" }}>{set} ({list.length})</h2>
      {list.filter((fighter) => !only || fighter.name.toLowerCase().includes(only)).map((fighter) => <div key={fighter.catalogId} style={{ display: "flex", flexWrap: "wrap", gap: 18, alignItems: "flex-start", marginBottom: 18 }}>
        {WIDTHS.map((width) => <div key={width} data-check={`${set}|${fighter.name}|${width}`} style={{ width }}>
          <CharacterCard fighter={fighter} face={face} lazy={false} stamps={params.get("stamps") ? params.get("stamps")!.split(",") : undefined} />
        </div>)}
      </div>)}
    </section>)}
  </main>;
}

createRoot(document.getElementById("character-cards-dev")!).render(<StrictMode><Harness /></StrictMode>);
