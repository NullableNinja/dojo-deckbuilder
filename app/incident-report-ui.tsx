// The Incident Report on a finished match: an HP-by-round chart, damage by round, the tale of the tape, your damage
// by card, where the hits landed, and the biggest hit, the turning point and the MVP card, with buttons to watch the replay or copy its link. Every number comes from
// app/incident-report.ts, which replays the match in the engine.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { clashCardByCatalogId } from "./clash-engine.ts";
import { incidentReport, type IncidentReport } from "./incident-report.ts";
import { encodeReplay } from "./replay-code.ts";
import { archiveMatch } from "./replay-archive.ts";
import { matchIdFor } from "./career.ts";
import { navigate, serializeRoute } from "./routing";
import type { SavedSession } from "./engine-session.ts";
import { DamageByCard, DamageByRound, DamageByZone, TaleOfTheTape } from "./incident-charts";
import "./incident-report.css";

const nameOf = (catalogId: string) => clashCardByCatalogId(catalogId)?.name ?? "a card";

/** HP after each round for two fighters: one axis, two thin lines, direct labels, a crosshair and a table view. */
export function HpChart({ report, labels }: { report: IncidentReport; labels: string[] }) {
  const points = report.timeline;
  const maxHp = Math.max(...report.seats.map((seat) => seat.maxHp), 1);
  const [focus, setFocus] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const width = 640; const height = 220; const left = 34; const right = 128; const top = 14; const bottom = 30;
  const plotW = width - left - right; const plotH = height - top - bottom;
  const x = (index: number) => left + (points.length <= 1 ? 0 : (index / (points.length - 1)) * plotW);
  const y = (hp: number) => top + plotH - (Math.max(0, hp) / maxHp) * plotH;
  const series = report.seats.slice(0, 2).map((seat, index) => ({ seat: seat.id, label: labels[index] ?? `Seat ${index + 1}`, className: index === 0 ? "is-you" : "is-them" }));
  const tickStep = maxHp > 40 ? 10 : 5;
  const ticks = Array.from({ length: Math.floor(maxHp / tickStep) + 1 }, (_, index) => index * tickStep);
  const turning = report.turningPoint ? points.findIndex((point) => point.round === report.turningPoint!.round) : -1;
  const pick = (event: ReactPointerEvent<SVGRectElement>) => {
    const box = svgRef.current?.getBoundingClientRect();
    if (!box) return;
    const localX = ((event.clientX - box.left) / box.width) * width;
    const index = Math.round(((localX - left) / plotW) * (points.length - 1));
    setFocus(Math.max(0, Math.min(points.length - 1, index)));
  };
  const onKey = (event: ReactKeyboardEvent<SVGSVGElement>) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight" && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    const current = focus ?? points.length - 1;
    setFocus(event.key === "Home" ? 0 : event.key === "End" ? points.length - 1 : Math.max(0, Math.min(points.length - 1, current + (event.key === "ArrowLeft" ? -1 : 1))));
  };
  const focused = focus !== null ? points[focus] : null;
  // End labels: at each line's last point, nudged apart when the two lines finish close together.
  const labelY = (() => {
    const ends = series.map((entry) => ({ seat: entry.seat, y: y(points.at(-1)?.hp[entry.seat] ?? 0) + 4 })).sort((a, b) => a.y - b.y);
    for (let index = 1; index < ends.length; index += 1) if (ends[index].y - ends[index - 1].y < 16) ends[index].y = ends[index - 1].y + 16;
    return new Map(ends.map((end) => [end.seat, end.y]));
  })();
  return <figure className="hp-chart">
    <figcaption className="hp-chart-head"><b>HP after each round</b><ul className="hp-chart-legend">{series.map((entry) => <li key={entry.seat} className={entry.className}><i aria-hidden="true" />{entry.label}</li>)}</ul></figcaption>
    <div className="hp-chart-plot">
      <svg ref={svgRef} viewBox={`0 0 ${width} ${height}`} role="img" tabIndex={0} aria-label={`HP after each round. ${series.map((entry) => `${entry.label} ends on ${points.at(-1)?.hp[entry.seat] ?? 0}`).join(", ")}. Use the arrow keys to read each round.`} onKeyDown={onKey} onBlur={() => setFocus(null)} onFocus={() => setFocus(points.length - 1)}>
        {ticks.map((tick) => <g key={tick} className="hp-chart-grid"><line x1={left} x2={left + plotW} y1={y(tick)} y2={y(tick)} /><text x={left - 6} y={y(tick) + 4} textAnchor="end">{tick}</text></g>)}
        {points.map((point, index) => (points.length <= 12 || index % Math.ceil(points.length / 12) === 0) && <text key={point.round} className="hp-chart-x" x={x(index)} y={height - 8} textAnchor="middle">{point.round === 0 ? "Start" : `R${point.round}`}</text>)}
        {turning > 0 && <g className="hp-chart-turn"><line x1={x(turning)} x2={x(turning)} y1={top} y2={top + plotH} /><text x={x(turning) + 4} y={top + 10}>Turning point</text></g>}
        {series.map((entry) => <g key={entry.seat} className={`hp-chart-series ${entry.className}`}>
          <polyline points={points.map((point, index) => `${x(index)},${y(point.hp[entry.seat])}`).join(" ")} />
          {points.map((point, index) => <circle key={point.round} cx={x(index)} cy={y(point.hp[entry.seat])} r={4} />)}
          <text className="hp-chart-label" x={x(points.length - 1) + 10} y={labelY.get(entry.seat)}>{entry.label} · {points.at(-1)?.hp[entry.seat] ?? 0}</text>
        </g>)}
        {focused && <line className="hp-chart-crosshair" x1={x(focus!)} x2={x(focus!)} y1={top} y2={top + plotH} />}
        <rect className="hp-chart-hit" x={left - 10} y={top} width={plotW + 20} height={plotH} onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setFocus(null)} />
      </svg>
      {focused && <div className="hp-chart-tooltip" style={{ left: `${(x(focus!) / width) * 100}%` }} role="status">
        <span>{focused.round === 0 ? "Start" : `After round ${focused.round}`}</span>
        {series.map((entry) => <span key={entry.seat} className={entry.className}><i aria-hidden="true" /><b>{focused.hp[entry.seat]}</b> {entry.label}</span>)}
      </div>}
    </div>
    <details className="hp-chart-table"><summary>Show as a table</summary>
      <table><thead><tr><th scope="col">Round</th>{series.map((entry) => <th scope="col" key={entry.seat}>{entry.label}</th>)}</tr></thead>
        <tbody>{points.map((point) => <tr key={point.round}><th scope="row">{point.round === 0 ? "Start" : point.round}</th>{series.map((entry) => <td key={entry.seat}>{point.hp[entry.seat]}</td>)}</tr>)}</tbody></table>
    </details>
  </figure>;
}

const TURN_TEXT = { "lead-change": "took the lead for good", "wire-to-wire": "pulled furthest ahead", comeback: "completed the comeback" } as const;

/** The report body: chart, findings and totals. Shared by the result screen and the replay page. */
export function IncidentFindings({ report, labels, human }: { report: IncidentReport; labels: string[]; human: number }) {
  const winnerName = report.winner !== null ? labels[report.winner] ?? "The winner" : null;
  const other = 1 - human;
  const series = [{ seat: human, label: labels[human] ?? "You", className: "is-you" as const }, { seat: other, label: labels[other] ?? "Opponent", className: "is-them" as const }];
  return <>
    <HpChart report={report} labels={labels} />
    <dl className="incident-facts">
      {report.biggestHit && <div><dt>Biggest hit</dt><dd><b>{report.biggestHit.damage}</b> {labels[report.biggestHit.seat]}'s {nameOf(report.biggestHit.card)}, round {report.biggestHit.round}</dd></div>}
      {report.turningPoint && winnerName && <div><dt>Turning point</dt><dd><b>R{report.turningPoint.round}</b> {winnerName} {TURN_TEXT[report.turningPoint.kind]}</dd></div>}
      {report.mvp && <div><dt>Your MVP card</dt><dd><b>{report.mvp.damage}</b> damage from {nameOf(report.mvp.card)}</dd></div>}
    </dl>
    <DamageByRound report={report} series={series} />
    <div className="incident-chart-grid">
      <TaleOfTheTape report={report} series={series} />
      <DamageByCard report={report} you={series[0]} />
      <DamageByZone report={report} series={series} />
    </div>
  </>;
}

export function replayLink(code: string) {
  return `${window.location.origin}${window.location.pathname}${serializeRoute({ page: "replay", code })}`;
}

/** On the result certificate: files the match in the Incident Archive and shows its report. */
export function IncidentReportPanel({ saved, labels }: { saved: SavedSession; labels: string[] }) {
  const human = saved.setup.humanSeats[0] ?? 0;
  const report = useMemo(() => incidentReport(saved, human), [saved, human]);
  const [code, setCode] = useState<string | null>(null);
  const [copied, setCopied] = useState("");
  useEffect(() => {
    let live = true;
    void encodeReplay(saved).then((encoded) => {
      if (!live || !encoded) return;
      setCode(encoded);
      archiveMatch({ id: matchIdFor(saved.setup), at: new Date().toISOString(), mode: saved.setup.mode, fighters: saved.setup.fighters, human, winner: report?.winner ?? null, rounds: report?.rounds ?? 0, code: encoded, ...(saved.setup.event ? { event: saved.setup.event.kind } : {}) });
    });
    return () => { live = false; };
  }, [saved]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!report || report.seats.length !== 2) return null;
  const copy = async () => {
    if (!code) return;
    try { await navigator.clipboard.writeText(replayLink(code)); setCopied("Replay link copied."); } catch { setCopied("Copying was blocked by the browser."); }
  };
  return <section className="incident-report" aria-labelledby="incident-report-title">
    <header><span className="eyebrow">Department of Competitive Safety · Form IR-7</span><h3 id="incident-report-title">Incident Report</h3></header>
    <IncidentFindings report={report} labels={labels} human={human} />
    <div className="incident-actions">
      <button type="button" className="button primary" disabled={!code} onClick={() => code && navigate({ page: "replay", code })}>Watch the replay</button>
      <button type="button" className="button ghost" disabled={!code} onClick={copy}>Copy replay link</button>
      <span role="status" aria-live="polite">{copied}</span>
    </div>
  </section>;
}
