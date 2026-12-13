// Personnel Files (#personnel): a manila folder for every fighter, now with the Living Dojo behind it (LD-05).
// Each file has tabs: the public profile and biography, the match record and seals, relationships with overheard
// exchanges, the fighter's chapters in Story Mode (app/career/personnel-story.tsx: read-only, they are played on the Story Mode
// board), classified records (sealed until every chapter is won, then the Gold Seal), and the cases and
// cards that mention them. Under the cabinet sits the Investigation Archive. Dossiers load
// when a file is opened; locked text is never put on the page, so it cannot be found by search or hover.
import { PagerSteps, PageTabs, usePager, usePageTab, type PageTab } from "../ui/page-tabs";
import { RosterStrip } from "../play/roster-strip";
import { jobsByFighter, jobsForClient, readJobProgress, trusts, TRUST_JOBS, type JobProgress } from "../today/job-progress";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { useMediaQuery } from "../ui/use-media-query";
import { playFoley } from "../ui/paper-foley";
import cardsJson from "../data/cards.json";
import secondPrintingPack from "../../content/editions/second-printing/runtime.json";
import { artistUrl, fighterIllustrationUrl } from "../cards/card-art";
import { CharacterCard } from "../cards/character-card";
import { favouriteCards, sealsFor, sealTitle, usePersonnel, type FighterRecord, type Personnel, type Seal } from "./personnel.ts";
import { TOP_GRADE, UNLOCK_SEAL } from "../../engine/ladder/pay-grades.mjs";

/** The record sheet's Pay grade row: the highest grade cleared, Grade 1 waiting once the seal is earned, else what opens it. */
const payGradeWords = (cleared: number, seals: Seal[]) => cleared ? `Grade ${cleared} of ${TOP_GRADE}` : seals.some((seal) => seal.id === UNLOCK_SEAL && seal.earned) ? "Grade 1 open on the Ladder" : "Opens with the Gold Seal";
import { voiceLine } from "../mat/fighter-voices.ts";
import { fighterPowers } from "../mat/fighter-abilities";
import { clashCardByCatalogId } from "../mat/clash-engine.ts";
import { OFFERS_AUTO, queueLaunch } from "../play/launch-queue.ts";
import { matchTable } from "../result/match-edition";
import { navigate, replaceRoute } from "../shell/routing";
import { campaignDone, caseAccess, recordOpen, unlockHint, useLivingSave, type CaseFile, type Dossier, type Facts, type LivingSave } from "./living-dojo";
import { livingEntry, useArchive, useDossier } from "./living-dojo-load";
import { hasStoryArc, StoryPanel } from "./personnel-story";
import { CommendationLine } from "../forge/workshop-commendation-line";
import "./personnel.css";
import { HeroIntro } from "../home/hero-intro";
import { useShellHold } from "../shell/shell-busy-hooks";
import { LAYER, TopLayer } from "../shell/top-layer";

type Fighter = { catalogId: string; name: string; cardType: string; flavorText?: string | null; rulesText?: string | null; image?: string | null; stats?: Record<string, string | number> };
const FIGHTERS = (cardsJson as unknown as { cards: Fighter[] }).cards.filter((card) => card.cardType === "Character").sort((a, b) => a.name.localeCompare(b.name));
const byId = new Map(FIGHTERS.map((card) => [card.catalogId, card]));
type PlayedCard = { catalogId: string; name: string; edition?: string };
const SECOND_PRINTING = new Map((secondPrintingPack as unknown as { cards: PlayedCard[] }).cards.map((card) => [card.catalogId, { ...card, edition: "second-printing" }]));
/** A card the lore names opens in the Card Library: the card of that catalog ID (a renamed card opens under its
 * current name; the Library is one printing since cut-over M11). */
function openLoreCard(catalogId: string, _name: string) {
  navigate({ page: "cards", cardId: catalogId });
}
/** A favourite card by its collection key ("SP:<id>") and where its Library page is. A key of the retired cards (no
 * prefix) is not shown: its catalog ID may name another card now. */
function playedCard(key: string): { card: PlayedCard; open: () => void } | null {
  const card = key.startsWith("SP:") ? SECOND_PRINTING.get(key.slice(3)) : undefined;
  return card ? { card, open: () => navigate({ page: "cards", cardId: card.catalogId }) } : null;
}
const nameOf = (id: string) => byId.get(id)?.name ?? id;
const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "reduced";

function fightAs(fighter: Fighter) {
  const others = FIGHTERS.filter((card) => card.catalogId !== fighter.catalogId);
  const opponent = others[Math.floor(Math.random() * others.length)];
  // No card pool named, so the table uses your collection and pays like any match.
  queueLaunch({ mode: "quick-duel", fighterId: fighter.catalogId, opponentId: opponent.catalogId, seed: Math.floor(Math.random() * 2 ** 31) || 1, table: matchTable("personnel", { tempo: true, locations: true, balancedMarket: true, houseRules: [] as string[] }), difficulty: "certified", event: { kind: "personnel", id: fighter.catalogId }, auto: OFFERS_AUTO });
  navigate({ page: "playtest" });
}

const factsFor = (save: LivingSave, personnel: Personnel, jobs: JobProgress = readJobProgress()): Facts => ({
  completed: (id) => campaignDone(save, id),
  trusted: (id) => trusts(jobs, id),
  mastered: (id) => Boolean(sealsFor(personnel.fighters[id]).find((seal) => seal.id === "gold")?.earned),
});

/** The file's Story button: where the fighter's chapters are played now. */
function storyButtonLabel(fighterId: string, done: boolean) {
  return `Story Mode${hasStoryArc(fighterId) ? "" : ": later arc"}${done ? " ✓" : ""}`;
}

function SealRow({ record }: { record: FighterRecord | undefined }) {
  return <ul className="personnel-seals" aria-label="Mastery seals">{sealsFor(record).map((seal) => <li key={seal.id} className={`is-${seal.id}${seal.earned ? " is-earned" : ""}`} title={`${seal.name}: ${seal.need}`}><span aria-hidden="true">{seal.earned ? "★" : ""}</span><span className="sr-only">{seal.name} {seal.earned ? "earned" : `${Math.round(seal.progress * 100)}%`}</span></li>)}</ul>;
}

// ---------- Tabs ----------

type TabId = "profile" | "record" | "relationships" | "story" | "classified" | "cases";
const TABS: { id: TabId; label: string }[] = [
  { id: "profile", label: "Profile" }, { id: "record", label: "Record" }, { id: "relationships", label: "Relationships" },
  { id: "story", label: "Story" }, { id: "classified", label: "Classified" }, { id: "cases", label: "Cases & lore" },
];

const TAB_LABELS = TABS.map((entry) => entry.label);

function FileTabs({ value, onChange, badges }: { value: TabId; onChange: (tab: TabId) => void; badges: Partial<Record<TabId, string>> }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (event: KeyboardEvent, index: number) => {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    const jump = event.key === "Home" ? 0 : event.key === "End" ? TABS.length - 1 : null;
    if (!step && jump === null) return;
    event.preventDefault();
    const next = jump ?? (index + step + TABS.length) % TABS.length;
    onChange(TABS[next].id);
    refs.current[next]?.focus();
  };
  return <div className="personnel-tabs" role="tablist" aria-label="File sections">{TABS.map((tab, index) => <button key={tab.id} ref={(node) => { refs.current[index] = node; }} type="button" role="tab" id={`personnel-tab-${tab.id}`} aria-selected={value === tab.id} aria-controls={`personnel-panel-${tab.id}`} tabIndex={value === tab.id ? 0 : -1} className={value === tab.id ? "is-on" : ""} onClick={() => onChange(tab.id)} onKeyDown={(event) => onKey(event, index)}>{tab.label}{badges[tab.id] && <small>{badges[tab.id]}</small>}</button>)}</div>;
}

const PUBLIC_LABELS: [string, string][] = [
  ["routine", "Daily routine"], ["greatestFear", "Greatest fear"], ["favoritePossession", "Favourite possession"], ["guiltyPleasure", "Guilty pleasure"],
  ["favoriteSnackOrRitual", "Snack or ritual"], ["worstHabit", "Worst habit"], ["embarrassingMemory", "Most embarrassing memory"],
];

function ProfilePanel({ fighter, dossier, onOpen }: { fighter: Fighter; dossier: Dossier; onOpen: (id: string) => void }) {
  const bio = dossier.biography;
  const profile = dossier.profile.public as Record<string, unknown> & { emergencyContact?: { fighterId: string; reason: string } };
  const contact = profile.emergencyContact;
  // Phones fold "At a glance" behind one row, so the Profile tab is the biography first (mobile audit reference-5).
  const phone = useMediaQuery("(max-width: 600px), (max-height: 500px) and (orientation: landscape)");
  const glance = <>
      <dl>
        {bio.flaw && <div><dt>Flaw</dt><dd>{bio.flaw}</dd></div>}
        {bio.signatureConcept && <div><dt>Signature</dt><dd>{bio.signatureConcept}</dd></div>}
        {PUBLIC_LABELS.map(([key, label]) => typeof profile[key] === "string" ? <div key={key}><dt>{label}</dt><dd>{profile[key] as string}</dd></div> : null)}
        {contact && <div><dt>Emergency contact</dt><dd><button type="button" className="text-link" onClick={() => onOpen(contact.fighterId)}>{nameOf(contact.fighterId)}</button>. {contact.reason}</dd></div>}
      </dl>
      {dossier.sayings.length > 0 && <><h3>On the record</h3>{dossier.sayings.slice(0, 3).map((line) => <blockquote key={line.id} className="personnel-quote">“{line.text}”</blockquote>)}</>}
  </>;
  return <div className="personnel-panel-grid">
    <div className="personnel-bio">
      {bio.origin && <><h3>Origin</h3><p>{bio.origin}</p></>}
      {bio.innerLife && <><h3>Inner life</h3><p>{bio.innerLife}</p></>}
      {bio.offMat && <><h3>Off the mat</h3><p>{bio.offMat}</p></>}
    </div>
    <aside className="personnel-sheet" aria-label={`${fighter.name} at a glance`}>
      {phone
        ? <details className="personnel-glance"><summary>At a glance</summary>{glance}</details>
        : <><h3>At a glance</h3>{glance}</>}
    </aside>
  </div>;
}

function RecordPanel({ fighter, record }: { fighter: Fighter; record: FighterRecord | undefined }) {
  const seals = sealsFor(record);
  const powers = fighterPowers((clashCardByCatalogId(fighter.catalogId) as { rulesText?: string } | undefined)?.rulesText);
  const favourites = favouriteCards(record, Infinity).filter(([key]) => playedCard(key)).slice(0, 3);
  const jobs = readJobProgress();
  return <div className="personnel-record">
    <dl className="pf-sheet-fields">
      <div><dt>Matches</dt><dd>{record?.matches ?? 0}</dd></div>
      <div><dt>Wins</dt><dd>{record?.wins ?? 0}</dd></div>
      <div><dt>Damage dealt</dt><dd>{record?.damage ?? 0}</dd></div>
      <div><dt>Biggest hit</dt><dd>{record?.biggest ?? 0}</dd></div>
      <div><dt>Fastest win</dt><dd>{record?.fastestWin ? `R${record.fastestWin}` : "—"}</dd></div>
      <div><dt>Jobs done</dt><dd>{jobsByFighter(jobs, fighter.catalogId)}</dd></div>
      <div><dt>Jobs posted for you</dt><dd>{jobsForClient(jobs, fighter.catalogId)}</dd></div>
    </dl>
    <h3>Mastery seals</h3>
    <ol className="personnel-seal-list">{seals.map((seal) => <li key={seal.id} className={`is-${seal.id}${seal.earned ? " is-earned" : ""}`}><b>{seal.name}</b><span>{seal.need}</span><i role="meter" aria-label={`${seal.name} progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(seal.progress * 100)}><em style={{ width: `${seal.progress * 100}%` }} /></i></li>)}</ol>
    {favourites.length > 0 && <><h3>Favourite filings</h3><ul className="personnel-favourites">{favourites.map(([key, count]) => { const played = playedCard(key); return played ? <li key={key}><button type="button" onClick={played.open}><img src={artistUrl(played.card)} alt="" /><span>{played.card.name}</span><small>played {count}×</small></button></li> : null; })}</ul></>}
    {powers.length > 0 && <><h3>Registered abilities</h3><ul className="personnel-powers">{powers.map((power, index) => <li key={index}><b>{power.belt ? `${power.belt} Belt${power.name ? ` · ${power.name}` : ""}` : "Always on"}</b> {power.text}</li>)}</ul></>}
    <CommendationLine fighterId={fighter.catalogId} />
  </div>;
}

const RELATION_WORD: Record<string, string> = { ally: "Ally", rival: "Rival", mentor: "Mentor", student: "Student", family: "Family", friend: "Friend", nemesis: "Nemesis", foil: "Foil" };

function RelationshipsPanel({ dossier, onOpen }: { dossier: Dossier; onOpen: (id: string) => void }) {
  const [heard, setHeard] = useState<string | null>(null);
  if (!dossier.relationships.length) return <p className="personnel-empty">No relationships on file.</p>;
  return <ul className="personnel-relations">{dossier.relationships.map((relation) => {
    const talk = dossier.conversations.find((entry) => entry.relationshipId === relation.id || relation.conversationIds.includes(entry.id));
    const other = byId.get(relation.targetId);
    return <li key={relation.id} className={`is-${relation.type}`}>
      {other && <img src={fighterIllustrationUrl(other)} alt="" loading="lazy" decoding="async" />}
      <div>
        <span className="personnel-relation-type">{RELATION_WORD[relation.type] ?? relation.type}<i aria-label={`Intensity ${relation.intensity} of 3`}>{"●".repeat(Math.max(1, Math.min(3, relation.intensity)))}</i></span>
        <h4><button type="button" className="text-link" onClick={() => onOpen(relation.targetId)}>{relation.targetName}</button> · {relation.title}</h4>
        <p>{relation.sharedHistory}</p>
        {talk && <button type="button" className="personnel-overheard-toggle" aria-expanded={heard === relation.id} onClick={() => setHeard(heard === relation.id ? null : relation.id)}>{heard === relation.id ? "Hide the exchange" : "Overheard in the hallway"}</button>}
        {talk && heard === relation.id && <ol className="personnel-overheard">{talk.turns.map((turn, index) => <li key={index}><b>{nameOf(turn.speakerId)}</b> {turn.delivery === "silent_gesture_or_written_note" ? <em>(writes) {turn.text}</em> : `“${turn.text}”`}</li>)}</ol>}
      </div>
    </li>;
  })}</ul>;
}

const CLASS_LABEL: Record<string, string> = { confidential: "Confidential", highly_classified: "Highly classified" };

function ClassifiedPanel({ dossier, facts }: { dossier: Dossier; facts: Facts }) {
  const jobs = jobsForClient(readJobProgress(), dossier.id);
  const records = dossier.profile.classified;
  if (!records.length) return <p className="personnel-empty">Nothing classified. Suspicious in itself.</p>;
  return <ul className="personnel-classified">{records.map((record) => {
    const open = recordOpen(record, dossier.id, facts);
    return <li key={record.id} className={`is-${record.classification}${open ? " is-open" : " is-sealed"}`}>
      <span className="personnel-classified-stamp">{CLASS_LABEL[record.classification] ?? record.classification}</span>
      {/* A sealed record keeps its text off the page entirely. */}
      {open ? <p>{record.text}</p> : <p className="personnel-redacted"><span aria-hidden="true">████████ ██████ ███ ██████████ ████</span><span className="sr-only">Sealed.</span> <b>{unlockHint(record.unlock, nameOf)}{record.classification === "confidential" ? `, or do ${TRUST_JOBS} Job Board jobs for ${nameOf(dossier.id)} (${Math.min(jobs, TRUST_JOBS)} of ${TRUST_JOBS})` : ""}.</b></p>}
    </li>;
  })}</ul>;
}

function CasesPanel({ dossier, facts, onOpenCase }: { dossier: Dossier; facts: Facts; onOpenCase: (id: string) => void }) {
  const archive = useArchive();
  const files = (archive?.caseFiles ?? []).filter((file) => dossier.caseFileIds.includes(file.id));
  return <div className="personnel-panel-grid">
    <div>
      <h3>Case files</h3>
      {archive === undefined ? <p className="personnel-empty">Pulling the files…</p> : files.length ? <ul className="personnel-case-links">{files.map((file) => { const access = caseAccess(file, facts); return <li key={file.id}><button type="button" onClick={() => onOpenCase(file.id)}><b>{file.title}</b><small>{access === "open" ? "Report open" : access === "teaser" ? "Partly declassified" : `Sealed · ${file.fighters.length} fighters`}</small></button></li>; })}</ul> : <p className="personnel-empty">No case mentions this fighter.</p>}
    </div>
    <div>
      <h3>In the Card Library</h3>
      {dossier.cardLore.length ? <ul className="personnel-lore">{dossier.cardLore.map((lore) => <li key={lore.id}><button type="button" className="text-link" onClick={() => openLoreCard(lore.cardCatalogId, lore.cardName)}>{lore.cardName}</button><p>{lore.lore}</p></li>)}</ul> : <p className="personnel-empty">No cards on file yet.</p>}
    </div>
  </div>;
}

function FileDetail({ fighter, record, save, facts, onClose, onOpen, onOpenCase, prev, next, position, total }: { fighter: Fighter; record: FighterRecord | undefined; save: LivingSave; facts: Facts; onClose: () => void; onOpen: (id: string) => void; onOpenCase: (id: string) => void; prev: Fighter | null; next: Fighter | null; position: number; total: number }) {
  const dossier = useDossier(fighter.catalogId);
  const [tab, setTab] = useState<TabId>("profile");
  // Left/right between the file's sections: swipe the panel or the ‹ › counter (app/ui/page-tabs.tsx usePager).
  const tabIndex = Math.max(0, TABS.findIndex((entry) => entry.id === tab));
  const pager = usePager({ labels: TAB_LABELS, at: tabIndex, onTurn: (index) => setTab(TABS[index].id) });
  // The chosen tab stays in sight in the scrolling tab strip, however it was chosen. Only the strip scrolls, sideways:
  // scrollIntoView also scrolled the whole file sheet down to its tab row as it opened (mobile audit reference-4).
  useEffect(() => {
    const chosen = document.getElementById(`personnel-tab-${tab}`);
    const strip = chosen?.parentElement;
    if (!chosen || !strip) return;
    const box = chosen.getBoundingClientRect(), frame = strip.getBoundingClientRect();
    if (box.left < frame.left) strip.scrollLeft -= frame.left - box.left;
    else if (box.right > frame.right) strip.scrollLeft += box.right - frame.right;
  }, [tab]);
  const seals = sealsFor(record);
  const title = sealTitle(fighter.name, seals);
  const entry = livingEntry(fighter.catalogId);
  const won = save.campaigns[fighter.catalogId]?.nodes.length ?? 0;
  const openRecords = dossier ? dossier.profile.classified.filter((item) => recordOpen(item, fighter.catalogId, facts)).length : 0;
  const badges: Partial<Record<TabId, string>> = { story: campaignDone(save, fighter.catalogId) ? "✓" : `${won}/${entry?.nodes ?? 3}`, classified: dossier ? `${openRecords}/${dossier.profile.classified.length}` : undefined, relationships: entry ? String(entry.relationships) : undefined };
  let panel: ReactNode = null;
  if (dossier === undefined) panel = <p className="personnel-empty" role="status">Pulling the file from the cabinet…</p>;
  else if (dossier === null) panel = tab === "record" ? <RecordPanel fighter={fighter} record={record} /> : <p className="personnel-empty">This part of the file has not been filed yet.</p>;
  else panel = tab === "profile" ? <ProfilePanel fighter={fighter} dossier={dossier} onOpen={onOpen} />
    : tab === "record" ? <RecordPanel fighter={fighter} record={record} />
    : tab === "relationships" ? <RelationshipsPanel dossier={dossier} onOpen={onOpen} />
    : tab === "story" ? <StoryPanel dossier={dossier} save={save} />
    : tab === "classified" ? <ClassifiedPanel dossier={dossier} facts={facts} />
    : <CasesPanel dossier={dossier} facts={facts} onOpenCase={onOpenCase} />;
  const stats: [string, string][] = [
    ["Matches", String(record?.matches ?? 0)],
    ["Wins", record?.matches ? `${record.wins} · ${Math.round((record.wins / record.matches) * 100)}%` : "0"],
    ["Biggest hit", record?.biggest ? String(record.biggest) : "—"],
    ["Seals", `${seals.filter((seal) => seal.earned).length}/${seals.length}`],
    ["Pay grade", payGradeWords(record?.payGrade ?? 0, seals)],
    ...(dossier?.campaign ? [["Chapters", campaignDone(save, fighter.catalogId) ? "Complete" : `${won}/${entry?.nodes ?? 3}`] as [string, string]] : []),
  ];
  // An open manila folder: the inside of the front cover on the left (the clipped photo, the seals, what you can do),
  // the record sheet lying on the back cover on the right, with index dividers for its sections.
  return <section className="pf-open" aria-labelledby="personnel-file-title">
    <nav className="pf-open-nav" aria-label="Personnel files">
      <button type="button" className="pf-open-step" disabled={!prev} onClick={() => prev && onOpen(prev.catalogId)} aria-label={prev ? `Previous file: ${prev.name}` : "No previous file"}><span aria-hidden="true">←</span><span><small>Previous file</small><b>{prev?.name ?? "First in the drawer"}</b></span></button>
      <span className="pf-open-count">File {position} of {total}</span>
      <button type="button" className="pf-open-step is-next" disabled={!next} onClick={() => next && onOpen(next.catalogId)} aria-label={next ? `Next file: ${next.name}` : "No next file"}><span><small>Next file</small><b>{next?.name ?? "Last in the drawer"}</b></span><span aria-hidden="true">→</span></button>
      <button type="button" className="pf-open-close" onClick={onClose} aria-label="Close the file">×</button>
    </nav>
    <div className="pf-open-spread">
      <aside className="pf-open-left" aria-label={`${fighter.name}'s photo and actions`}>
        <figure className="pf-photo"><i className="pf-clip" aria-hidden="true" /><CharacterCard fighter={fighter} lazy={false} /><figcaption>{title ?? "No seal yet"}</figcaption></figure>
        <SealRow record={record} />
        {record?.payGrade ? <p className="pf-pay-grade"><span className="pf-pay-grade-stamp">Pay Grade {record.payGrade}</span><span className="sr-only"> of {TOP_GRADE}, cleared on the Corporate Ladder</span></p> : null}
        <p className="pf-file-number"><span>File no.</span> {fighter.catalogId}</p>
        <div className="pf-open-actions">
          <button type="button" className="button primary" onClick={() => fightAs(fighter)}>Fight as {fighter.name.split(",")[0]} <span aria-hidden="true">→</span></button>
          {dossier?.campaign && <button type="button" className="button ghost" onClick={() => setTab("story")}>{storyButtonLabel(fighter.catalogId, campaignDone(save, fighter.catalogId))}</button>}
        </div>
      </aside>
      <div className="pf-open-right">
        <span className="pf-open-tab" aria-hidden="true">{fighter.name}</span>
        <article className="pf-sheet">
          <header className="pf-letterhead"><span>Department of Competitive Safety</span><span>Personnel record · Form PF-41</span></header>
          <span className="pf-sheet-kicker">{dossier?.biography.arcTitle ?? "Fighter on file"}</span>
          <h2 id="personnel-file-title">{fighter.name}</h2>
          {fighter.flavorText && <p className="pf-sheet-flavor">{fighter.flavorText}</p>}
          <dl className="pf-sheet-fields">{stats.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
          {dossier?.biography.motivation ? <div className="pf-sheet-wants"><span>Wants</span><p>{dossier.biography.motivation}</p></div> : <blockquote className="pf-sheet-wants"><span>On the record</span><p>“{voiceLine(fighter.catalogId, "taunt", 0)}”</p></blockquote>}
          <div className="personnel-tabs-dock">
            <FileTabs value={tab} onChange={(next) => pager.turnTo(TABS.findIndex((entry) => entry.id === next), false)} badges={badges} />
            <PagerSteps labels={TAB_LABELS} at={tabIndex} onStep={(index) => pager.turnTo(index, true)} />
          </div>
          <div {...pager.panelProps} key={tab} className={`personnel-panel${pager.slideClass}`} role="tabpanel" id={`personnel-panel-${tab}`} aria-labelledby={`personnel-tab-${tab}`} tabIndex={0}>{panel}</div>
          {pager.announcement}
        </article>
      </div>
    </div>
  </section>;
}

// ---------- The file as a pop-up ----------

type Origin = { left: number; top: number; width: number; height: number };
const FLIGHT_MS = 420, HINGE_MS = 520, CLOSE_MS = 200;

/**
 * Opens a fighter's file over the page: the manila cover lifts out of the cabinet from the folder you clicked, flies
 * to the middle of the screen, takes a CONFIDENTIAL stamp, then swings open on its hinge to reveal the file. A
 * dialog: focus stays inside, Escape, the close button or the backdrop folds it away, and focus returns to the
 * folder. Opening another file from inside flips the page instead. With reduced motion it simply fades.
 */
function FileModal({ fighter, origin, onClose, children }: { fighter: Fighter; origin: Origin | null; onClose: () => void; children: (close: () => void) => ReactNode }) {
  useShellHold("modal");
  const [phase, setPhase] = useState<"flying" | "hinging" | "open" | "closing">(() => origin && !reduceMotion() ? "flying" : "open");
  const frame = useRef<HTMLDivElement>(null);
  const cover = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const timers = useRef<number[]>([]);
  const later = (ms: number, run: () => void) => { timers.current.push(window.setTimeout(run, ms)); };
  useLayoutEffect(() => {
    const overflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    if (phase === "flying" && origin && frame.current && cover.current && typeof cover.current.animate === "function") {
      const target = cover.current.getBoundingClientRect();
      const dx = origin.left + origin.width / 2 - (target.left + target.width / 2);
      const dy = origin.top + origin.height / 2 - (target.top + target.height / 2);
      cover.current.animate([
        { transform: `translate(${dx}px, ${dy}px) scale(${origin.width / target.width}, ${origin.height / target.height}) rotate(-3deg)` },
        { transform: "translate(0, -12px) scale(1.01) rotate(.6deg)", offset: .82 },
        { transform: "none" },
      ], { duration: FLIGHT_MS, easing: "cubic-bezier(.2, .8, .25, 1)" });
      playFoley("whoosh", 0.6);
      later(FLIGHT_MS - 40, () => { playFoley("stamp", 0.8); setPhase("hinging"); });
      later(FLIGHT_MS + 140, () => playFoley("slide", 0.7));
      later(FLIGHT_MS + HINGE_MS, () => setPhase("open"));
    }
    dialog.current?.focus({ preventScroll: true });
    return () => { timers.current.forEach((timer) => window.clearTimeout(timer)); document.documentElement.style.overflow = overflow; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const closing = useRef(false);
  const close = () => {
    if (closing.current) return;
    closing.current = true;
    if (reduceMotion()) { onClose(); return; }
    setPhase("closing");
    later(CLOSE_MS, onClose);
  };
  // Opening another file from inside swaps the content: keep focus in the dialog (the link that was focused is gone).
  const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } dialog.current?.focus({ preventScroll: true }); dialog.current?.querySelector(".file-modal-sheet")?.scrollTo({ top: 0 }); }, [fighter.catalogId]);
  // Escape works wherever focus is, unless a story scene is playing on top (it handles its own Escape).
  useEffect(() => {
    const onEscape = (event: globalThis.KeyboardEvent) => { if (event.key === "Escape" && !document.querySelector(".story-scene") && !event.defaultPrevented) { event.preventDefault(); close(); } };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }); // eslint-disable-line react-hooks/exhaustive-deps
  const onKey = (event: KeyboardEvent) => {
    if (event.key !== "Tab" || !dialog.current) return;
    const focusable = [...dialog.current.querySelectorAll<HTMLElement>("button:not([disabled]), [href], [tabindex='0']")].filter((element) => element.offsetParent !== null && !element.closest(".story-scene"));
    if (!focusable.length) return;
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  };
  return <TopLayer rank={LAYER.page}><div className={`file-modal is-${phase}`} onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
    <div ref={dialog} className="file-modal-dialog" role="dialog" aria-modal="true" aria-labelledby="personnel-file-title" tabIndex={-1} onKeyDown={onKey}>
      <div ref={frame} className="file-modal-frame">
        <div className="file-modal-sheet">{children(close)}</div>
        {phase !== "open" && phase !== "closing" && <div ref={cover} className="pf-cover" aria-hidden="true">
          <span className="pf-cover-tab">{fighter.name}</span>
          <span className="pf-cover-label"><small>Personnel file</small><b>{fighter.name}</b><small>{fighter.catalogId}</small></span>
          <span className="pf-cover-stamp">Confidential</span>
        </div>}
      </div>
    </div>
  </div></TopLayer>;
}

// ---------- The Investigation Archive ----------

/** A sealed case is one row in the sealed drawer: its title and the fighters whose chapters open it. */
function SealedCase({ file, focused }: { file: CaseFile; focused: boolean }) {
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => { if (focused) { ref.current?.scrollIntoView({ block: "start", behavior: reduceMotion() ? "auto" : "smooth" }); ref.current?.focus({ preventScroll: true }); } }, [focused]);
  return <li ref={ref} id={`case-${file.id}`} className={`archive-sealed-case${focused ? " is-focused" : ""}`} tabIndex={-1} aria-labelledby={`case-${file.id}-title`}>
    <b id={`case-${file.id}-title`}>{file.title}</b>
    <small>{file.fighters.map(nameOf).join(" · ")}</small>
  </li>;
}

function CaseRecord({ file, access, focused }: { file: CaseFile; access: "sealed" | "teaser" | "open"; focused: boolean }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => { if (focused) { ref.current?.scrollIntoView({ block: "start", behavior: reduceMotion() ? "auto" : "smooth" }); ref.current?.focus({ preventScroll: true }); } }, [focused]);
  return <article ref={ref} id={`case-${file.id}`} className={`archive-case is-${access}${focused ? " is-focused" : ""}`} tabIndex={-1} aria-labelledby={`case-${file.id}-title`}>
    <header><span className="archive-case-stamp">{access === "open" ? "Declassified" : "Partial"}</span><h3 id={`case-${file.id}-title`}>{file.title}</h3><small>{file.fighters.map(nameOf).join(" · ")}</small></header>
    <p>{file.teaser}</p>
    {file.evidence && <p className="archive-evidence"><b>Evidence on file:</b> {file.evidence}</p>}
    {access === "teaser" && <p className="personnel-redacted"><b>{unlockHint(file.unlock, nameOf)} to read the full report.</b></p>}
    {access === "open" && <>
      <div className="archive-report"><span className="eyebrow">{file.report.title}</span>{file.report.body.map((line, index) => <p key={index}>{line}</p>)}</div>
      {file.evidenceNodes.length > 0 && <><h4>Where the evidence surfaced</h4><ul className="archive-nodes">{file.evidenceNodes.map((node) => <li key={node.nodeId}><b>{nameOf(node.fighterId)} · {node.title}</b> {node.evidence}</li>)}</ul></>}
      {file.witnessAccounts.length > 0 && <><h4>Witness accounts <small>subjective, not verified</small></h4><ul className="archive-witnesses">{file.witnessAccounts.map((account) => <li key={account.id}><b>{nameOf(account.fighterId)}</b> “{account.text}”</li>)}</ul></>}
      {file.unresolved.length > 0 && <><h4>Unresolved</h4><ul className="archive-unresolved">{file.unresolved.map((question, index) => <li key={index}>{question}</li>)}</ul></>}
    </>}
  </article>;
}

type Archive = ReturnType<typeof useArchive>;
const archiveCounts = (archive: NonNullable<Archive>, facts: Facts) => archive.caseFiles.reduce((sum, file) => { sum[caseAccess(file, facts)] += 1; return sum; }, { sealed: 0, teaser: 0, open: 0 });

function InvestigationArchive({ archive, facts, focus }: { archive: Archive; facts: Facts; focus: string | null }) {
  if (archive === undefined) return <section className="archive" aria-labelledby="archive-title"><h2 id="archive-title">Investigation Archive</h2><p className="personnel-empty" role="status">Pulling the archive…</p></section>;
  if (!archive) return null;
  const counts = archiveCounts(archive, facts);
  // Cases you can read are shown in full; the sealed ones wait in one closed drawer (opened when a file points at one).
  const readable = archive.caseFiles.filter((file) => caseAccess(file, facts) !== "sealed");
  const sealed = archive.caseFiles.filter((file) => caseAccess(file, facts) === "sealed");
  const focusSealed = sealed.some((file) => file.id === focus);
  return <section className="archive" aria-labelledby="archive-title">
    <header><span className="eyebrow">Incidents the Department would rather not discuss</span><h2 id="archive-title">Investigation Archive</h2><p>Each case touches several fighters. Win all of any one of a case's fighters' chapters in Story Mode to see what it is about; all of theirs opens the report. {counts.open} open · {counts.teaser} partial · {counts.sealed} sealed.</p></header>
    {readable.length > 0 && <div className="archive-cases">{readable.map((file) => <CaseRecord key={file.id} file={file} access={caseAccess(file, facts)} focused={focus === file.id} />)}</div>}
    {sealed.length > 0 && <details className="archive-sealed" open={focusSealed || undefined}>
      <summary><span className="archive-case-stamp">Sealed</span><b>{sealed.length} sealed {sealed.length === 1 ? "case" : "cases"}</b><small>Who can open each one</small></summary>
      <ul>{sealed.map((file) => <SealedCase key={file.id} file={file} focused={focus === file.id} />)}</ul>
    </details>}
    {archive.supportingCast.length > 0 && <details className="archive-cast"><summary>Off-screen personnel <small>never on the mat</small></summary><ul>{archive.supportingCast.map((person) => <li key={person.id}><b>{person.name}</b> <span>{person.role}</span> <em>“{person.sample}”</em></li>)}</ul></details>}
  </section>;
}

// ---------- Seals, said once ----------

const SEAL_KEY = sealsFor(undefined);

/** How seals work, said once (not on every folder), then the files closest to their next seal. */
function SealsGuide({ personnel, onOpen }: { personnel: Personnel; onOpen: (id: string, from: HTMLElement) => void }) {
  const closest = FIGHTERS.flatMap((fighter) => {
    const record = personnel.fighters[fighter.catalogId];
    const next = record?.matches ? sealsFor(record).find((seal) => !seal.earned) : undefined;
    return next ? [{ fighter, next }] : [];
  }).sort((a, b) => b.next.progress - a.next.progress).slice(0, 8);
  return <div className="personnel-seals-guide">
    <section aria-labelledby="seals-key-title">
      <h2 id="seals-key-title">How seals work</h2>
      <ol className="personnel-seal-key">{SEAL_KEY.map((seal) => <li key={seal.id}><ul className="personnel-seals" aria-hidden="true"><li className={`is-${seal.id} is-earned`}>★</li></ul><b>{seal.name}</b><span>{seal.need}</span></li>)}</ol>
      <p>Each file shows its three seals as rings on the folder; a filled ring is earned. The highest seal gives the fighter a title.</p>
    </section>
    <section aria-labelledby="seals-next-title">
      <h2 id="seals-next-title">Closest to the next seal</h2>
      {closest.length ? <ul className="personnel-seal-next">{closest.map(({ fighter, next }) => <li key={fighter.catalogId}>
        <button type="button" onClick={(event) => onOpen(fighter.catalogId, event.currentTarget)} aria-haspopup="dialog">
          <img src={fighterIllustrationUrl(fighter)} alt="" loading="lazy" decoding="async" />
          <span><b>{fighter.name.split(",")[0]}</b><small>{next.name} · {next.need}</small></span>
          <i role="meter" aria-label={`${next.name} progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(next.progress * 100)}><em style={{ width: `${next.progress * 100}%` }} /></i>
        </button>
      </li>)}</ul> : <p className="personnel-empty">No seals in progress yet. Play a match as any fighter to start their record.</p>}
    </section>
  </div>;
}

// ---------- Page ----------

type FolderTab = "files" | "seals" | "archive";

/** `fighterId` (from #personnel/<catalogId>) is the file open over the cabinet: opening one pushes its address, paging
 *  between files replaces it and closing returns to #personnel, so a file can be linked and Back reopens it. */
export default function PersonnelPage({ fighterId, routeTab }: { fighterId?: string; routeTab?: string }) {
  const personnel = usePersonnel();
  const save = useLivingSave();
  const facts = useMemo(() => factsFor(save, personnel), [save, personnel]);
  const open = fighterId && byId.has(fighterId) ? fighterId : null;
  // Where the clicked folder sat, so the file can fly out of it. Null when switching files inside the pop-up.
  const [origin, setOrigin] = useState<Origin | null>(null);
  const [caseFocus, setCaseFocus] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  // The folder that opened the pop-up gets focus back when it closes.
  const returnTo = useRef<HTMLElement | null>(null);
  const played = useMemo(() => FIGHTERS.filter((fighter) => personnel.fighters[fighter.catalogId]?.matches), [personnel]);
  const sealsEarned = FIGHTERS.reduce((sum, fighter) => sum + sealsFor(personnel.fighters[fighter.catalogId]).filter((seal) => seal.earned).length, 0);
  const campaigns = FIGHTERS.filter((fighter) => campaignDone(save, fighter.catalogId)).length;
  const chosen = open ? byId.get(open) : null;
  const searchTerm = query.trim().toLowerCase();
  // The strip leads with the files you have played, most recent first; the rest follow in drawer order.
  const visibleFighters = useMemo(() => {
    const matching = FIGHTERS.filter((fighter) => `${fighter.name} ${fighter.catalogId}`.toLowerCase().includes(searchTerm));
    const last = (id: string) => personnel.fighters[id]?.matches ? personnel.fighters[id].lastPlayed : "";
    return [...matching].sort((a, b) => (last(b.catalogId) > last(a.catalogId) ? 1 : last(b.catalogId) < last(a.catalogId) ? -1 : 0));
  }, [personnel, searchTerm]);
  const archive = useArchive();
  const counts = archive ? archiveCounts(archive, facts) : null;
  const tabs: PageTab<FolderTab>[] = [
    { id: "files", label: "Your files", hint: played.length ? `${played.length} on file` : `${FIGHTERS.length} in the drawer` },
    { id: "seals", label: "Seals", hint: `${sealsEarned} earned` },
    { id: "archive", label: "Archive", hint: counts ? `${counts.open + counts.teaser} open · ${counts.sealed} sealed` : "Cases" },
  ];
  const [tab, setTab] = usePageTab(tabs, "paper-fu-personnel-tab", tabs.find((entry) => entry.id === routeTab)?.id);
  // A case opened from a file lands on the Archive tab.
  useEffect(() => { if (caseFocus) { setTab("archive"); replaceRoute({ page: "personnel", tab: "archive" }); } }, [caseFocus]); // eslint-disable-line react-hooks/exhaustive-deps
  const neighbours = (id: string) => { const at = FIGHTERS.findIndex((fighter) => fighter.catalogId === id); return { prev: FIGHTERS[at - 1] ?? null, next: FIGHTERS[at + 1] ?? null, position: at + 1, total: FIGHTERS.length }; };
  const openFile = (id: string, from?: HTMLElement) => {
    if (from) { const rect = from.getBoundingClientRect(); setOrigin({ left: rect.left, top: rect.top, width: rect.width, height: rect.height }); returnTo.current = from; }
    (from ? navigate : replaceRoute)({ page: "personnel", fighterId: id });
  };
  return <main className="page-shell shell personnel-page" aria-labelledby="personnel-title">
    <header className="page-hero"><div><span className="eyebrow">Human resources · strictly confidential</span><h1 id="personnel-title">Personnel Files</h1><HeroIntro>Every fighter has a file: who they are, who they argue with, and three chapters of their own in Story Mode. Play them to build their record and earn Bronze, Silver and Gold seals; win all of their chapters to open the classified pages.</HeroIntro></div><div className="page-hero-tally"><b>{campaigns}</b><span>of {FIGHTERS.length} stories filed · {played.length} on file · {sealsEarned} seals</span></div></header>
    {chosen && <FileModal key={origin ? `${origin.left}:${origin.top}` : "file"} fighter={chosen} origin={origin} onClose={() => { replaceRoute({ page: "personnel", tab }); setOrigin(null); window.requestAnimationFrame(() => returnTo.current?.focus({ preventScroll: true })); }}>{(close) =>
      <FileDetail key={chosen.catalogId} {...neighbours(chosen.catalogId)} fighter={chosen} record={personnel.fighters[chosen.catalogId]} save={save} facts={facts} onClose={close} onOpen={(id) => openFile(id)} onOpenCase={(id) => { close(); setCaseFocus(null); window.setTimeout(() => setCaseFocus(id), CLOSE_MS + 40); }} />}
    </FileModal>}
    <PageTabs id="personnel" label="Personnel Files" tabs={tabs} value={tab} onChange={setTab} route={(next) => ({ page: "personnel", tab: next })} sticky className="personnel-folder-tabs">
      {tab === "files" && <>
        <div className="reference-tools personnel-finder">
          <label className="search-box large"><span aria-hidden="true">⌕</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a fighter" aria-label="Find a fighter by name or file number" />{query && <button type="button" onClick={() => setQuery("")} aria-label="Clear fighter search">×</button>}</label>
          <span role="status">{visibleFighters.length} {visibleFighters.length === 1 ? "file" : "files"}</span>
        </div>
        {visibleFighters.length === 0 && <div className="empty-state"><strong>No matching files</strong><p>Try a fighter’s name or file number.</p></div>}
        {visibleFighters.length > 0 && <RosterStrip label={searchTerm ? `Files matching “${query.trim()}”` : `All ${FIGHTERS.length} files`} items={visibleFighters} itemKey={(fighter) => fighter.catalogId} wrapWide className="personnel-cabinet" renderItem={(fighter, index) => {
          const record = personnel.fighters[fighter.catalogId];
          const won = save.campaigns[fighter.catalogId]?.nodes.length ?? 0;
          const done = campaignDone(save, fighter.catalogId);
          // A hanging folder: the back panel with its tab (tabs staggered left, middle, right like a real drawer), the
          // record sheet with the clipped photo peeking out, and the front panel with its typed label.
          return <button type="button" className={`personnel-folder${record?.matches ? "" : " is-empty"}${open === fighter.catalogId ? " is-lifted" : ""}`} style={{ "--tab-slot": index % 3 } as CSSProperties} onClick={(event) => openFile(fighter.catalogId, event.currentTarget)} aria-haspopup="dialog" aria-label={`${fighter.name}: ${record?.matches ? `${record.wins} wins in ${record.matches} matches` : "no record on file"}. Chapters ${done ? "all won" : `${won} of 3 won`}.`}>
            <span className="personnel-folder-back" aria-hidden="true"><span className="personnel-folder-tab">{fighter.name.split(",")[0]}</span></span>
            <span className="personnel-folder-sheet" aria-hidden="true"><i className="pf-clip" /><img src={fighterIllustrationUrl(fighter)} alt="" loading="lazy" decoding="async" /></span>
            <span className="personnel-folder-front" aria-hidden="true">
              <span className="personnel-folder-label">File {fighter.catalogId.slice(-3)}<span className="personnel-folder-record"> · {record?.matches ? `${record.wins}–${record.matches - record.wins}` : "no record"}</span></span>
              <span className="personnel-folder-foot"><SealRow record={record} /><span className={`personnel-folder-chapters${done ? " is-done" : ""}`}>{done ? "Chapters ✓" : `Chapters ${won}/3`}</span></span>
            </span>
          </button>;
        }} />}
      </>}
      {tab === "seals" && <SealsGuide personnel={personnel} onOpen={(id, from) => openFile(id, from)} />}
      {tab === "archive" && <InvestigationArchive archive={archive} facts={facts} focus={caseFocus} />}
    </PageTabs>
  </main>;
}
