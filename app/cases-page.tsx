// Department Case Files (#cases): four Boss Blitz ladders with chosen Bosses, a briefing, a twist and a
// suggested task force of three. Cases open in order; the finale is the cabinet from the Backstory.
import { useState } from "react";
import cardsJson from "./data/cards.json";
import { artistUrl, fighterIllustrationUrl } from "./card-art";
import { CASE_FILES, caseOpen, readCaseProgress, type CaseFile } from "./case-files.ts";
import { queueLaunch } from "./launch-queue.ts";
import { newSeed } from "./engine-session.ts";
import { navigate } from "./routing";
import "./cases.css";

type Card = { catalogId: string; name: string; cardType: string; subtype?: string; flavorText?: string | null };
const CARDS = (cardsJson as unknown as { cards: Card[] }).cards;
const byId = new Map(CARDS.map((card) => [card.catalogId, card]));
const FIGHTERS = CARDS.filter((card) => card.cardType === "Character").sort((a, b) => a.name.localeCompare(b.name));
const STAGES = ["Rival", "Mini-Boss", "Final Boss"];
const shortName = (name = "") => name.split(/[,:]/)[0];

function openCase(file: CaseFile, team: string[]) {
  queueLaunch({ mode: "dojo-drama", fighterId: team[0], opponentId: team[0], team, seed: newSeed(), table: file.table, difficulty: "certified", event: { kind: "case", id: file.id }, bossProfiles: file.bosses });
  navigate({ page: "playtest" });
}

function Briefing({ file }: { file: CaseFile }) {
  const [team, setTeam] = useState<string[]>(file.team);
  return <section className="case-briefing" aria-labelledby="case-briefing-title">
    <span className="case-stamp" aria-hidden="true">CASE {file.number}</span>
    <span className="eyebrow">Briefing</span>
    <h2 id="case-briefing-title">{file.title}</h2>
    <p>{file.briefing}</p>
    <ol className="case-ladder">{file.bosses.map((id, index) => { const boss = byId.get(id); return <li key={id}><img src={boss ? fighterIllustrationUrl(boss) ?? artistUrl(boss) : undefined} alt="" /><small>{STAGES[index]}</small><b>{shortName(boss?.name)}</b></li>; })}</ol>
    <p className="case-twist"><b>Twist:</b> {file.twist}</p>
    <fieldset className="case-team"><legend>Your task force</legend>{team.map((id, index) => <label key={index}><span>Fighter {index + 1}</span><select value={id} onChange={(event) => setTeam(team.map((entry, at) => at === index ? event.target.value : entry))}>{FIGHTERS.map((fighter) => <option key={fighter.catalogId} value={fighter.catalogId} disabled={team.includes(fighter.catalogId) && fighter.catalogId !== id}>{fighter.name}</option>)}</select></label>)}</fieldset>
    <button type="button" className="bout-fight" onClick={() => openCase(file, team)}>Open the case <span aria-hidden="true">→</span></button>
  </section>;
}

export default function CasesPage() {
  const [progress] = useState(readCaseProgress);
  const firstOpen = CASE_FILES.findIndex((file, index) => caseOpen(index, progress) && !progress[file.id]?.closed);
  const [chosen, setChosen] = useState(Math.max(0, firstOpen));
  const closed = CASE_FILES.filter((file) => progress[file.id]?.closed).length;
  return <main className="page-shell shell cases-page" aria-labelledby="cases-title">
    <header className="replay-hero"><div><span className="eyebrow">Dojo Drama · Boss Blitz campaign</span><h1 id="cases-title">Department Case Files</h1><p>Four cases, every Boss on file. Pick a task force of three and take each ladder from Rival to Final Boss. Close the first three and the original case reopens.</p></div><div className="kata-tally"><b>{closed}</b><span>of {CASE_FILES.length} closed</span></div></header>
    <ol className="case-folders">{CASE_FILES.map((file, index) => {
      const open = caseOpen(index, progress);
      const entry = progress[file.id];
      return <li key={file.id}><button type="button" disabled={!open} aria-pressed={chosen === index} className={`case-folder${entry?.closed ? " is-closed" : ""}${open ? "" : " is-sealed"}${chosen === index ? " is-chosen" : ""}`} onClick={() => setChosen(index)}>
        <span className="case-folder-number">Case {file.number}</span>
        <b>{file.title}</b>
        <span className="case-folder-bosses" aria-hidden="true">{file.bosses.map((id) => { const boss = byId.get(id); return <img key={id} src={boss ? fighterIllustrationUrl(boss) ?? artistUrl(boss) : undefined} alt="" />; })}</span>
        <small>{!open ? "Sealed: close the earlier cases" : entry?.closed ? "Closed" : entry ? `Open · best: ${entry.bestStage} of 3 stages` : "Open"}</small>
        {entry?.closed && <span className="case-folder-stamp" aria-hidden="true">CLOSED</span>}
      </button></li>;
    })}</ol>
    {caseOpen(chosen, progress) && <Briefing key={CASE_FILES[chosen].id} file={CASE_FILES[chosen]} />}
  </main>;
}
