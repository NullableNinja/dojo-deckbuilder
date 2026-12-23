// The Card Forge's two Gold Star doors (docs/card-forge-v5-plan.md part B), each its own screen off the Forge's home:
// Improve a card (#forge/improve), a pick and then the Original | Improved compare ("Attack Power 2 → 3", "Cost 4 → 4,
// paid once with a Gold Star") with one brass button; and Upgrade a fighter (#forge/fighter[/<fighter>]), the Fighter
// Upgrades screen for any fighter. The home's Gold Stars panel says how many there are to spend. Every change goes
// through app/forge/workshop.ts and is kept by app/forge/workshop-store.ts.
import { useId, useMemo, useRef, useState, type ReactNode } from "react";
import { careerStore, economy } from "../career/career";
import { useCareer } from "../career/use-career";
import { cardRefinement, carryFirst, fighterCards, fileBlocker, refinableCards, refineCard, refinementKey, returnable, returnSpend, rankOf, stampLevels, stampWallet, trackLevel, UPGRADE_RULES, type RefinableCard, type StampWallet, type Workshop, type WorkshopResult } from "./workshop";
import { commitWorkshop, useWorkshop, WORKSHOP_VISIT } from "./workshop-store";
import { CardFace } from "../cards/card-face";
import { useCollectionFaces } from "../collection/collection-shelf";
import { FighterTrack } from "../career/fighter-track-panel";
import { sealsFor, type Personnel } from "../career/personnel";
import { usePersonnel } from "../career/use-personnel";
import { CharacterCard } from "../cards/character-card";
import { BrassStamp } from "./workshop-stamp";
import { readCollection } from "../collection/collection";
import { useLandFocus } from "../ui/focus-landing";
import { PfScreen, usePfScreen } from "../ui/pf-screen";
import { goldNotice, type GoldNotice } from "./forge-gold-notice";
import "./workshop.css";

const LIST_CHUNK = 12;
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;
export const goldStars = (count: number) => plural(count, "Gold Star");

/** "Next Gold Star at Clearance Level 12", or what is left once the level track has granted every one. */
export function nextStampLine(level: number) {
  const next = stampLevels().find((at) => at > level);
  return next ? `Next Gold Star at Clearance Level ${next}.` : "Every Clearance Level Gold Star is yours. Story Mode chapters will grant more.";
}

/** The player's Gold Stars now: the wallet and the Clearance Level it is read at. */
export function useGoldStars() {
  const workshop = useWorkshop();
  const career = useCareer();
  return { workshop, wallet: stampWallet(workshop, career.state), level: career.state ? economy.levelFor(career.state.merit) : 1 };
}

/** Keep a Workshop change and report it (the page shows a notice): spending a Gold Star is never silent. */
function useKeep(report: (notice: GoldNotice) => void) {
  return (result: WorkshopResult, message: string) => {
    report(goldNotice(result, message, !result.error && commitWorkshop(result.workshop).ok));
  };
}

/** A Gold Star screen's top: back to the Forge, the Gold Star count, the title and where the player is (1 Pick › 2 Compare). */
type Header = (title: string, crumbs: string[], at: number) => ReactNode;

/** The Gold Star screens' header. Moving between Pick and Compare (or spending) takes the tapped button away: the title gets the focus. */
export function GoldHeader({ back, balance, title, crumbs, at }: { back: ReactNode; balance: number; title: string; crumbs: string[]; at: number }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useLandFocus(heading, [title, at]);
  return <header className="forge-screen-head">
    <div className="forge-screen-bar">{back}<span className="forge-gold-chip"><span aria-hidden="true">★ </span>{goldStars(balance)}</span></div>
    <span className="eyebrow">Gold Stars</span>
    <h1 ref={heading} tabIndex={-1}>{title}</h1>
    <ol className="forge-crumbs">{crumbs.map((crumb, index) => <li key={crumb} aria-current={index === at ? "step" : undefined}>{index + 1} {crumb}</li>)}</ol>
  </header>;
}

/** Earned, spent and returned, the next one to earn, and the receipts. */
function StampLedger({ workshop }: { workshop: Workshop }) {
  const { wallet, level } = useGoldStars();
  return <section className="workshop-counter" aria-label="Your Gold Stars">
    <BrassStamp label={`${goldStars(wallet.balance)} to spend`}><b>{wallet.balance}</b></BrassStamp>
    <div>
      <p className="workshop-line">{UPGRADE_RULES.material.summary}</p>
      <p className="workshop-note">{wallet.earned} earned · {wallet.spent} spent{wallet.refunded ? ` · ${wallet.refunded} returned` : ""}. {nextStampLine(level)}</p>
      {wallet.unpaid > 0 && <p className="workshop-note" role="note">{plural(wallet.unpaid, "upgrade")} {wallet.unpaid === 1 ? "sits" : "sit"} out of your matches: this career has not earned the Gold Stars {wallet.unpaid === 1 ? "it was" : "they were"} filed with. {wallet.unpaid === 1 ? "It plays" : "They play"} again as Gold Stars are earned.</p>}
      {wallet.receipts.length > 0 && <details className="workshop-receipts">
        <summary>Receipts ({wallet.receipts.length})</summary>
        <ul>{wallet.receipts.map((receipt, index) => <li key={`${receipt.label}-${index}`}><span>{receipt.label}</span><b>{receipt.change > 0 ? `+${receipt.change}` : receipt.change < 0 ? `−${-receipt.change}` : "±0"}</b></li>)}</ul>
      </details>}
      {workshop.refinements.length > 0 && <p className="workshop-note">Improvements count only in your own matches against the computer. "My upgrades" on the Play setup switches them off for a printed-stat match.</p>}
    </div>
  </section>;
}

/** The before and after for an improvement: the printed stat and cost, then the improved ones. */
function RefineCompare({ entry, refined }: { entry: RefinableCard; refined: boolean }) {
  const before = entry.stat;
  const after = before + entry.option.amount;
  const cost = Number(entry.card.fpCost) || 0;
  return <div className="workshop-compare" role="img" aria-label={`${entry.option.stat} ${before} to ${after}; cost to buy ${cost} stays, paid once with a Gold Star`}>
    <div className="workshop-tile"><small>{entry.option.stat}</small><b>{before} <span aria-hidden="true">→</span> {after}</b></div>
    <div className="workshop-tile"><small>Cost to buy</small><b>{cost} <span aria-hidden="true">→</span> {cost}</b><small>{refined ? "Paid once, with a Gold Star" : "A Gold Star pays, once"}</small></div>
  </div>;
}

/** The card's own face, printed and improved, side by side (the faces load with the screen; the words stand in until then). */
function RefineFaces({ entry }: { entry: RefinableCard }) {
  const faces = useCollectionFaces();
  const face = faces?.get(entry.card.catalogId);
  if (!face) return null;
  const refined = { stat: entry.option.stat, amount: entry.option.amount };
  return <div className="forge-gold-faces" aria-hidden="true">
    <CardFace card={face} size="sm" stampKey={refinementKey(entry.card.catalogId)} />
    <span className="forge-gold-arrow">→</span>
    <CardFace card={{ ...face, refined }} size="sm" stampKey={refinementKey(entry.card.catalogId)} />
  </div>;
}

/** "Your 2 improved cards moved to their reprinted cards", once a First Printing Workshop has been reprinted. */
function ReprintNote({ workshop }: { workshop: Workshop }) {
  const kept = workshop.reprint?.kept.length ?? 0;
  const returned = workshop.reprint?.returned.length ?? 0;
  if (!kept && !returned) return null;
  return <p className="workshop-note" role="note">
    {kept > 0 && `Your ${plural(kept, "improved card")} moved to ${kept === 1 ? "its reprinted card" : "their reprinted cards"} with the same improvement.`}
    {returned > 0 && ` ${plural(returned, "Gold Star")} came back to you: ${returned === 1 ? "that card's" : "those cards'"} reprint can't be improved.`}
  </p>;
}

type CompareProps = { id: string; header: Header; choice: RefinableCard; cap: number; balance: number; price: number; level: Parameters<typeof nextStampLine>[0]; onBack: () => void; onRefine: () => void; screen: boolean };

/** The picked card beside its improved copy, with the button that spends the Gold Star. */
function compareView({ id, header, choice, cap, balance, price, level, onBack, onRefine, screen }: CompareProps) {
  // On a phone the compare is one screen: the balance heads it and Back / Improve are its action row (APP-FEEL).
  const actions = <div className="forge-gold-actions">
      <button type="button" className="button ghost" onClick={onBack}>Back</button>
      <button type="button" className="button forge-gold-spend" aria-disabled={balance < price || undefined} onClick={onRefine}>
        <span aria-hidden="true">★ </span>Improve for {goldStars(price)} <small>{balance} left</small>
      </button>
    </div>;
  return <div className={`workshop forge-gold${screen ? " is-screen" : ""}`}><PfScreen head={screen ? balanceChip(balance) : undefined} action={screen ? actions : undefined}>
    {header("Improve a card", ["Pick", "Compare"], 1)}
    <section className="workshop-section" aria-labelledby={`${id}-compare`}>
      <h2 id={`${id}-compare`}>{choice.card.name}</h2>
      <p className="workshop-note">{choice.card.subtype}{choice.card.zone ? ` · ${choice.card.zone}` : ""}. Only your copies, in your own matches against the computer, for good.</p>
      <RefineFaces entry={choice} />
      <div className="forge-gold-compare" role="group" aria-label="Original and improved">
        <div><span className="forge-gold-label">Original</span><b>{choice.option.stat} {choice.stat}</b></div>
        <span aria-hidden="true" className="forge-gold-arrow">→</span>
        <div data-improved><span className="forge-gold-label">Improved preview</span><b>{choice.option.stat} {choice.stat + choice.option.amount}</b></div>
      </div>
      <RefineCompare entry={choice} refined={false} />
      <p className="forge-heads-up">An improved card is placed once in your opening Market row and shares the five Forge slots with your Forge Five ({plural(cap, "improved card")} a match at most). If your opponent buys it, they get the printed card.</p>
    </section>
    {!screen && actions}
    {balance < price && <p className="workshop-note">You have no Gold Star to spend yet. {nextStampLine(level)}</p>}
  </PfScreen></div>;
}

/** The balance a Gold Stars screen keeps in its head while its body scrolls. */
const balanceChip = (balance: number) => <span className="forge-gold-chip"><span aria-hidden="true">★ </span>{goldStars(balance)}</span>;

/** Improve a card: pick one of your Market cards, then compare it with its improved copy and spend one Gold Star. */
export function ForgeImproveScreen({ cardId, report, header }: { cardId?: string; report: (notice: GoldNotice) => void; header: Header }) {
  const id = useId();
  const { workshop, wallet, level } = useGoldStars();
  const career = useCareer();
  const keep = useKeep(report);
  const owns = useMemo(() => readCollection("career", careerStore.get()).owns, [career]); // eslint-disable-line react-hooks/exhaustive-deps
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(LIST_CHUNK);
  const [picked, setPicked] = useState<string | null>(cardId ?? null);
  const refined = workshop.refinements.flatMap((record) => { const entry = cardRefinement(workshop, record.catalogId); return entry ? [entry] : []; });
  const candidates = useMemo(() => refinableCards().filter((entry) => owns(refinementKey(entry.card.catalogId)) && !workshop.refinements.some((record) => record.catalogId === entry.card.catalogId)), [owns, workshop.refinements]);
  const words = query.trim().toLowerCase();
  const matching = words ? candidates.filter((entry) => `${entry.card.name} ${entry.card.subtype}`.toLowerCase().includes(words)) : candidates;
  const cap = UPGRADE_RULES.cardRefinement.maxPerMatch;
  const price = UPGRADE_RULES.cardRefinement.price;
  const choice = candidates.find((entry) => entry.card.catalogId === picked) ?? null;
  // With no Gold Star the button stays pressable (aria-disabled), so refineCard's refusal is announced instead of silence.
  const refine = (entry: RefinableCard) => {
    keep(refineCard(workshop, wallet, entry.card.catalogId, owns, new Date().toISOString(), WORKSHOP_VISIT), `${entry.card.name} improved: ${entry.option.stat} ${entry.stat} → ${entry.stat + entry.option.amount} on your copies. One Gold Star spent.`);
    setPicked(null);
  };
  const lead = (entry: RefinableCard) => keep(carryFirst(workshop, entry.card.catalogId), `${entry.card.name} now plays in your matches. The other improved cards wait.`);
  const giveBack = (entry: RefinableCard) => keep(returnSpend(workshop, "refinement", entry.card.catalogId, WORKSHOP_VISIT), `Gold Star returned. ${entry.card.name} is printed again.`);

  const screen = usePfScreen();
  if (choice) return compareView({ id, header, choice, cap, balance: wallet.balance, price, level, onBack: () => setPicked(null), onRefine: () => refine(choice), screen });

  // On a phone the pick list is one screen (APP-FEEL), the balance in its head; each card is its own way in.
  return <div className={`workshop forge-gold${screen ? " is-screen" : ""}`}><PfScreen head={screen ? balanceChip(wallet.balance) : undefined}>
    {header("Improve a card", ["Pick", "Compare"], 0)}
    <StampLedger workshop={workshop} />
    <ReprintNote workshop={workshop} />
    {refined.length > 0 && <section className="workshop-section" aria-labelledby={`${id}-refined`}>
      <h2 id={`${id}-refined`}>Your improved cards</h2>
      <ul className="workshop-cards">
        {refined.map((entry, index) => <li key={entry.card.catalogId} className="workshop-card" data-refined>
          <div className="workshop-card__head"><strong>{entry.card.name}</strong><BrassStamp label="Improved">Improved</BrassStamp></div>
          <RefineCompare entry={entry} refined />
          <p className="workshop-note">{index < cap ? `Plays in your matches: placed once in your opening Market row while a Forge slot is free (${plural(cap, "improved card")} a match).` : `Waits: a match carries ${plural(cap, "improved card")} at most.`}</p>
          {index >= cap && <button type="button" className="button" onClick={() => lead(entry)}>Play this one instead<span className="sr-only">: {entry.card.name}</span></button>}
          {returnable(workshop, "refinement", entry.card.catalogId, WORKSHOP_VISIT) && <button type="button" className="button ghost" onClick={() => giveBack(entry)}>Return the Gold Star</button>}
        </li>)}
      </ul>
    </section>}
    <section className="workshop-section" aria-labelledby={`${id}-pick`}>
      <h2 id={`${id}-pick`}>Pick a card you own</h2>
      <p className="workshop-line">One Gold Star improves one Market card you own, for good: {UPGRADE_RULES.cardRefinement.options.map((option) => `+${option.amount} ${option.stat} on ${option.subtype === "Attack" ? "an Attack" : "a Defense"}`).join(", ")}.</p>
      <label className="workshop-field"><span>Find a card</span><input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setShown(LIST_CHUNK); }} placeholder="Name, Attack or Defense" /></label>
      <p className="workshop-note" aria-live="polite">{career.state || career.status === "everything" ? `${plural(matching.length, "card")} you can improve.` : "Start a career to collect cards: only cards you own can be improved."}</p>
      <ul className="forge-gold-picks">
        {matching.slice(0, shown).map((entry) => <li key={entry.card.catalogId}>
          <button type="button" onClick={() => setPicked(entry.card.catalogId)}>
            <b>{entry.card.name}</b>
            <small>{entry.card.subtype}{entry.card.zone ? ` · ${entry.card.zone}` : ""} · {entry.option.stat} {entry.stat} → {entry.stat + entry.option.amount}</small>
          </button>
        </li>)}
      </ul>
      {matching.length > shown && <button type="button" className="button ghost workshop-more" onClick={() => setShown((count) => count + LIST_CHUNK)}>Show {Math.min(LIST_CHUNK, matching.length - shown)} more</button>}
    </section>
  </PfScreen></div>;
}

/**
 * The fighters on the track who can file their next level now: the seal it asks for earned, and the Gold Stars to pay
 * for it. A fighter with no level yet is left out, since anyone can start (marking all of them would say nothing).
 */
function readyToFile(fighters: { catalogId: string }[], workshop: Workshop, wallet: StampWallet, personnel: Personnel) {
  const earned = (fighterId: string) => new Set(sealsFor(personnel.fighters[fighterId]).filter((seal) => seal.earned).map((seal) => seal.id));
  return new Set(fighters.filter((entry) => trackLevel(workshop, entry.catalogId) > 0 && !fileBlocker(workshop, wallet, entry.catalogId, earned(entry.catalogId))).map((entry) => entry.catalogId));
}

/** The picker's order: fighters who can file a level now first, each group by name. */
const readyFirst = <T extends { catalogId: string; name: string }>(fighters: T[], ready: ReadonlySet<string>) =>
  [...fighters].sort((left, right) => Number(ready.has(right.catalogId)) - Number(ready.has(left.catalogId)) || left.name.localeCompare(right.name));

/** Upgrade a fighter: any fighter's Personnel Track, one level at a time for Gold Stars. */
export function ForgeFighterScreen({ fighterId, report, header }: { fighterId?: string; report: (notice: GoldNotice) => void; header: Header }) {
  const { workshop, wallet } = useGoldStars();
  const keep = useKeep(report);
  const personnel = usePersonnel();
  const fighters = useMemo(() => fighterCards().slice().sort((left, right) => left.name.localeCompare(right.name)), []);
  // Upgraded fighters, highest rank first (fighter ranks study, "On a phone").
  const upgraded = fighters.filter((fighter) => trackLevel(workshop, fighter.catalogId) > 0).sort((left, right) => trackLevel(workshop, right.catalogId) - trackLevel(workshop, left.catalogId));
  const [chosen, setChosen] = useState(() => fighters.find((fighter) => fighter.catalogId === fighterId)?.catalogId ?? upgraded[0]?.catalogId ?? fighters[0].catalogId);
  const fighter = fighters.find((entry) => entry.catalogId === chosen) ?? fighters[0];
  const seals = sealsFor(personnel.fighters[fighter.catalogId]);
  const ready = readyToFile(fighters, workshop, wallet, personnel);
  // On a phone the page is one screen (mobile app-feel #1): the File button is the screen's action row, never off screen.
  const screen = usePfScreen();
  const [actionRow, setActionRow] = useState<HTMLDivElement | null>(null);
  const page = <>
    {header("Upgrade a fighter", ["Fighter", "Upgrade"], 0)}
    <section className="workshop-section" aria-label="Pick a fighter">
      <p className="workshop-line">Each fighter has a {UPGRADE_RULES.fighterTrack.name} of {UPGRADE_RULES.fighterTrack.levels.length} levels: small, measured upgrades that play in your matches against the computer, and new looks. File them in order with Gold Stars.</p>
      <label className="workshop-field"><span>Fighter</span>
        <select value={fighter.catalogId} onChange={(event) => setChosen(event.target.value)}>{readyFirst(fighters, ready).map((entry) => { const level = trackLevel(workshop, entry.catalogId); return <option key={entry.catalogId} value={entry.catalogId}>{entry.name}{level ? ` · ${rankOf(workshop, entry.catalogId).title}, level ${level}` : ""}{ready.has(entry.catalogId) ? " · ready" : ""}</option>; })}</select>
      </label>
      {upgraded.length > 0 && <div className="workshop-chips" role="group" aria-label="Upgraded fighters">
        {upgraded.map((entry) => <button type="button" key={entry.catalogId} aria-pressed={entry.catalogId === fighter.catalogId} onClick={() => setChosen(entry.catalogId)}>{entry.name} <small>{rankOf(workshop, entry.catalogId).title}</small></button>)}
      </div>}
    </section>
    <div className="forge-fighter-pair">
      <CharacterCard fighter={fighter} className="forge-fighter-card" lazy={false} />
      <FighterTrack key={fighter.catalogId} fighter={fighter} workshop={workshop} wallet={wallet} seals={seals} onChange={keep} {...(screen ? { actionsInto: actionRow } : {})} />
    </div>
  </>;
  // One tree in both modes (a phone turned keeps the track's state): the screen passes through when it is not one. The
  // head keeps the balance in view while the body scrolls; the header's own chip steps aside for it (workshop.css).
  const balance = screen ? balanceChip(wallet.balance) : undefined;
  return <div className={`workshop forge-gold${screen ? " is-screen" : ""}`}>
    <PfScreen head={balance} action={<div className="forge-track-action" ref={setActionRow} />}>{page}</PfScreen>
  </div>;
}
