// The Weekly Incident notice: this week's incident and its two fighters, shown on Home and on Today's schedule.
import type { Ref } from "react";
import { OFFERS_AUTO } from "../play/launch-queue.ts";
import { withMatchTable } from "../result/match-tables";
import { activityIsSaved, openActivityBout } from "../today/event-handoff.ts";
import { type Incident } from "./bulletin.ts";
import { filedIncident, type weeklyActivity } from "./weekly-activity.ts";
import { Term } from "../ui/term";
import { AutoPayLine } from "../career/auto-pay-line";

type IncidentProps = {
  details: ReturnType<typeof weeklyActivity>;
  origin: "#bulletin/weekly-incident" | "#today/schedule/weekly-incident";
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
    <p className="bulletin-matchup">You play <b>{you.name}</b> against <b>{them.name}</b>, a Certified computer rival. Finish the bout to file this week’s incident.</p>
    <AutoPayLine className="bulletin-auto-pay" />
    {filed && <p><b>{filed.won ? "Won" : "Lost"} · incident filed</b>{filed.merit !== undefined && ` · ${filed.merit} Merit paid`}</p>}
    <button type="button" className="button primary" onClick={answer}>{activityIsSaved(event) ? "Resume the incident" : filed ? "Fight the incident again" : "Answer the incident"}</button>
  </article>;
}

function FieldSettings({ table }: { table: Incident["table"] }) {
  const disabledRules = [
    ...(!table.tempo ? [{ id: "tempo-advantage", label: "Tempo", summary: "No Tempo bonus. Speed still decides who goes first." }] : []),
    ...(!table.locations ? [{ id: "location", label: "Locations", summary: "No Locations." }] : []),
  ];
  if (!disabledRules.length) return null;
  return <>
    <p className="bulletin-field">{disabledRules.map(({ summary }) => summary).join(" ")}</p>
    <details className="bulletin-field-rules">
      <summary>Field rules</summary>
      <ul>{disabledRules.map(({ id, label }) => <li key={id}><Term id={id}>{label}</Term></li>)}</ul>
    </details>
  </>;
}
