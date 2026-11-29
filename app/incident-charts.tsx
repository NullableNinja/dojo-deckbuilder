// The Incident Report's charts beyond the HP line (app/incident-report-ui.tsx): damage by round, the tale of the
// tape, your damage by card and where the hits landed. Two series at most, in the validated --pf-chart-you /
// --pf-chart-them pair (passes CVD and contrast checks in both themes); text always wears text tokens; one axis per
// chart; bars have 4px rounded ends at the data end, square at the baseline, and a 2px gap between neighbours.
// Every chart has a hover tooltip and a table view, so nothing is colour-only or pointer-only.
import { useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { clashCardByCatalogId } from "./clash-engine.ts";
import type { IncidentReport } from "./incident-report.ts";

const nameOf = (catalogId: string) => clashCardByCatalogId(catalogId)?.name ?? "A card";
type Series = { seat: number; label: string; className: "is-you" | "is-them" };

/** A tooltip that follows the pointer inside a chart. */
function useTip() {
  const box = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{ x: number; y: number; body: ReactNode } | null>(null);
  const show = (event: ReactPointerEvent, body: ReactNode) => {
    const rect = box.current?.getBoundingClientRect();
    if (!rect) return;
    setTip({ x: event.clientX - rect.left, y: event.clientY - rect.top, body });
  };
  const layer = tip && <div className="chart-tip" role="status" style={{ left: tip.x, top: tip.y }}>{tip.body}</div>;
  return { box, show, hide: () => setTip(null), layer };
}

function Legend({ series }: { series: Series[] }) {
  return <ul className="chart-legend">{series.map((entry) => <li key={entry.seat} className={entry.className}><i aria-hidden="true" />{entry.label}</li>)}</ul>;
}

function TableView({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return <details className="hp-chart-table"><summary>Show as a table</summary>
    <table><thead><tr>{head.map((cell, index) => <th scope="col" key={index}>{cell}</th>)}</tr></thead>
      <tbody>{rows.map((row, index) => <tr key={index}>{row.map((cell, column) => column === 0 ? <th scope="row" key={column}>{cell}</th> : <td key={column}>{cell}</td>)}</tr>)}</tbody></table>
  </details>;
}

/** A vertical bar with 4px rounded corners at the top (the data end) and a square base. */
const columnPath = (x: number, y: number, w: number, h: number) => {
  if (h <= 0) return "";
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
};
const niceMax = (value: number) => { const step = value > 40 ? 10 : value > 12 ? 5 : 2; return Math.max(step, Math.ceil(value / step) * step); };

/** Damage dealt each round, both fighters side by side. Quiet rounds stay in, so it lines up with the HP chart. */
export function DamageByRound({ report, series }: { report: IncidentReport; series: Series[] }) {
  const { box, show, hide, layer } = useTip();
  const rounds = report.damageByRound;
  const top = niceMax(Math.max(1, ...rounds.flatMap((round) => series.map((entry) => round.dealt[entry.seat] ?? 0))));
  const width = 640; const height = 170; const left = 34; const right = 10; const head = 10; const foot = 26;
  const plotW = width - left - right; const plotH = height - head - foot;
  const band = plotW / rounds.length; const gap = 2;
  const barW = Math.max(2, Math.min(22, (band * .7 - gap) / series.length));
  const y = (value: number) => head + plotH - (value / top) * plotH;
  const step = top / 4;
  const labelEvery = Math.ceil(rounds.length / 14);
  return <figure className="incident-chart">
    <figcaption className="hp-chart-head"><b>Damage by round</b><Legend series={series} /></figcaption>
    <div className="chart-box" ref={box} onPointerLeave={hide}>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Damage dealt each round. ${series.map((entry) => `${entry.label} ${report.totals[entry.seat].dealt} in total`).join(", ")}.`}>
        {Array.from({ length: 5 }, (_, index) => index * step).map((tick) => <g key={tick} className="hp-chart-grid"><line x1={left} x2={left + plotW} y1={y(tick)} y2={y(tick)} /><text x={left - 6} y={y(tick) + 4} textAnchor="end">{tick}</text></g>)}
        {rounds.map((round, index) => {
          const groupX = left + index * band + (band - (barW * series.length + gap * (series.length - 1))) / 2;
          return <g key={round.round}>
            {series.map((entry, column) => { const value = round.dealt[entry.seat] ?? 0; return <path key={entry.seat} className={`chart-bar ${entry.className}`} d={columnPath(groupX + column * (barW + gap), y(value), barW, plotH + head - y(value))} />; })}
            {index % labelEvery === 0 && <text className="hp-chart-x" x={left + index * band + band / 2} y={height - 8} textAnchor="middle">R{round.round}</text>}
            <rect className="chart-hit" x={left + index * band} y={head} width={band} height={plotH} onPointerMove={(event) => show(event, <><span>Round {round.round}</span>{series.map((entry) => <span key={entry.seat} className={entry.className}><i aria-hidden="true" /><b>{round.dealt[entry.seat] ?? 0}</b> {entry.label}</span>)}</>)} />
          </g>;
        })}
      </svg>
      {layer}
    </div>
    <TableView head={["Round", ...series.map((entry) => entry.label)]} rows={rounds.map((round) => [round.round, ...series.map((entry) => round.dealt[entry.seat] ?? 0)])} />
  </figure>;
}

const TAPE = [["Damage dealt", "dealt"], ["Hits landed", "hits"], ["Blocks", "blocks"], ["Cards bought", "purchases"], ["Promotions", "promotions"], ["Combos", "combos"]] as const;

/** The tale of the tape: for each total, how it split between the two fighters. */
export function TaleOfTheTape({ report, series }: { report: IncidentReport; series: Series[] }) {
  const { box, show, hide, layer } = useTip();
  const [a, b] = series;
  return <figure className="incident-chart">
    <figcaption className="hp-chart-head"><b>Tale of the tape</b><Legend series={series} /></figcaption>
    <div className="chart-box tape" ref={box} onPointerLeave={hide}>
      {TAPE.map(([label, key]) => {
        const left = report.totals[a.seat][key]; const right = report.totals[b.seat][key]; const sum = left + right;
        const share = sum ? left / sum : .5;
        return <div className="tape-row" key={key} onPointerMove={(event) => show(event, <><span>{label}</span><span className={a.className}><i aria-hidden="true" /><b>{left}</b> {a.label}</span><span className={b.className}><i aria-hidden="true" /><b>{right}</b> {b.label}</span></>)}>
          <span className="tape-name">{label}</span>
          <span className="tape-value">{left}</span>
          <span className="tape-track">{sum ? <><i className={`tape-seg ${a.className}`} style={{ flexGrow: share }} /><i className={`tape-seg ${b.className}`} style={{ flexGrow: 1 - share }} /></> : <i className="tape-seg is-none" />}</span>
          <span className="tape-value">{right}</span>
        </div>;
      })}
      {layer}
    </div>
    <TableView head={["", a.label, b.label]} rows={TAPE.map(([label, key]) => [label, report.totals[a.seat][key], report.totals[b.seat][key]])} />
  </figure>;
}

/** Your damage by card: the top five, the rest folded into "Other cards". One series, so no legend. */
export function DamageByCard({ report, you }: { report: IncidentReport; you: Series }) {
  const { box, show, hide, layer } = useTip();
  const top = report.cardDamage.slice(0, 5);
  const rest = report.cardDamage.slice(5).reduce((sum, entry) => sum + entry.damage, 0);
  const rows = [...top.map((entry) => ({ name: nameOf(entry.card), damage: entry.damage })), ...(rest ? [{ name: `Other cards (${report.cardDamage.length - 5})`, damage: rest }] : [])];
  const max = Math.max(1, ...rows.map((row) => row.damage));
  const total = Math.max(1, report.totals[you.seat].dealt);
  return <figure className="incident-chart">
    <figcaption className="hp-chart-head"><b>Your damage by card</b></figcaption>
    {rows.length ? <div className="chart-box hbars" ref={box} onPointerLeave={hide}>
      {rows.map((row) => <div className="hbar-row" key={row.name} onPointerMove={(event) => show(event, <><span>{row.name}</span><span><b>{row.damage}</b> damage · {Math.round((row.damage / total) * 100)}% of yours</span></>)}>
        <span className="hbar-label">{row.name}</span>
        <span className="hbar-track"><i className={`hbar ${you.className}`} style={{ width: `${(row.damage / max) * 100}%` }} /></span>
        <span className="hbar-value">{row.damage}</span>
      </div>)}
      {layer}
    </div> : <p className="chart-empty">No damage landed this match.</p>}
    {rows.length > 0 && <TableView head={["Card", "Damage"]} rows={rows.map((row) => [row.name, row.damage])} />}
  </figure>;
}

/** Where the hits landed: damage to each zone, both fighters, on one shared scale. */
export function DamageByZone({ report, series }: { report: IncidentReport; series: Series[] }) {
  const { box, show, hide, layer } = useTip();
  const max = Math.max(1, ...report.zones.flatMap((zone) => series.map((entry) => zone.damage[entry.seat] ?? 0)));
  return <figure className="incident-chart">
    <figcaption className="hp-chart-head"><b>Where the hits landed</b><Legend series={series} /></figcaption>
    <div className="chart-box hbars" ref={box} onPointerLeave={hide}>
      {report.zones.map((zone) => <div className="hbar-group" key={zone.zone} onPointerMove={(event) => show(event, <><span>{zone.zone}</span>{series.map((entry) => <span key={entry.seat} className={entry.className}><i aria-hidden="true" /><b>{zone.damage[entry.seat] ?? 0}</b> damage, {zone.hits[entry.seat] ?? 0} hits · {entry.label}</span>)}</>)}>
        <span className="hbar-label">{zone.zone}</span>
        <span className="hbar-stack">{series.map((entry) => <span className="hbar-track" key={entry.seat}><i className={`hbar ${entry.className}`} style={{ width: `${((zone.damage[entry.seat] ?? 0) / max) * 100}%` }} /></span>)}</span>
        <span className="hbar-stack hbar-values">{series.map((entry) => <span className="hbar-value" key={entry.seat}>{zone.damage[entry.seat] ?? 0}</span>)}</span>
      </div>)}
      {layer}
    </div>
    <TableView head={["Zone", ...series.flatMap((entry) => [`${entry.label} damage`, `${entry.label} hits`])]} rows={report.zones.map((zone) => [zone.zone, ...series.flatMap((entry) => [zone.damage[entry.seat] ?? 0, zone.hits[entry.seat] ?? 0])])} />
  </figure>;
}
