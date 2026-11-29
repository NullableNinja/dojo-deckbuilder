// Personnel Files (#personnel): a manila folder for every fighter. Played fighters show their record, seals,
// favourite cards and voice; unplayed ones wait with "no record on file". "Fight as" starts a Quick Duel.
import { useMemo, useState } from "react";
import cardsJson from "./data/cards.json";
import { artistUrl, fighterIllustrationUrl } from "./card-art";
import { favouriteCards, sealsFor, sealTitle, usePersonnel, type FighterRecord } from "./personnel.ts";
import { allRivalries, voiceLine } from "./fighter-voices.ts";
import { fighterPowers } from "./fighter-abilities";
import { clashCardByCatalogId } from "./clash-engine.ts";
import { queueLaunch } from "./launch-queue.ts";
import { navigate } from "./routing";
import "./personnel.css";

type Fighter = { catalogId: string; name: string; cardType: string; flavorText?: string | null; stats?: Record<string, string | number> };
const FIGHTERS = (cardsJson as unknown as { cards: Fighter[] }).cards.filter((card) => card.cardType === "Character").sort((a, b) => a.name.localeCompare(b.name));
const byId = new Map(FIGHTERS.map((card) => [card.catalogId, card]));

function fightAs(fighter: Fighter) {
  const others = FIGHTERS.filter((card) => card.catalogId !== fighter.catalogId);
  const opponent = others[Math.floor(Math.random() * others.length)];
  // No card pool named, so the table uses your collection and pays like any match.
  queueLaunch({ mode: "quick-duel", fighterId: fighter.catalogId, opponentId: opponent.catalogId, seed: Math.floor(Math.random() * 2 ** 31) || 1, table: { tempo: true, locations: true, balancedMarket: true, houseRules: [] }, difficulty: "certified", event: { kind: "personnel", id: fighter.catalogId } });
  navigate({ page: "playtest" });
}

function SealRow({ record }: { record: FighterRecord | undefined }) {
  return <ul className="personnel-seals" aria-label="Mastery seals">{sealsFor(record).map((seal) => <li key={seal.id} className={`is-${seal.id}${seal.earned ? " is-earned" : ""}`} title={`${seal.name}: ${seal.need}`}><span aria-hidden="true">{seal.earned ? "★" : ""}</span><span className="sr-only">{seal.name} {seal.earned ? "earned" : `${Math.round(seal.progress * 100)}%`}</span></li>)}</ul>;
}

function FileDetail({ fighter, record, onClose }: { fighter: Fighter; record: FighterRecord | undefined; onClose: () => void }) {
  const seals = sealsFor(record);
  const title = sealTitle(fighter.name, seals);
  const powers = fighterPowers((clashCardByCatalogId(fighter.catalogId) as { rulesText?: string } | undefined)?.rulesText);
  const rivals = allRivalries().filter((rivalry) => rivalry.fighters.includes(fighter.catalogId));
  const favourites = favouriteCards(record);
  return <section className="personnel-file" aria-labelledby="personnel-file-title">
    <span className="personnel-tab">FILE · {fighter.catalogId}</span>
    <button type="button" className="modal-close" onClick={onClose} aria-label="Close the file">×</button>
    <div className="personnel-file-grid">
      <figure><img src={fighterIllustrationUrl(fighter)} alt="" /><figcaption>{title ?? "No seal yet"}</figcaption></figure>
      <div className="personnel-file-copy">
        <span className="eyebrow">Personnel file</span>
        <h2 id="personnel-file-title">{fighter.name}</h2>
        {fighter.flavorText && <p className="personnel-flavor">“{fighter.flavorText}”</p>}
        <dl className="personnel-stats">
          <div><dt>Matches</dt><dd>{record?.matches ?? 0}</dd></div>
          <div><dt>Wins</dt><dd>{record?.wins ?? 0}</dd></div>
          <div><dt>Damage dealt</dt><dd>{record?.damage ?? 0}</dd></div>
          <div><dt>Biggest hit</dt><dd>{record?.biggest ?? 0}</dd></div>
          <div><dt>Fastest win</dt><dd>{record?.fastestWin ? `R${record.fastestWin}` : "—"}</dd></div>
        </dl>
        <h3>Mastery seals</h3>
        <ol className="personnel-seal-list">{seals.map((seal) => <li key={seal.id} className={`is-${seal.id}${seal.earned ? " is-earned" : ""}`}><b>{seal.name}</b><span>{seal.need}</span><i role="meter" aria-label={`${seal.name} progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(seal.progress * 100)}><em style={{ width: `${seal.progress * 100}%` }} /></i></li>)}</ol>
        {favourites.length > 0 && <><h3>Favourite filings</h3><ul className="personnel-favourites">{favourites.map(([catalogId, count]) => { const card = clashCardByCatalogId(catalogId); return card ? <li key={catalogId}><button type="button" onClick={() => navigate({ page: "cards", cardId: catalogId })}><img src={artistUrl(card)} alt="" /><span>{card.name}</span><small>played {count}×</small></button></li> : null; })}</ul></>}
        {powers.length > 0 && <><h3>Registered abilities</h3><ul className="personnel-powers">{powers.map((power, index) => <li key={index}><b>{power.belt ? `${power.belt} Belt${power.name ? ` · ${power.name}` : ""}` : "Always on"}</b> {power.text}</li>)}</ul></>}
        <h3>On the record</h3>
        <blockquote className="personnel-quote">“{voiceLine(fighter.catalogId, "taunt", 0)}”</blockquote>
        {rivals.map((rivalry) => { const other = byId.get(rivalry.fighters.find((id) => id !== fighter.catalogId) ?? ""); return <p key={rivalry.id} className="personnel-rival">Rivalry on file: <b>{rivalry.name}</b> with {other?.name}</p>; })}
        <div className="personnel-actions"><button type="button" className="bout-fight" onClick={() => fightAs(fighter)}>Fight as {fighter.name} <span aria-hidden="true">→</span></button><button type="button" className="button ghost" onClick={() => navigate({ page: "cards", cardId: fighter.catalogId })}>See the card</button></div>
      </div>
    </div>
  </section>;
}

export default function PersonnelPage() {
  const personnel = usePersonnel();
  const [open, setOpen] = useState<string | null>(null);
  const played = useMemo(() => FIGHTERS.filter((fighter) => personnel.fighters[fighter.catalogId]?.matches), [personnel]);
  const sealsEarned = FIGHTERS.reduce((sum, fighter) => sum + sealsFor(personnel.fighters[fighter.catalogId]).filter((seal) => seal.earned).length, 0);
  const chosen = open ? byId.get(open) : null;
  return <main className="page-shell shell personnel-page" aria-labelledby="personnel-title">
    <header className="replay-hero"><div><span className="eyebrow">Human resources · strictly confidential</span><h1 id="personnel-title">Personnel Files</h1><p>Every fighter you play builds a file: matches, wins, damage, their biggest hit and the cards they reach for. Bronze, Silver and Gold seals mark your mastery, and each seal grants a title.</p></div><div className="kata-tally"><b>{played.length}</b><span>of {FIGHTERS.length} on file · {sealsEarned} seals</span></div></header>
    {chosen && <FileDetail fighter={chosen} record={personnel.fighters[chosen.catalogId]} onClose={() => setOpen(null)} />}
    <ol className="personnel-cabinet">{FIGHTERS.map((fighter) => {
      const record = personnel.fighters[fighter.catalogId];
      return <li key={fighter.catalogId}><button type="button" className={`personnel-folder${record?.matches ? "" : " is-empty"}${open === fighter.catalogId ? " is-open" : ""}`} onClick={() => { setOpen(fighter.catalogId); window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }} aria-label={`${fighter.name}: ${record?.matches ? `${record.wins} wins in ${record.matches} matches` : "no record on file"}`}>
        <span className="personnel-folder-tab">{fighter.name}</span>
        <img src={fighterIllustrationUrl(fighter)} alt="" loading="lazy" decoding="async" />
        <span className="personnel-folder-line">{record?.matches ? `${record.wins}–${record.matches - record.wins}` : "No record on file"}</span>
        <SealRow record={record} />
      </button></li>;
    })}</ol>
  </main>;
}
