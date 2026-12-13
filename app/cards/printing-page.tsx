// The Second Printing in the Card Library: every card of the redesigned edition as a digital card (app/cards/card-face.tsx),
// with a family filter, a search and a detail view with rulings, and which ones you have filed (the filed/unfiled look of
// docs/collection-packs-plan.md, section 4). Packs are opened at the Collection's Pack Counter. Collecting, not gating. Cards the Second Printing engine does not run yet are marked "Not in play yet"; the runtime pack
// (content/editions/second-printing/runtime.json, written by the build) is the list of cards that run.
import { Suspense, useEffect, useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { lazyWithRetry } from "../shell/lazy-with-retry";
import { CardFace, familyOf, hasFinishedArt } from "./card-face";
import { economy } from "../career/career";
import { useCareer } from "../career/use-career";
import { FoilStatus } from "../collection/foil-draw";
import { readCollection, type OwnershipLook } from "../collection/collection";
import { passesFilter, useOwnershipFilter, type OwnershipFilter } from "../collection/collection-filter";
import { OwnershipFilterChips } from "../collection/ownership-filter-chips";
import { OwnershipMark, ownershipClass, ownershipLabel } from "../collection/ownership-mark";
import { CARD_PRINTS, pickCardPrint, printOf, useCardLook, type CardPrint } from "./card-style";
import { navigate, replaceRoute } from "../shell/routing";
import { PriceExplainer, WearGlyph } from "../mat/durability-parts";
import { dossierEntry, usePrograms, type ProofCard } from "./card-dossier";
import { PROGRAM_REVISION, PROGRAM_SOURCE, programEntry } from "./program-entry";
import { useRefinedCards, goldStarStatus, type RefinedCards } from "./use-refined-cards";
import { useWorkshop } from "../forge/workshop-store";
import "./printing-page.css";
import { Term } from "../ui/term";

/** The Dojo Binder, shared with the First Printing tab; Second Printing cards are saved under `SP:<id>`. */
export type Binder = { savedIds: Set<string>; toggle: (key: string) => void };
// The same dossier as the First Printing (app/cards/card-inspector.tsx), loaded when a card is opened.
const CardInspector = lazyWithRetry(() => import("./card-inspector").then((module) => ({ default: module.CardInspector })));

const STARTER_FILTER = "starter";
/** A card of the fixed starter deck: issued to every player on day one, never found in a pack (its printed rarity). */
const isStarterCard = (card: { rarity?: string | null }) => card.rarity === "Starter";
const FAMILIES: [string, string][] = [["all", "All"], [STARTER_FILTER, "Starter deck"], ["attack", "Attacks"], ["defense", "Defenses"], ["kata", "Katas"], ["consumable", "Consumables"], ["weapon", "Weapons"], ["armor", "Armor"], ["gear", "Gear"], ["reaction", "Reactions"], ["combo", "Combos"], ["location", "Locations"], ["boss", "Bosses"]];
const PAGE = 24;

function useProofs() {
  const [cards, setCards] = useState<ProofCard[] | null>(null);
  useEffect(() => {
    let live = true;
    import("../../content/editions/second-printing/cards.json").then((module) => {
      if (live) setCards((module.default as unknown as { cards: ProofCard[] }).cards.filter((card) => card.designType !== "Fighter"));
    });
    return () => { live = false; };
  }, []);
  return cards;
}

/** The catalog IDs the Second Printing engine runs (its runtime pack), loaded with the page. */
function useRunning() {
  const [running, setRunning] = useState<Set<string> | null>(null);
  useEffect(() => {
    let live = true;
    import("../../content/editions/second-printing/runtime.json").then((module) => {
      if (live) setRunning(new Set((module.default as unknown as { cards: { catalogId: string }[] }).cards.map((card) => card.catalogId)));
    });
    return () => { live = false; };
  }, []);
  return running;
}

const stampKeyOf = (card: ProofCard) => `SP:${card.catalogId}`;

/** The Second Printing's own notes in the dossier: how to use it, its weakness, the ruling, an example, and its status. */
function ProofNotes({ card, runs }: { card: ProofCard; runs: boolean | null }) {
  const notes: [string, string | null | undefined][] = [["How to use it", card.decision], ["Its weakness", card.weakness], ["Example", card.example], ["Ruling", card.ruling], ["Reminder", card.reminder]];
  return <section className="sp-dossier-notes" aria-label="Field manual notes">
    <span className="eyebrow">Field manual</span>
    <dl>{notes.filter(([, text]) => text).map(([label, text]) => <div key={label}><dt>{label}</dt><dd>{text}</dd></div>)}</dl>
    {runs === false && <p className="sp-detail-note">Not in play yet: the engine does not run this card's rules, so no match deals it. It may change when the cards are rewritten.</p>}
    {!hasFinishedArt(card) && <p className="sp-detail-note">The illustration for this card is still being drawn. The cast sketch stands in until it is filed.</p>}
  </section>;
}

/** Which prints this card has opened, and what earns the rest (card stamps). */
function CardStylePicker({ stampKey }: { stampKey: string }) {
  const look = useCardLook(stampKey)!;
  const ladder = economy.stampLadder;
  const rungFor = (print: CardPrint) => ladder.find((rung) => printOf(rung.unlocks) === print);
  const terms = (rung: { plays: number; wins: number }) => `${rung.plays} ${rung.plays === 1 ? "play" : "plays"}${rung.wins ? `, ${rung.wins} in wins` : ""}`;
  return <div className="sp-style-pick">
    <span className="sp-style-pick-title">Print this card as</span>
    <div role="radiogroup" aria-label="Print this card as">
      {CARD_PRINTS.map((print) => {
        const open = look.unlocked.includes(print.id);
        const rung = rungFor(print.id);
        return <button type="button" role="radio" key={print.id} aria-checked={look.print === print.id} disabled={!open} onClick={() => pickCardPrint(stampKey, print.id)}>
          <b>{print.name}</b>{!open && rung && <small>{rung.name}: {terms(rung)}</small>}
        </button>;
      })}
    </div>
    {!look.everything && <p className="sp-style-progress">
      {look.stamp ? <>Stamped <b>{look.stamp.name}</b>.</> : "Not played in a career match yet."}
      {look.next ? <> Next: {look.next.rung.name} at {look.next.plays}/{look.next.rung.plays} plays{look.next.rung.wins ? `, ${look.next.wins}/${look.next.rung.wins} in wins` : ""}{look.next.rung.unlocks === "foil" ? " (the foil)" : ""}.</> : " Every stamp earned."}
      {look.foil && " Foil on file."}
    </p>}
    {look.everything && <p className="sp-style-progress">Open Dojo: every print is on loan. Stamps are earned in career matches.</p>}
  </div>;
}

const KEY = (catalogId: string) => `SP:${catalogId}`;
/** The card as this player's copies are: with the Gold Star refinement they paid for, if any. */
const asYours = (card: ProofCard, refined: RefinedCards) => { const refinement = refined.get(card.catalogId); return refinement ? { ...card, refined: refinement } : card; };

/** What a Gold Star does for this card, in the dossier: improved already, or improvable when the player owns it. */
function GoldStarLine({ card, owned, refined }: { card: ProofCard; owned: boolean | null; refined: RefinedCards }) {
  const workshop = useWorkshop();
  const status = goldStarStatus(workshop, refined, card.catalogId);
  if (!status || (status.kind === "refinable" && !owned)) return null;
  const { option, stat } = status.entry;
  if (status.kind === "refined") return <div className="dossier-gold-star" role="note"><span aria-hidden="true">★</span><p><b>Improved with a Gold Star.</b> Your copies play at {option.stat} {stat + option.amount} (printed {stat}) in your own matches against the computer.</p></div>;
  return <div className="dossier-gold-star"><span aria-hidden="true">★</span><p><b>You can improve this card.</b> One Gold Star makes your copies {option.stat} {stat} → {stat + option.amount}, for good.</p>
    <button type="button" className="button" onClick={() => navigate({ page: "forge", screen: "improve" })}>Improve in the Forge<span className="sr-only">: {card.name}</span></button></div>;
}
/** Where these cards play today. */
const WHERE_IT_PLAYS = "Matches deal every card that runs; collecting them earns stamps, styles and foils.";

type CatalogHeadProps = { cards: ProofCard[] | null | undefined; running: ReturnType<typeof useRunning>; collected: number | null; embedded: boolean };

/** The catalog's heading: how many cards, how many collected, run on the engine and illustrated. */
function CatalogHead({ cards, running, collected, embedded }: CatalogHeadProps) {
  const finished = cards ? cards.filter(hasFinishedArt).length : 0;
  const Title = embedded ? "h2" : "h1";
  return <header className="sp-head">
    <span className="eyebrow">Card Library</span>
    <Title id="sp-title">The catalog</Title>
    <p>{cards ? `${cards.length} cards${collected !== null ? `, ${collected} collected` : ""}${running ? `; ${cards.filter((card) => running.has(card.catalogId)).length} run on the engine, the rest are marked Not in play yet` : ""}; ${finished} with finished illustrations, the rest wait under a cast sketch.` : "Loading the cards…"} {WHERE_IT_PLAYS}</p>
    {/* Folded on every width: on a phone the paragraph pushed the search and the first cards below the fold (mobile audit collection-3). */}
    <details className="sp-two-prices"><summary>Why Weapons and Armor show two prices</summary><p><WearGlyph />Weapons and Armor print two prices: the coin is the normal price, for an item that lasts the whole match; the small <b>Wear</b> tag is the cheaper price it costs with the <Term id="durability">Durability</Term> house rule, when it can break. Open a card to see both explained.</p></details>
  </header>;
}

type CatalogFiltersProps = {
  query: string; setQuery: (query: string) => void;
  family: string; setFamily: (family: string) => void;
  playableOnly: boolean; setPlayableOnly: Dispatch<SetStateAction<boolean>>; canFilterPlayable: boolean;
  ownershipFilter: OwnershipFilter; setOwnershipFilter: (filter: OwnershipFilter) => void;
};

/** Search, card family, "Playable in matches" and the ownership chips. */
function CatalogFilters({ query, setQuery, family, setFamily, playableOnly, setPlayableOnly, canFilterPlayable, ownershipFilter, setOwnershipFilter }: CatalogFiltersProps) {
  return <div className="sp-filters">
    <label className="sp-search"><span>Search the cards</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name, rules or tag" /></label>
    <div className="sp-filter-row">
      <div className="sp-families" role="group" aria-label="Card family">
        {FAMILIES.map(([id, label]) => <button key={id} type="button" className={family === id ? "is-active" : ""} aria-pressed={family === id} onClick={() => setFamily(id)}>{label}</button>)}
      </div>
      <button type="button" className={`sp-playable${playableOnly ? " is-active" : ""}`} aria-pressed={playableOnly} disabled={!canFilterPlayable} onClick={() => setPlayableOnly((value) => !value)}>Playable in matches</button>
      <OwnershipFilterChips value={ownershipFilter} onChange={setOwnershipFilter} />
    </div>
  </div>;
}

type CatalogTileProps = { card: ProofCard; look: OwnershipLook; series: string | undefined; runs: boolean | null; foil: boolean; refined: RefinedCards; onOpen: (card: ProofCard) => void };

/** One card on the catalog grid: its face as owned, its ownership mark and a "Not in play yet" stamp. */
function CatalogTile({ card, look, series, runs, foil, refined, onOpen }: CatalogTileProps) {
  return <button type="button" className={`sp-tile ${ownershipClass(look)}`} onClick={() => onOpen(card)} aria-label={`Open ${card.name}. ${ownershipLabel(look, series)}${runs === false ? " Not in play yet." : ""}`}>
    <CardFace card={look === "unfiled" ? card : asYours(card, refined)} stampKey={stampKeyOf(card)} finish={look === "unfiled" ? "plain" : foil ? "foil" : undefined} price />
    <OwnershipMark look={look} seriesName={series} />
    {runs === false && <span className="sp-tile-pending">Not in play yet</span>}
  </button>;
}

function CardCatalogPage({ embedded = false, cardId, binder }: { embedded?: boolean; cardId?: string; binder?: Binder }) {
  const cards = useProofs();
  const running = useRunning();
  const career = useCareer();
  const owned = useMemo(() => (career.state && !career.state.openDojo ? economy.ownedCards(career.state) : null), [career.state]);
  const foils = useMemo(() => (career.state ? economy.ownedFoils(career.state) : null), [career.state]);
  const collection = readCollection(career.state && !career.state.openDojo ? "career" : "open-dojo", career);
  const refined = useRefinedCards();
  const [ownershipFilter, setOwnershipFilter] = useOwnershipFilter();
  const byId = useMemo(() => new Map((cards ?? []).map((card) => [card.catalogId, card])), [cards]);
  const seriesOf = useMemo(() => new Map(economy.boosters.filter((pack) => pack.edition === "second-printing").flatMap((pack) => pack.cards.map((entry) => [entry.catalogId, pack.name.replace(" · Second Printing", "")]))), []);
  const [family, setFamily] = useState("all");
  const [query, setQuery] = useState("");
  // "Playable in matches" (outside UX review, point 5): only the cards the Second Printing engine runs today.
  const [playableOnly, setPlayableOnly] = useState(false);
  const [shown, setShown] = useState(PAGE);
  // The open card lives in the address (#cards/second-printing/<id>), so it can be linked to and Back closes it.
  const open = cardId ? byId.get(cardId) ?? null : null;
  const setOpen = (card: ProofCard | null) => card ? navigate({ page: "cards", edition: "second-printing", cardId: card.catalogId }) : replaceRoute({ page: "cards", edition: "second-printing" });
  const runs = (card: ProofCard) => running ? running.has(card.catalogId) : null;
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return (cards ?? []).filter((card) => (family === "all" || (family === STARTER_FILTER ? isStarterCard(card) : familyOf(card.designType) === family))
      && (!playableOnly || running?.has(card.catalogId))
      && passesFilter(ownershipFilter, collection.look(KEY(card.catalogId)), Boolean(foils?.has(KEY(card.catalogId))))
      && (!needle || `${card.name} ${card.rulesText} ${(card.tags ?? []).join(" ")}`.toLowerCase().includes(needle)));
  }, [cards, family, query, playableOnly, running, ownershipFilter, collection, foils]);
  useEffect(() => { setShown(PAGE); }, [family, query, playableOnly, ownershipFilter]);
  const collected = owned ? (cards ?? []).filter((card) => owned.has(KEY(card.catalogId))).length : null;
  return <section className={`sp-page${embedded ? " is-embedded" : ""}`} aria-labelledby="sp-title">
    <CatalogHead cards={cards} running={running} collected={collected} embedded={embedded} />
    <CatalogFilters {...{ query, setQuery, family, setFamily, playableOnly, setPlayableOnly, ownershipFilter, setOwnershipFilter }} canFilterPlayable={Boolean(running)} />
    {cards && <p className="sp-count" aria-live="polite">{filtered.length} {filtered.length === 1 ? "card" : "cards"}</p>}
    <ul className="sp-grid">
      {filtered.slice(0, shown).map((card) => <li key={card.catalogId}>
        <CatalogTile card={card} look={collection.look(KEY(card.catalogId))} series={seriesOf.get(KEY(card.catalogId))} runs={runs(card)} foil={Boolean(foils?.has(KEY(card.catalogId)))} refined={refined} onOpen={setOpen} />
      </li>)}
    </ul>
    {filtered.length > shown && <div className="sp-more"><button type="button" className="button ghost" onClick={() => setShown(shown + PAGE)}>Show {Math.min(PAGE, filtered.length - shown)} more</button></div>}
    {open && <Dossier card={open} cards={filtered.some((card) => card.catalogId === open.catalogId) ? filtered : cards ?? [open]} runs={runs(open)} series={seriesOf.get(KEY(open.catalogId))} starter={isStarterCard(open)}
      owned={owned ? owned.has(KEY(open.catalogId)) || collection.look(KEY(open.catalogId)) === "issued" : null} foil={Boolean(foils?.has(KEY(open.catalogId)))} refined={refined} binder={binder} onOpen={setOpen} onClose={() => setOpen(null)} />}
  </section>;
}

export default CardCatalogPage;

/** A Second Printing card in the full dossier: its digital face, specs, printed rules, the Technique Breakdown from its
 *  effect program, tags and archetypes, its notes, collecting status and style picker, paging through the list on show,
 *  the Dojo Binder star and its own address (#cards/second-printing/<id>). */
function Dossier({ card, cards, runs, series, starter, owned, foil, refined, binder, onOpen, onClose }: { card: ProofCard; cards: ProofCard[]; runs: boolean | null; series?: string; starter: boolean; owned: boolean | null; foil: boolean; refined: RefinedCards; binder?: Binder; onOpen: (card: ProofCard) => void; onClose: () => void }) {
  const programs = usePrograms(true);
  const at = cards.findIndex((entry) => entry.catalogId === card.catalogId);
  const previous = at > 0 ? cards[at - 1] : undefined;
  const next = at >= 0 && at < cards.length - 1 ? cards[at + 1] : undefined;
  const key = KEY(card.catalogId);
  const program = programs?.[card.catalogId];
  const status = owned === null ? "Open Dojo: every card is on loan." : owned ? `Collected${foil ? ", with the foil" : ""}.` : "Not collected yet.";
  return <Suspense fallback={null}><CardInspector
    card={dossierEntry(card, runs, series)}
    imageUrl=""
    face={<CardFace card={owned === false ? card : asYours(card, refined)} size="lg" finish={foil ? "foil" : undefined} stampKey={stampKeyOf(card)} className="sp-detail-face" price />}
    effectEntry={programEntry(card.name, program)}
    effectRevision={programs ? PROGRAM_REVISION : "loading…"}
    effectSource={PROGRAM_SOURCE}
    edition="second-printing"
    saved={Boolean(binder?.savedIds.has(key))}
    onToggleSaved={() => binder?.toggle(key)}
    positionLabel={at >= 0 ? `${card.catalogId} · ${at + 1} of ${cards.length}` : card.catalogId}
    previousName={previous?.name} nextName={next?.name} previousDisabled={!previous} nextDisabled={!next}
    onPrevious={() => previous && onOpen(previous)} onNext={() => next && onOpen(next)}
    onClose={onClose}
    reveal
    provenance={<><div className={`dossier-provenance${owned === false ? " is-sealed" : ""}`}><p><b>{starter ? "Starter deck: issued to every player on day one." : series ? `Found in ${series} packs.` : "Standard issue."}</b> {status}{runs === false ? " Not in play yet." : ""}</p>
      {owned !== null && <FoilStatus cardKey={key} />}</div>
      <GoldStarLine card={card} owned={owned} refined={refined} /></>}
    related={<><PriceExplainer card={card} /><ProofNotes card={card} runs={runs} /><CardStylePicker stampKey={stampKeyOf(card)} /></>}
  /></Suspense>;
}
