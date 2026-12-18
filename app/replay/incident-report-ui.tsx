// The Incident Report on a finished match: an HP-by-round chart, damage by round, the tale of the tape, your damage
// by card, where the hits landed, and the biggest hit, the turning point and the MVP card, with buttons to watch the replay or copy its link. Every number comes from
// app/replay/incident-report.ts, which replays the match in the engine.
import { useContext, useEffect, useRef, useState, type ReactNode, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { turningPointRows, type IncidentReport } from "./incident-report.ts";
import { encodeReplay } from "./replay-code.ts";
import { archiveMatch } from "./replay-archive.ts";
import { matchIdFor } from "../career/career.ts";
import { serializeRoute } from "../shell/routing";
import type { SavedSession } from "../mat/engine-session.ts";
import { ChartTables, DamageByCard, DamageByRound, DamageByZone, TaleOfTheTape } from "./incident-charts";
import { CARE_PACKAGE_USED } from "../play/care-package.ts";
import "./incident-report.css";

/** A card the report mentions, as the match's own printing named it. */
const nameOf = (report: IncidentReport, catalogId: string) => report.cardNames[catalogId] ?? "a card";

/** HP after each round for two fighters: one axis, two thin lines, direct labels, a crosshair and a table view. */
/** `compact`: drawn at phone width (the result's case file), so its labels print at their real size instead of scaled down. */
function HpChart({ report, labels, compact = false }: { report: IncidentReport; labels: string[]; compact?: boolean }) {
  const tables = useContext(ChartTables);
  const points = report.timeline;
  const maxHp = Math.max(...report.seats.map((seat) => seat.maxHp), 1);
  const [focus, setFocus] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [width, height, left, right, top, bottom] = compact ? [360, 210, 28, 92, 26, 26] : [640, 220, 34, 128, 14, 30];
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
  return <figure className={`hp-chart${compact ? " is-compact" : ""}`}>
    <figcaption className="hp-chart-head"><b>HP after each round</b><ul className="hp-chart-legend">{series.map((entry) => <li key={entry.seat} className={entry.className}><i aria-hidden="true" />{entry.label}</li>)}</ul></figcaption>
    {!tables && <div className="hp-chart-plot">
      <svg ref={svgRef} viewBox={`0 0 ${width} ${height}`} role="img" tabIndex={0} aria-label={`HP after each round. ${series.map((entry) => `${entry.label} ends on ${points.at(-1)?.hp[entry.seat] ?? 0}`).join(", ")}. Use the arrow keys to read each round.`} onKeyDown={onKey} onBlur={() => setFocus(null)} onFocus={() => setFocus(points.length - 1)}>
        {ticks.map((tick) => <g key={tick} className="hp-chart-grid"><line x1={left} x2={left + plotW} y1={y(tick)} y2={y(tick)} /><text x={left - 6} y={y(tick) + 4} textAnchor="end">{tick}</text></g>)}
        {points.map((point, index) => (points.length <= 12 || index % Math.ceil(points.length / 12) === 0) && <text key={point.round} className="hp-chart-x" x={x(index)} y={height - 8} textAnchor="middle">{point.round === 0 ? "Start" : `R${point.round}`}</text>)}
        {/* The turning point label stays inside the plot: it reads to the left of its line in the right half. */}
        {turning > 0 && <g className="hp-chart-turn"><line x1={x(turning)} x2={x(turning)} y1={top} y2={top + plotH} /><text x={x(turning) > left + plotW / 2 ? x(turning) - 4 : x(turning) + 4} y={compact ? top - 8 : top + 10} textAnchor={x(turning) > left + plotW / 2 ? "end" : "start"}>Turning point</text></g>}
        {series.map((entry) => <g key={entry.seat} className={`hp-chart-series ${entry.className}`}>
          <polyline points={points.map((point, index) => `${x(index)},${y(point.hp[entry.seat])}`).join(" ")} />
          {points.map((point, index) => <circle key={point.round} cx={x(index)} cy={y(point.hp[entry.seat])} r={4} />)}
          <text className="hp-chart-label" x={x(points.length - 1) + 10} y={labelY.get(entry.seat)}>{compact ? `${entry.className === "is-you" ? "You" : "Them"} ${points.at(-1)?.hp[entry.seat] ?? 0}` : `${entry.label} · ${points.at(-1)?.hp[entry.seat] ?? 0}`}</text>
        </g>)}
        {focused && <line className="hp-chart-crosshair" x1={x(focus!)} x2={x(focus!)} y1={top} y2={top + plotH} />}
        <rect className="hp-chart-hit" x={left - 10} y={top} width={plotW + 20} height={plotH} onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setFocus(null)} />
      </svg>
      {focused && <div className="hp-chart-tooltip" style={{ left: `${(x(focus!) / width) * 100}%` }} role="status">
        <span>{focused.round === 0 ? "Start" : `After round ${focused.round}`}</span>
        {series.map((entry) => <span key={entry.seat} className={entry.className}><i aria-hidden="true" /><b>{focused.hp[entry.seat]}</b> {entry.label}</span>)}
      </div>}
    </div>}
    <details className="hp-chart-table" open={tables || undefined}><summary>Show as a table</summary>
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
      {report.biggestHit && <div><dt>Biggest hit</dt><dd><b>{report.biggestHit.damage}</b> {labels[report.biggestHit.seat]}'s {nameOf(report, report.biggestHit.card)}, round {report.biggestHit.round}</dd></div>}
      {report.turningPoint && winnerName && <div><dt>Turning point</dt><dd><b>R{report.turningPoint.round}</b> {winnerName} {TURN_TEXT[report.turningPoint.kind]}</dd></div>}
      {report.mvp && <div><dt>Your MVP card</dt><dd><b>{report.mvp.damage}</b> damage from {nameOf(report, report.mvp.card)}</dd></div>}
      {report.carePackage && <div><dt>Assist</dt><dd><b>{CARE_PACKAGE_USED}</b> five Common cards on loan for this match</dd></div>}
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
/**
 * Files a finished match in Your replays (the Incident Archive) once its replay code is ready, and returns that code.
 * The match result calls it on arrival, so the match is filed whether or not its report is ever opened.
 */
export function useReplayArchive(saved: SavedSession | null, report: IncidentReport | null) {
  const [code, setCode] = useState<string | null>(null);
  useEffect(() => {
    if (!saved) return;
    let live = true;
    const human = saved.setup.humanSeats[0] ?? 0;
    void encodeReplay(saved).then((encoded) => {
      if (!live || !encoded) return;
      setCode(encoded);
      archiveMatch({ id: matchIdFor(saved.setup), at: new Date().toISOString(), mode: saved.setup.mode, fighters: saved.setup.fighters, human, winner: report?.winner ?? null, rounds: report?.rounds ?? 0, code: encoded, ...(saved.setup.event ? { event: saved.setup.event.kind } : {}), ...(report?.carePackage ? { carePackage: true } : {}) });
    });
    return () => { live = false; };
  }, [saved]); // eslint-disable-line react-hooks/exhaustive-deps
  return code;
}

/**
 * The Incident Report as a case file, on the match result (docs/design/result-page/plan.md M5): what decided it in
 * words, the turning points, one HP chart drawn at phone width, the best card, the tale of the tape, the rest of the
 * numbers folded away, then Sensei's Review and what was said on the record. One "Numbers as tables" switch turns every
 * chart into its table. The match is filed in Your replays by the result (useReplayArchive), not here.
 */
/** `bestFace`: the best card on its real face (the result passes CardFace, which knows the match's printing). */
export function IncidentCaseFile({ report, labels, human, decided, review, onRecord, bestFace }: { report: IncidentReport; labels: string[]; human: number; decided: string | null; review?: ReactNode; onRecord?: { text: string; by: string } | null; bestFace?: ReactNode }) {
  const [tables, setTables] = useState(false);
  const other = 1 - human;
  const them = labels[other] ?? "Opponent";
  const rows = turningPointRows(report, human, them);
  const series = [{ seat: human, label: labels[human] ?? "You", className: "is-you" as const }, { seat: other, label: them, className: "is-them" as const }];
  const best = report.mvp;
  const share = best ? Math.round((best.damage / Math.max(1, report.totals[human]?.dealt ?? 0)) * 100) : 0;
  return <ChartTables.Provider value={tables}><div className="incident-case" data-tables={tables ? "on" : undefined}>
    {decided && <section><h3 className="ic-h">What decided it</h3><p className="ic-lede">{decided}</p></section>}
    {rows.length > 0 && <section><h3 className="ic-h">Turning points</h3>
      <ol className="ic-turns">{rows.map((row) => <li key={row.round} className={row.key ? "is-key" : undefined}>
        <span className="ic-round"><span aria-hidden="true">R{row.round}</span><span className="sr-only">Round {row.round}</span></span>
        <span>{row.key && <b className="ic-key">Turning point</b>}{row.text}</span>
        <span className="ic-delta">{row.delta}</span>
      </li>)}</ol>
    </section>}
    <label className="ic-switch"><input type="checkbox" checked={tables} onChange={(event) => setTables(event.target.checked)} /> Numbers as tables</label>
    <HpChart report={report} labels={labels} compact />
    {best && <section><h3 className="ic-h">Best card</h3><div className={`ic-best${bestFace ? " has-face" : ""}`}>{bestFace && <span className="ic-best-face">{bestFace}</span>}<p><b>{nameOf(report, best.card)}</b><span>{best.damage} damage{share ? `, ${share}% of yours` : ""}.</span></p></div></section>}
    <TaleOfTheTape report={report} series={series} />
    <section className="ic-more"><h3 className="ic-h">More numbers</h3>
      <details><summary>Where the hits landed</summary><DamageByZone report={report} series={series} /></details>
      <details><summary>Damage by round</summary><DamageByRound report={report} series={series} /></details>
      <details><summary>Your damage by card</summary><DamageByCard report={report} you={series[0]} /></details>
    </section>
    {review && <section><h3 className="ic-h">Sensei's Review</h3>{review}</section>}
    {onRecord && <section><h3 className="ic-h">On the record</h3><blockquote className="ic-record">“{onRecord.text}”<cite>{onRecord.by}</cite></blockquote></section>}
  </div></ChartTables.Provider>;
}
