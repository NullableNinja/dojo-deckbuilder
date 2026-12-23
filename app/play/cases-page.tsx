// Department Case Files, Boss Blitz's Cases tab (#play/boss-blitz/cases; the old #cases lands there): four Boss Blitz
// ladders with chosen Bosses, a briefing, a twist and a suggested task force of three. Cases open in order; the finale is
// the cabinet from the Backstory. One case per page (app/ui/page-tabs.tsx): the tabs say which cases are closed, open or
// sealed; swipe, the trackpad or the arrow keys move between them. Play's setup lazy-loads this panel.
import { useEffect, useState, type CSSProperties } from "react";
import cardsJson from "../data/cards.json";
import secondPrinting from "../../content/editions/second-printing/runtime.json";
import { artistUrl, fighterIllustrationUrl, type ArtCard } from "../cards/card-art";
import { CASE_FILES, caseOpen, readCaseProgress, type CaseFile, type CaseProgress } from "./case-files.ts";
import { OFFERS_AUTO } from "./launch-queue.ts";
import { matchTable } from "../result/match-edition";
import { newSeed } from "../mat/engine-session.ts";
import { openActivityBout } from "../today/event-handoff.ts";
import { PageTabs, type PageTab } from "../ui/page-tabs";
import { BossRunBrief, TeamPressureNote } from "./boss-run-brief";
import { caseBossRule, caseBossRules, caseBriefing, caseLineup } from "./boss-rules";
import "./cases.css";
import { useMediaQuery } from "../ui/use-media-query";
import { PfScreen, SIDEWAYS_PHONE_QUERY, usePfScreen } from "../ui/pf-screen";
import { careerStore } from "../career/career";
import { useModeAccess } from "./mode-gate";
import { PhoneSheet } from "./play-phone";
import { FighterFace, FighterSearch, type PhoneFighter } from "./play-phone-fighters";
import { fighterArt } from "./play-setup-parts";
import vendingArt from "../assets/locations/backdrops/vending-machine-meditation-nook.webp";
import trafficArt from "../assets/locations/backdrops/visitor-parking-validation-booth.webp";
import seatingArt from "../assets/locations/backdrops/assembly-chair-storage-room.webp";
import archiveArt from "../assets/locations/backdrops/archive-basement.webp";

type Card = ArtCard & { cardType: string; rulesText?: string | null };
const CARDS = (cardsJson as unknown as { cards: Card[] }).cards;
const secondBosses = new Map((secondPrinting.cards as unknown as Card[]).filter((card) => card.cardType === "Boss").map((card) => [card.catalogId, { ...card, edition: "second-printing" }]));
type CaseFighter = PhoneFighter & { catalogId: string };
const FIGHTERS = (CARDS.filter((card) => card.cardType === "Character") as (Card & CaseFighter)[]).sort((a, b) => a.name.localeCompare(b.name));
const FIGHTERS_BY_ID = new Map(FIGHTERS.map((card) => [card.catalogId, card]));
const TEAM_SLOT = ["Starter", "Bench 1", "Bench 2"];
const STAGES = ["Rival", "Mini-Boss", "Final Boss"];
const shortName = (name = "") => name.split(/[,:]/)[0];
const CASE_ART: Record<string, string> = { "refund-denial": vendingArt, "traffic-court": trafficArt, "seating-chart": seatingArt, "the-cabinet": archiveArt };

/** The Case's Bosses: its revision 3 encounters once Bosses V3 is live (app/play/boss-rules.ts), else its Profiles. */
const withCaseBosses = (file: CaseFile) => { const rules = caseBossRules(file.id); return rules.bossRevision ? rules : { bossProfiles: file.bosses }; };

function openCase(file: CaseFile, team: string[]) {
  openActivityBout({ mode: "dojo-drama", fighterId: team[0], opponentId: team[0], team, seed: newSeed(), table: matchTable("case", { ...file.table }, "dojo-drama"), difficulty: "certified", event: { kind: "case", id: file.id }, ...withCaseBosses(file), auto: OFFERS_AUTO });
}

type CaseRecord = CaseProgress[string] | undefined;

/** Where a case stands, in a few words: the tab's hint and the line under the briefing's title. */
function caseStatus(open: boolean, record: CaseRecord) {
  if (!open) return "Sealed";
  if (record?.closed) return "Closed";
  return record ? `Open · best ${record.bestStage} of 3` : "Open";
}

function BossLineup({ file, compact }: { file: CaseFile; compact: boolean }) {
  const [stage, setStage] = useState(0);
  // The Boss Profiles are the Second Printing's (the only printing a case deals).
  const lineup = caseLineup(file);
  const bosses = lineup.map((id) => secondBosses.get(id));
  const artFor = (boss: Card | undefined) => boss ? fighterIllustrationUrl(boss) ?? artistUrl(boss) : undefined;
  if (!compact) return <ol className="case-ladder">{bosses.map((boss, index) => <li key={lineup[index]}><img src={artFor(boss)} alt="" /><small>{STAGES[index]}</small><b>{shortName(boss?.name)}</b></li>)}</ol>;

  const boss = bosses[stage];
  const rule = caseBossRule(file.id, lineup[stage], boss?.rulesText);
  const art = artFor(boss);
  const scene = CASE_ART[file.id];
  return <section className="case-preview" aria-label="Boss lineup">
    <div className="case-preview-art" style={{ "--case-art": scene ? `url(${scene})` : "none" } as CSSProperties} aria-hidden="true">{art && <img src={art} alt="" />}</div>
    <div className="case-preview-label" aria-live="polite"><h4>{shortName(boss?.name)}</h4><span>{STAGES[stage]}</span></div>
    <h5 className="case-picker-label" id="case-stage-picker">Preview this case’s stages</h5>
    <div className="case-preview-stages" role="group" aria-labelledby="case-stage-picker">
      {STAGES.map((name, index) => <button type="button" key={name} aria-pressed={stage === index} onClick={() => setStage(index)}>{name}</button>)}
    </div>
    {rule && <section className="case-preview-rule" aria-label="Boss profile rule">
      <h5>Boss profile</h5>
      <p>{rule}</p>
    </section>}
  </section>;
}

function CaseTeamPicker({ team, onPick }: { team: string[]; onPick: (slot: number, id: string) => void }) {
  const [slot, setSlot] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const matches = FIGHTERS.filter((fighter) => `${fighter.name} ${fighter.rulesText ?? ""}`.toLowerCase().includes(needle));
  const setChoice = (index: number, id: string) => {
    onPick(index, id);
    setSlot(null);
  };
  return <>
    <fieldset className="case-team case-team--picker"><legend>Your task force</legend>{team.map((id, index) => {
      const fighter = FIGHTERS_BY_ID.get(id);
      return <button key={index} type="button" className="case-team__slot" aria-haspopup="dialog" onClick={() => { setQuery(""); setSlot(index); }}>
        {fighter && <img src={fighterArt(fighter)} alt="" />}<span><small>{TEAM_SLOT[index]}</small><b>{fighter?.name ?? "Pick a fighter"}</b></span>
      </button>;
    })}</fieldset>
    <PhoneSheet title={slot === null ? "Pick a fighter" : `Pick ${TEAM_SLOT[slot].toLowerCase()}`} open={slot !== null} onClose={() => setSlot(null)}>
      {slot !== null && <div className="play-fighter-sheet">
        <FighterSearch count={matches.length} query={query} onQuery={setQuery} />
        <ul className="play-face-grid" aria-label={`Fighters for ${TEAM_SLOT[slot]}`}>{matches.map((fighter) => <li key={fighter.catalogId}>
          <FighterFace fighter={fighter} on={team[slot] === fighter.catalogId} disabled={team.includes(fighter.catalogId) && team[slot] !== fighter.catalogId} onPick={() => setChoice(slot, fighter.catalogId)} />
        </li>)}</ul>
      </div>}
    </PhoneSheet>
  </>;
}

function Briefing({ file, record, compact }: { file: CaseFile; record: CaseRecord; compact: boolean }) {
  const [team, setTeam] = useState<string[]>(file.team);
  const changeFighter = (slot: number, id: string) => setTeam((current) => current.includes(id) && current[slot] !== id ? current : current.map((entry, index) => index === slot ? id : entry));
  const rival = secondBosses.get(caseLineup(file)[0]);
  const picker = <CaseTeamPicker team={team} onPick={changeFighter} />;
  // On its side a phone has no room for the briefing as a screen (it fell back to flow), so it keeps the two columns,
  // the Boss art beside the case with Start (cases.css, mobile re-score #6).
  const upright = !useMediaQuery(SIDEWAYS_PHONE_QUERY);
  const screen = usePfScreen() && compact && upright;
  const head = <><span className="eyebrow">Case {file.number} · {caseStatus(true, record)}</span>
    <h3 id="case-briefing-title" className="case-title">{file.title}</h3></>;
  const runBrief = <BossRunBrief style="case" names={caseLineup(file).map((id) => shortName(secondBosses.get(id)?.name))} />;
  const details = <>
    {compact && <details className="case-disclosure"><summary>Read the briefing</summary><p>{caseBriefing(file)}</p></details>}
    {compact ? <details className="case-disclosure"><summary>Change task force<span className="case-team-summary">{team.map((id, index) => `${index === 0 ? "Starter: " : ""}${shortName(FIGHTERS_BY_ID.get(id)?.name)}`).join(" · ")}</span></summary>{picker}</details> : picker}
    <p className="case-twist"><b>Table rules</b> {file.twist}</p>
    {rival && <p className="case-opening-rival" id="case-opening-rival">First rival: {shortName(rival.name)}</p>}
  </>;
  // On a phone screen the button is the screen's action row, never pinned over the art (mobile app-feel #1).
  const note = <TeamPressureNote fighters={team.map((id) => FIGHTERS_BY_ID.get(id))} />;
  const startButton = <button type="button" className={`bout-fight${screen ? "" : " pf-pinned-cta"}`} aria-describedby={rival ? "case-opening-rival" : undefined} onClick={() => openCase(file, team)}>{record?.closed ? "Replay stage 1" : "Start stage 1"} <span aria-hidden="true">→</span></button>;
  // The note sits on the action row, just above Start, so it is on screen before the tap (UX desk, #574).
  const fight = <div className="case-fight-row">{note}{startButton}</div>;
  return <section className={`case-briefing${record?.closed ? " is-closed" : ""}${screen ? " is-screen" : ""}`} aria-labelledby="case-briefing-title">
    <span className="case-stamp" aria-hidden="true">{record?.closed ? "CLOSED" : `CASE ${file.number}`}</span>
    {screen
      // The Boss art leads the body, so the hero and Start share the first screen; the lineup text follows it.
      ? <PfScreen head={head} action={fight}><BossLineup file={file} compact={compact} />{runBrief}{details}</PfScreen>
      : <>{head}{!compact && <p>{caseBriefing(file)}</p>}{runBrief}<BossLineup file={file} compact={compact} />{details}{fight}</>}
  </section>;
}

/** A sealed case still shows the exact milestones needed to reach its briefing. */
function SealedCase({ file, prerequisites, progress, onChoose }: { file: CaseFile; prerequisites: readonly CaseFile[]; progress: CaseProgress; onChoose: (id: string) => void }) {
  return <section className="case-briefing is-sealed" aria-labelledby="case-briefing-title">
    <span className="case-stamp" aria-hidden="true">SEALED</span>
    <span className="eyebrow">Case {file.number} · Sealed</span>
    <h3 id="case-briefing-title" className="case-title">{file.title}</h3>
    <p>{prerequisites.length === 1 ? "Close this case first." : "Close all three of these cases first."}</p>
    <ul className="case-prerequisites">{prerequisites.map((prior) => <li key={prior.id}>
      <button type="button" className="text-link" onClick={() => onChoose(prior.id)}>Case {prior.number} · {prior.title}</button>
      <span>{progress[prior.id]?.closed ? "Closed" : "Needs completion"}</span>
    </li>)}</ul>
  </section>;
}

/** The case to open on: the first open case not yet closed, else the first. */
const startingCase = (progress: CaseProgress) => CASE_FILES[Math.max(0, CASE_FILES.findIndex((file, index) => caseOpen(index, progress) && !progress[file.id]?.closed))].id;

/** Case Files still sealed by Clearance Level: what opens them, instead of the cabinet. */
function SealedSeries({ level }: { level: number }) {
  return <section className="case-briefing is-sealed" aria-labelledby="cases-sealed-title">
    <span className="case-stamp" aria-hidden="true">SEALED</span>
    <span className="eyebrow">Boss Blitz · Cases</span>
    <h3 id="cases-sealed-title" className="case-title">The cabinet is locked</h3>
    <p>Boss Blitz Cases open at Clearance Level {level}. Until then, pick a team and climb a Boss ladder of your own.</p>
  </section>;
}

/** Boss Blitz's Cases tab: the tally, then one case per page. */
export default function CasesPanel() {
  // A phone on its side is compact too, at any width, so every sideways phone gets the same two-column briefing.
  const compact = useMediaQuery("(max-width: 860px), (max-width: 1099px) and (max-height: 500px) and (orientation: landscape)");
  const access = useModeAccess().forMode("boss-blitz");
  const playable = access?.open && access.reason !== "everything" && access.reason !== "played";
  // Opening the tab counts as playing the mode (as the page gate did for #cases), so it stays open for good.
  useEffect(() => { if (playable) careerStore.noteModesUsed(["boss-blitz"]); }, [playable]);
  const [progress] = useState(readCaseProgress);
  const [chosen, setChosen] = useState(() => startingCase(progress));
  const closed = CASE_FILES.filter((file) => progress[file.id]?.closed).length;
  const tabs: PageTab<string>[] = CASE_FILES.map((file, index) => ({ id: file.id, label: `Case ${file.number}`, hint: caseStatus(caseOpen(index, progress), progress[file.id]) }));
  const at = Math.max(0, CASE_FILES.findIndex((file) => file.id === chosen));
  const file = CASE_FILES[at];
  const prerequisites = at === CASE_FILES.length - 1 ? CASE_FILES.slice(0, -1) : CASE_FILES.slice(Math.max(0, at - 1), at);
  return <section className={`cases-panel${compact ? " is-compact" : ""}`} aria-labelledby="cases-title">
    <header className="cases-panel__head">
      <div><span className="eyebrow">Boss Blitz series · three Bosses per case</span><h2 id="cases-title">Department Case Files</h2>{!compact && <p>Four cases, every Boss on file. Pick a task force of three and take each ladder from Rival to Final Boss. Close the first three and the original case reopens.</p>}</div>
      <p className="cases-panel__tally"><b>{closed}</b><span>of {CASE_FILES.length} closed</span></p>
    </header>
    {access && !access.open ? <SealedSeries level={access.level} /> : <>
      <h3 className="case-picker-label">Choose a case</h3>
      <PageTabs id="cases" label="Choose a case" className="case-file-tabs" tabs={tabs} value={file.id} onChange={setChosen}>
        {caseOpen(at, progress) ? <Briefing key={file.id} file={file} record={progress[file.id]} compact={compact} /> : <SealedCase file={file} prerequisites={prerequisites} progress={progress} onChoose={setChosen} />}
      </PageTabs>
    </>}
  </section>;
}
