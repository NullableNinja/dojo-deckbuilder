import type { Ref } from "react";
import { OFFERS_AUTO } from "../play/launch-queue.ts";
import { withMatchTable } from "../result/match-tables";
import { activityIsSaved, openActivityBout } from "../today/event-handoff.ts";
import { type Incident } from "./bulletin.ts";
import { filedIncident, type weeklyActivity } from "./weekly-activity.ts";
import { Term } from "../ui/term";

type IncidentProps = {
  details: ReturnType<typeof weeklyActivity>;
  origin: "#home/weekly-incident" | "#today/schedule/weekly-incident";
  articleRef?: Ref<HTMLElement>;
  headingRef?: Ref<HTMLHeadingElement>;
};

export function WeeklyIncident({ details, origin, articleRef, headingRef }: IncidentProps) {
  const { board, you, them, id } = details;
  const filed = filedIncident(details);
  const event = { kind: "incident", id, from: origin, context: { title: board.incident.title, badge: "Weekly Incident", facts: [] } };
  const answer = () => withMatchTable((matchTable) => {
    openActivityBout({ mode: "quick-duel", fighterId: you.catalogId, opponentId: them.catalogId, seed: board.seed, table: matchTable("incident", board.incident.table), difficulty: "certified", event, auto: OFFERS_AUTO });
  });
  return <article ref={articleRef} className="bulletin-notice bulletin-notice--incident" aria-labelledby="bulletin-incident-title">
    <i className="bulletin-pin" aria-hidden="true" />
    <span className="bulletin-kicker">Incident of the week</span>
    <h3 ref={headingRef} id="bulletin-incident-title" tabIndex={-1}>{board.incident.title}</h3>
    <p>{board.incident.notice}</p>
    <FieldSettings table={board.incident.table} />
    <p className="bulletin-matchup">You play <b>{you.name}</b> against <b>{them.name}</b>, a Certified computer rival.</p>
    {filed && <p><b>{filed.won ? "Won" : "Lost"} · incident filed</b>{filed.merit !== undefined && ` · ${filed.merit} Merit paid`}</p>}
    <button type="button" className="button primary" onClick={answer}>{activityIsSaved(event) ? "Resume the incident" : filed ? "Fight the incident again" : "Answer the incident"}</button>
  </article>;
}

function FieldSettings({ table }: { table: Incident["table"] }) {
  const off = [!table.tempo && <span key="tempo">No <Term id="tempo-advantage">Tempo</Term> (going first still happens; the bonus for it is off)</span>, !table.locations && <span key="locations">No <Term id="location">Locations</Term></span>].filter(Boolean);
  if (!off.length) return null;
  return <p className="bulletin-field"><b>Field settings:</b> {off.flatMap((item, index) => (index ? [<span key={`sep-${index}`}> · </span>, item] : [item]))}</p>;
}
