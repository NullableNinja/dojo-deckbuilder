// Field Data in a card's Dossier: what thousands of seeded bot games on the real engine say about the card
// (app/data/field-data-second-printing.json, made by scripts/measure/field-data.mjs). Bots, not people, so it reads as a lead,
// not a verdict.
import { FIGHTER_CARDS } from "./card-index.ts";
import { FIELD_DATA, fieldEntry } from "./field-data-files.ts";
import { SECOND_PRINTING_CARDS } from "../shell/search-cards.ts";
import "./field-data.css";

const DATA = FIELD_DATA;
const percent = (value: number) => `${Math.round(value * 100)}%`;
/** A card the data names (a pairing) by its current name; a fighter (best with) by the roster's. */
const CARD_NAMES = new Map(SECOND_PRINTING_CARDS.map((card) => [card.sourceCatalogId, card.name]));
const FIGHTER_NAMES = new Map(FIGHTER_CARDS.map((fighter) => [fighter.catalogId, fighter.name]));
const cardName = (id: string | null | undefined) => (id && CARD_NAMES.get(id)) || "—";
const fighterName = (id: string | null | undefined) => (id && FIGHTER_NAMES.get(id)) || "—";

export function FieldDataPanel({ catalogId }: { catalogId: string }) {
  const entry = fieldEntry(catalogId);
  if (!entry) return null;
  const edge = entry.winRate - 0.5;
  return <section className="field-data" aria-labelledby={`field-data-${catalogId}`}>
    <header><span className="eyebrow">Field data · {DATA.generated.games.toLocaleString()} simulated bouts</span><h3 id={`field-data-${catalogId}`}>What the bots learned</h3></header>
    <dl>
      <div><dt>Buyers won</dt><dd>{percent(entry.winRate)}</dd><small>{edge >= 0.03 ? `${Math.round(edge * 100)} points above even` : edge <= -0.03 ? `${Math.round(-edge * 100)} points below even` : "about even"} · {entry.bought} buyers</small></div>
      <div><dt>Taken when offered</dt><dd>{percent(entry.buyRate)}</dd><small>usually by round {Math.round(entry.avgRound)}</small></div>
      {entry.damagePerPlay > 0 && <div><dt>Damage per play</dt><dd>{entry.damagePerPlay.toFixed(1)}</dd><small>across {entry.played} plays</small></div>}
      {entry.preventedPerPlay > 0 && <div><dt>Damage stopped per play</dt><dd>{entry.preventedPerPlay.toFixed(1)}</dd><small>across {entry.played} plays</small></div>}
    </dl>
    <p>{entry.bestWith && entry.bestWith.winRate > entry.winRate && <>Best with <b>{fighterName(entry.bestWith.fighter)}</b> ({percent(entry.bestWith.winRate)} over {entry.bestWith.games} games). </>}{entry.pairedWith && <>Often bought with <b>{cardName(entry.pairedWith)}</b>.</>}</p>
    <small className="field-data-note">{DATA.generated.note}</small>
  </section>;
}
