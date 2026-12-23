// The Temp contract run start (idea 1, the Hiring Round; registered in app/ladder/run-starts.ts): pick a temp, draft
// eight cards one of three at a time, then fight on the real shared mat until three hires or two warning slips. The
// panel shows the contract's four states: signing, drafting, fighting and the end. Every rule is in
// engine/ladder/temp-contract.mjs; the save, the launch and the pay are in ./temp-contract-store.ts.
import { useEffect, useMemo, useRef, useState } from "react";
import { CharacterCard } from "../../cards/character-card";
import { artistUrl } from "../../cards/card-art";
import { stepRng } from "../run-seeds";
import { BY_ID as FIGHTER_BY_ID, shortName } from "../ladder-fighters";
import type { RunStartProps } from "../run-starts";
import { useTempContractSave } from "./temp-contract-return";
import { localDayNumber } from "../../today/local-day";
import { activityIsSaved } from "../../today/event-handoff";
import {
  boutDifficulty, boutEvent, closeContract, contractFighters, contractOver, contractStatus, fightBout, hirePay, hiresOf,
  opponentAt, readTempContracts, signContract, signedOn, signsAtFullPay, slipsOf, takePick, TEMP_PAY, tempData,
  canKeepCard, keepDraftedCard, keptCardKey, TEMP_KEEP, walkOut, type TempContract, type TempContractSave,
} from "./temp-contract-store";
import { careerStore, economy } from "../../career/career";
import { radioArrowKeys } from "../../ui/radio-keys";
import "./hiring.css";
import { formatAmount } from "../../ui/amount";

type DraftCard = { catalogId: string; name: string; cardType?: string; subtype?: string; fpCost?: number; rarity?: string; rulesText?: string; edition?: string };
const RESUMES = 3;
const LEVEL_NAMES: Record<string, string> = { student: "Student", certified: "Certified", master: "Master" };

/** A tally like "■■□ 2 of 3" whose words are what a screen reader hears. */
function Tally({ label, count, of, tone }: { label: string; count: number; of: number; tone: "hire" | "slip" }) {
  return <div className={`temp-tally is-${tone}`}>
    <dt>{label}</dt>
    <dd aria-label={`${count} of ${of}`}><span aria-hidden="true">{Array.from({ length: of }, (_, index) => <i key={index} className={index < count ? "is-on" : undefined} />)}</span> {count}/{of}</dd>
  </div>;
}

/**
 * Moves focus to a heading whenever `key` changes (a pick taken, a bout filed), so keyboard users land on the new step.
 * Only from inside the panel or from nowhere: a bout filed while the live pop-up shows its result leaves focus there.
 */
function useFocusOn(key: string) {
  const ref = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const heading = ref.current;
    const at = document.activeElement;
    if (heading && (!at || at === document.body || heading.closest("section")?.contains(at))) heading.focus({ preventScroll: false });
  }, [key]);
  return ref;
}


export function TempContractPanel(_props: RunStartProps) {
  const [saved, setSaved] = useTempContractSave();
  const contract = saved.contract;
  const step = contract ? `${contract.id}:${contractStatus(contract)}:${contract.draft.picks.length}:${contract.bouts.length}` : "none";
  const heading = useFocusOn(step);
  return <section className="temp-contract" aria-labelledby="temp-contract-title">
    <header className="temp-contract-head">
      <span className="temp-contract-tape" aria-hidden="true" />
      <p className="eyebrow">Temp contract</p>
      <h2 id="temp-contract-title" ref={heading} tabIndex={-1}>{!contract ? "The Hiring Round" : contractStatus(contract) === "drafting" ? `Draft pick ${contract.draft.picks.length + 1} of ${contract.draft.rules.picks}` : contractOver(contract) ? (contractStatus(contract) === "won" ? "Contract cleared" : "Contract ended") : "The interviews"}</h2>
    </header>
    {!contract && <SignContract saved={saved} onSign={(fighterId) => setSaved(signContract(fighterId))} />}
    {contract && contractStatus(contract) === "drafting" && <Draft contract={contract} onPick={(id) => setSaved(takePick(contract, id))} onWalkOut={() => setSaved(walkOut(contract))} />}
    {contract && contractStatus(contract) === "fighting" && <Interviews contract={contract} onWalkOut={() => setSaved(walkOut(contract))} />}
    {contract && contractOver(contract) && <ContractEnd contract={contract} onKept={() => setSaved(readTempContracts())} onClose={() => setSaved(closeContract())} />}
  </section>;
}

/** What a hire pays on a contract signed now, in words; nothing when the pay rule is off. */
function payWords(saved: TempContractSave) {
  if (TEMP_PAY.perHireMerit <= 0) return "Each bout pays like any match.";
  const full = signsAtFullPay(TEMP_PAY, signedOn(saved, localDayNumber()));
  const merit = Math.floor(TEMP_PAY.perHireMerit * (full ? 1 : TEMP_PAY.overCapShare));
  const left = Math.max(0, TEMP_PAY.fullPayContractsPerDay - signedOn(saved, localDayNumber()));
  return `Each bout pays like any match, and each hire adds ${formatAmount(merit)} Merit${full ? ` (${left} full-pay contract${left === 1 ? "" : "s"} left today)` : " (today's full-pay contracts are used up)"}.`;
}

function SignContract({ saved, onSign }: { saved: TempContractSave; onSign: (fighterId: string) => void }) {
  // Three résumés on the desk, dealt by the day: no collection needed (that is the point of a temp).
  const resumes = useMemo(() => {
    const day = localDayNumber();
    const pool = contractFighters(tempData().cards).filter((id) => FIGHTER_BY_ID.has(id));
    const rng = stepRng(day, saved.signed.day === day ? saved.signed.count : 0, 0x7e05);
    const deck = [...pool];
    return Array.from({ length: Math.min(RESUMES, deck.length) }, () => deck.splice(Math.floor(rng.next() * deck.length), 1)[0]);
  }, [saved.signed.day, saved.signed.count]);
  const [chosen, setChosen] = useState<string | null>(null);
  const { record } = saved;
  return <>
    <p className="temp-contract-lede">Draft a temp deck: eight picks, one of three at a time. Then fight on the mat until three hires or two warning slips. Your opponents draft too.</p>
    <p className="temp-contract-note" id="temp-contract-pay">{payWords(saved)} Walking out counts as a warning slip.</p>
    <ul className="temp-resumes" id="temp-contract-resumes" aria-label="Résumés on the desk">
      {resumes.map((id) => {
        const fighter = FIGHTER_BY_ID.get(id)!;
        const isChosen = chosen === id;
        return <li key={id}><button type="button" aria-pressed={isChosen} aria-describedby="temp-contract-pay" className={isChosen ? "is-chosen" : undefined} onClick={() => setChosen(id)}
          aria-label={`${fighter.name}: ${fighter.stats?.ATK ?? "?"} ATK, ${fighter.stats?.DEF ?? "?"} DEF, ${fighter.stats?.Speed ?? "?"} Speed`}>
          <CharacterCard fighter={fighter as never} decorative />
          <span className="temp-resume-name">{isChosen && <b aria-hidden="true">✓ </b>}{shortName(id)}</span>
        </button></li>;
      })}
    </ul>
    {record.contracts > 0 && <p className="temp-contract-note">Your record: {record.contracts} contract{record.contracts === 1 ? "" : "s"}, {record.cleared} cleared, {record.hires} hire{record.hires === 1 ? "" : "s"}.</p>}
    <div className={`temp-contract-actions${chosen ? " pf-pinned-cta" : ""}`}>
      <button type="button" className="button primary" disabled={!chosen} onClick={() => chosen && onSign(chosen)}>{chosen ? <>Sign {shortName(chosen)}'s temp contract <span aria-hidden="true">→</span></> : "Pick a résumé to sign"}</button>
    </div>
  </>;
}

/** Walking out asks once, in place: it costs a warning slip and ends the contract. */
function WalkOut({ onWalkOut }: { onWalkOut: () => void }) {
  const [asking, setAsking] = useState(false);
  const confirm = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const wasAsking = useRef(false);
  // Opening the question focuses its answer; closing it (Stay on, Escape) puts focus back on Walk out.
  useEffect(() => { if (asking) confirm.current?.focus(); else if (wasAsking.current) opener.current?.focus(); wasAsking.current = asking; }, [asking]);
  const stay = () => setAsking(false);
  if (!asking) return <button type="button" ref={opener} className="button ghost temp-walk-out" onClick={() => setAsking(true)}>Walk out</button>;
  return <div className="temp-walk-confirm" role="group" aria-labelledby="temp-walk-question" onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); stay(); } }}>
    <p id="temp-walk-question">Walk out? It counts as a warning slip and ends the contract.</p>
    <button type="button" ref={confirm} className="button" onClick={onWalkOut}>Walk out</button>
    <button type="button" className="button ghost" onClick={stay}>Stay on</button>
  </div>;
}

function offerSummary(rules: string) {
  const lead = rules.split(/(?<=[.!?])\s+/, 1)[0];
  if (lead.length <= 95) return lead;
  return `${lead.slice(0, 92).replace(/\s+\S*$/, "")}…`;
}

function Draft({ contract, onPick, onWalkOut }: { contract: TempContract; onPick: (catalogId: string) => void; onWalkOut: () => void }) {
  const byId = useMemo(() => new Map((tempData().cards as DraftCard[]).map((card) => [card.catalogId, card])), []);
  const [chosen, setChosen] = useState<string | null>(null);
  useEffect(() => setChosen(null), [contract.draft.picks.length]);
  const position = contract.draft.picks.length + 1;
  const offer = contract.draft.offer.map((id) => byId.get(id)).filter((card): card is DraftCard => Boolean(card));
  return <>
    <p className="temp-contract-lede" id="temp-draft-hint">Choose one card for {shortName(contract.fighterId)}’s starter deck. After {contract.draft.rules.picks} picks, you’ll start the interviews.</p>
    <ul className="temp-offer" aria-label="Cards on offer">
      {offer.map((card) => {
        const url = artistUrl({ ...card, edition: "second-printing" } as never);
        const isChosen = chosen === card.catalogId;
        return <li key={card.catalogId}><button type="button" aria-pressed={isChosen} aria-describedby="temp-draft-hint" className={isChosen ? "is-chosen" : undefined} onClick={() => setChosen(card.catalogId)}>
          {url ? <img src={url} alt="" loading="lazy" /> : <span className="temp-offer-mark" aria-hidden="true">✦</span>}
          <b>{card.name}</b>
          <span className="temp-offer-meta">{[card.subtype || card.cardType, Number.isFinite(card.fpCost) ? `${card.fpCost} FP` : null, card.rarity].filter(Boolean).join(" · ")}</span>
          {card.rulesText && <span className="temp-offer-text">{offerSummary(card.rulesText)}</span>}
        </button>{card.rulesText && card.rulesText !== offerSummary(card.rulesText) && <details className="temp-offer-rules"><summary>Full rules for {card.name}</summary><p>{card.rulesText}</p></details>}</li>;
      })}
    </ul>
    {/* Pinned once a card is chosen, so the confirm stays on screen above the phone's bottom bar (as the Ladder's clock-in). */}
    <div className={`temp-contract-actions${chosen ? " pf-pinned-cta" : ""}`}>
      <span className="temp-draft-position">Pick {position} of {contract.draft.rules.picks}</span>
      <button type="button" className="button primary" disabled={!chosen} onClick={() => chosen && onPick(chosen)}>{chosen ? <>Hire {byId.get(chosen)?.name ?? "this card"} <span aria-hidden="true">→</span></> : "Pick a card to hire"}</button>
    </div>
    <div className="temp-contract-actions"><WalkOut onWalkOut={onWalkOut} /></div>
    <TempDeck contract={contract} byId={byId} />
  </>;
}

function TempDeck({ contract, byId }: { contract: TempContract; byId: Map<string, DraftCard> }) {
  if (!contract.draft.picks.length) return null;
  const roleCounts = new Map<string, number>();
  for (const id of contract.draft.picks) {
    const role = byId.get(id)?.cardType ?? "Card";
    roleCounts.set(role, (roleCounts.get(role) ?? 0) + 1);
  }
  return <details className="temp-deck">
    <summary>Your picks ({contract.draft.picks.length} of {contract.draft.rules.picks})</summary>
    <p>{[...roleCounts].map(([role, count]) => `${role} ${count}`).join(" · ")}</p>
    <ul>{contract.draft.picks.map((id, index) => <li key={`${id}-${index}`}>{byId.get(id)?.name ?? id}</li>)}</ul>
  </details>;
}

function Record({ contract }: { contract: TempContract }) {
  return <dl className="temp-record" aria-live="polite">
    <Tally label="Hires" count={hiresOf(contract)} of={contract.draft.rules.winsNeeded} tone="hire" />
    <Tally label="Warning slips" count={slipsOf(contract)} of={contract.draft.rules.strikesAllowed} tone="slip" />
  </dl>;
}

function BoutList({ contract }: { contract: TempContract }) {
  if (!contract.bouts.length) return null;
  return <ol className="temp-bouts" aria-label="Interviews so far">
    {contract.bouts.map((bout) => <li key={bout.at}>
      <span>Bout {bout.at + 1}: vs {shortName(bout.opponentId)}</span>
      <span className={`temp-stamp ${bout.won ? "is-hire" : "is-slip"}`}>{bout.won ? "Hired" : "Slip"}</span>
    </li>)}
  </ol>;
}

function Interviews({ contract, onWalkOut }: { contract: TempContract; onWalkOut: () => void }) {
  const byId = useMemo(() => new Map((tempData().cards as DraftCard[]).map((card) => [card.catalogId, card])), []);
  const opponentId = useMemo(() => opponentAt(contract, tempData()), [contract]);
  const level = LEVEL_NAMES[boutDifficulty(contract)] ?? boutDifficulty(contract);
  const bout = contract.bouts.length + 1;
  const savedBout = activityIsSaved(boutEvent(contract));
  const hiresLeft = contract.draft.rules.winsNeeded - hiresOf(contract);
  const slipsLeft = contract.draft.rules.strikesAllowed - slipsOf(contract);
  const last = contract.bouts.at(-1);
  return <>
    <Record contract={contract} />
    <p className="temp-contract-lede">Bout {bout}: {shortName(contract.fighterId)} against {shortName(opponentId)}, who drafted a temp deck of their own ({level} judgement).</p>
    <p className="temp-contract-note">{hiresLeft === 1 ? "One more hire clears this contract" : `${hiresLeft} more hires clear this contract`}. {slipsLeft === 1 ? "Your next slip ends it." : `${slipsLeft} more slips end it.`}</p>
    {last?.won && <p className="temp-contract-note">Last interview hired. The current contract rate is {hirePay(contract)} Merit per eligible hire, and the next interview uses {level} judgement.</p>}
    <div className="temp-contract-actions">
      <button type="button" className="button primary" onClick={() => fightBout(contract)}>{savedBout ? "Resume" : "Fight"} bout {bout} on the mat <span aria-hidden="true">→</span></button>
      {!savedBout && <button type="button" className="button" onClick={() => fightBout(contract, { onAuto: true })}>Start it on Auto</button>}
      <WalkOut onWalkOut={onWalkOut} />
    </div>
    <p className="temp-contract-note">On the mat you can hand any bout to Auto, or take it back, whenever you like.</p>
    <BoutList contract={contract} />
    <TempDeck contract={contract} byId={byId} />
  </>;
}

const KEEP_REFUSED: Record<string, string> = {
  owned: "You already own that card. Pick another.",
  "not-collectible": "That card can't join a collection. Pick another.",
  "no-career": "Nothing is filed without a career.",
  claimed: "A card from this contract is already kept, on this device or another.",
};

/** After enough hires (packs.json hiring-round keepCardAfterWins), one drafted card the player picks joins the collection. */
function KeepOne({ contract, onKept }: { contract: TempContract; onKept: () => void }) {
  const byId = useMemo(() => new Map((tempData().cards as DraftCard[]).map((card) => [card.catalogId, card])), []);
  const state = careerStore.get().state;
  const owned = state ? economy.ownedCards(state) : new Set<string>();
  const cards = [...new Set(contract.draft.picks)];
  const keepable = (id: string) => !owned.has(keptCardKey(id)) && economy.isCollectible(keptCardKey(id));
  const [choice, setChoice] = useState<string | null>(null);
  const [issue, setIssue] = useState("");
  const name = (id: string) => byId.get(id)?.name ?? id;
  if (!cards.some(keepable)) return <p className="temp-contract-note">{hiresOf(contract)} hires earn a card to keep, but you already own every card you drafted.</p>;
  const keep = () => {
    if (!choice) return;
    const refused = keepDraftedCard(contract, choice);
    if (refused) { setIssue(KEEP_REFUSED[refused] ?? "That card could not be kept. Try again."); return; }
    onKept();
  };
  return <section className="temp-keep" aria-labelledby="temp-keep-title">
    <h3 id="temp-keep-title">Keep one card</h3>
    <p className="temp-contract-note">{hiresOf(contract)} hires: one card you drafted joins your collection.</p>
    <div className="temp-keep-cards" role="radiogroup" aria-labelledby="temp-keep-title" onKeyDown={radioArrowKeys}>
      {cards.map((id) => {
        const open = keepable(id);
        const first = choice === null && id === cards.find(keepable);
        return <button key={id} type="button" role="radio" aria-checked={choice === id} tabIndex={choice === id || first ? 0 : -1} disabled={!open} className="temp-keep-card" onClick={() => { setChoice(id); setIssue(""); }}>
          <b>{name(id)}</b><small>{open ? byId.get(id)?.cardType ?? "Card" : "Already yours"}</small>
        </button>;
      })}
    </div>
    {issue && <p className="temp-contract-note" role="alert">{issue}</p>}
    <div className="temp-contract-actions"><button type="button" className="button primary" disabled={!choice} onClick={keep}>{choice ? `Keep ${name(choice)}` : "Pick a card to keep"}</button></div>
  </section>;
}

function ContractEnd({ contract, onKept, onClose }: { contract: TempContract; onKept: () => void; onClose: () => void }) {
  const cleared = contractStatus(contract) === "won";
  const perHire = hirePay(contract);
  return <>
    <p className={`temp-stamp temp-stamp--big ${cleared ? "is-hire" : "is-slip"}`}>{cleared ? "Hired" : "Two slips"}</p>
    <Record contract={contract} />
    {perHire > 0 && <p className="temp-contract-note">Hire pay: {hiresOf(contract)} × {perHire} Merit = {hiresOf(contract) * perHire} Merit{contract.fullPay ? "" : " (past today's full-pay contracts)"}.</p>}
    {canKeepCard(contract, TEMP_KEEP) ? <KeepOne contract={contract} onKept={onKept} />
      : contract.kept ? <p className="temp-contract-note">Kept for your collection: <b>{(tempData().cards as DraftCard[]).find((card) => card.catalogId === contract.kept)?.name ?? contract.kept}</b>. The rest of the temp deck is dissolved.</p>
      : <p className="temp-contract-note">The temp deck is dissolved; nothing drafted joins your collection{TEMP_KEEP.afterWins ? ` (${TEMP_KEEP.afterWins} hires keep a card)` : ""}.</p>}
    <BoutList contract={contract} />
    <div className="temp-contract-actions"><button type="button" className="button primary" onClick={onClose}>File it and take a new contract</button></div>
  </>;
}
