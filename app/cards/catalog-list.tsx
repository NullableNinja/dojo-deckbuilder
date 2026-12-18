// The Card Library's List layout: the List / Cards choice (remembered on this device; phones start on List) and the
// compact row that stands for one card in it.
import { useState } from "react";
import { defineRecord } from "../platform/save-record";
import { saveKey } from "../platform/save-manifest";
import { useMediaQuery } from "../ui/use-media-query";
import type { OwnershipLook } from "../collection/collection";
import { faceModel, type FaceCard } from "./card-face-model";
import type { ProgramStep } from "./card-summary";
import "./catalog-list.css";

type Layout = "cards" | "list";

const layoutRecord = defineRecord<Layout>({ label: "Card Library layout setting",
  key: saveKey("paper-fu-library-layout-v1"), version: 1, empty: () => "cards",
  parse: (value) => value === "cards" || value === "list" ? value : null,
});

/** Cards per page: a page of tiles, or of list rows. A list row is one line, so a page of 12 is about a phone screen and a
 * half, and the list stays within the reference page budget (scripts/measure/phone-budget.mjs), with "Show more". */
export const PAGE_SIZE: Record<Layout, number> = { cards: 24, list: 12 };

/** The Library's layout (the player's choice, else a list on a phone), how to change it, and its page size. */
export function useCatalogLayout() {
  const mobile = useMediaQuery("(max-width: 600px)");
  const [chosen, setChosen] = useState(() => layoutRecord.peek());
  const chooseLayout = (layout: Layout) => { layoutRecord.write(layout); setChosen(layout); };
  const layout = chosen ?? (mobile ? "list" : "cards");
  return { layout, chooseLayout, page: PAGE_SIZE[layout] };
}

export function CatalogLayoutChoices({ layout, onChange }: { layout: Layout; onChange: (layout: Layout) => void }) {
  return <div className="catalog-layout-choices" role="group" aria-label="Card Library layout">
    <button type="button" className="button ghost" aria-pressed={layout === "list"} onClick={() => onChange("list")}>List</button>
    <button type="button" className="button ghost" aria-pressed={layout === "cards"} onClick={() => onChange("cards")}>Cards</button>
  </div>;
}

const OWNERSHIP: Record<OwnershipLook, string> = { filed: "Collected", unfiled: "Uncollected", issued: "Starter deck", loan: "On loan" };

export function CatalogListRow({ card, look, rules, playable, saved, onOpen }: {
  card: FaceCard; look: OwnershipLook; rules?: readonly ProgramStep[]; playable: boolean | null; saved: boolean; onOpen: () => void;
}) {
  const model = faceModel(card, rules);
  return <button type="button" className="catalog-list-row" onClick={onOpen} aria-label={`Open ${card.name}`}>
    <span className="catalog-list-main"><strong>{card.name}</strong><span>{model.summary ?? card.rulesText}</span></span>
    <span className="catalog-list-meta"><span>{model.typeWord}{model.zone ? ` · ${model.zone}` : ""}</span>
      {card.fpCost != null && <span>{card.fpCost} Focus to buy</span>}
      <span>{OWNERSHIP[look]}{saved ? " · Saved" : ""}{playable === false ? " · Preview" : ""}</span>
    </span>
  </button>;
}
