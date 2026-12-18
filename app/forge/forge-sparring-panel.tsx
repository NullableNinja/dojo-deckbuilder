// The Card Forge's sparring report, on a saved card's screen: tap to have certified bots play paired Quick Duels with and
// without this card (app/forge/forge-sparring.ts, in a worker loaded only on tap), with a progress bar and Cancel, then a
// verdict against printed cards of the same kind and cost. The same rules always give the same report, for everyone.
import { useEffect, useRef, useState } from "react";
import type { ForgeDesign } from "./card-forge";
import { specOf } from "./card-forge";
import { designRulesHash } from "./forge-ledger";
// Types only: the study itself (and the engine it runs) loads with the worker, on tap.
import type { SparringReport, Verdict } from "./forge-sparring";
import "./forge-record.css";

const SPARRING_PAIRS = { check: 4, standard: 24, longer: 72 } as const;
const VERDICT_LABEL: Record<Verdict, string> = { under: "Under budget", on: "On budget", over: "Over budget" };
// "Printed cards at this price" is their Field Data; with no printed peers, an even match.
const VERDICT_TEXT: Record<Verdict, string> = {
  under: "Buyers did worse with it than with printed cards at this price. It may be worth a little more power or a better effect.",
  on: "Buyers fared about as well as with printed cards at this price.",
  over: "Buyers did better with it than with printed cards at this price. Your opponent can buy it too, so it may swing matches.",
};
const percent = (value: number) => `${Math.round(value * 100)}%`;
const perPlay = (value: number) => value.toFixed(1);

type Run = { status: "idle" } | { status: "running"; done: number; total: number } | { status: "done"; report: SparringReport; key: string } | { status: "failed" | "unavailable" };

/** When no bot bought it, there is no buyer to judge: say that instead of a 0% win rate. */
const UNBOUGHT_TEXT = "No bot bought it, even with it in the opening Market row. It may cost too much for what it does.";

/** The verdict in words; a study with no printed peers at its price is said against an even match. */
const verdictText = (verdict: Verdict, evenMatch: boolean) => evenMatch ? VERDICT_TEXT[verdict].replace(/(as|than) with printed cards at this price/, (_all, word: string) => `${word} in an even match`) : VERDICT_TEXT[verdict];
function ReportView({ report, kind }: { report: SparringReport; kind: string }) {
  const peers = report.peers;
  const unbought = report.bought === 0;
  return <div className="forge-sparring-report">
    <p>{report.pairs} paired deals · {report.pairs * 2} matches</p>
    {report.pairs === SPARRING_PAIRS.check ? <p>Early estimate. Run the full report before changing the price or power.</p> : <>
      <span className="forge-sparring-verdict" data-verdict={report.verdict}>{VERDICT_LABEL[report.verdict]}</span>
      <p>{unbought ? UNBOUGHT_TEXT : verdictText(report.verdict, !report.peers)}</p>
    </>}
    <dl className="forge-review-figures">
      <div><dt>Bought</dt><dd>{report.bought} of {report.pairs} matches</dd></div>
      {!unbought && <div><dt>The buyer won</dt><dd>{percent(report.winWhenBought)} ({percent(report.winWithout)} in the same deals without it)</dd></div>}
      <div><dt>Per play</dt><dd>{perPlay(report.damagePerPlay)} damage · {perPlay(report.preventedPerPlay)} stopped</dd></div>
      {peers && <div><dt>Printed {kind}s at cost {peers.cost}{peers.count > 1 ? ` (${peers.count})` : ""}</dt><dd>buyer won {percent(peers.winRate)} · {perPlay(peers.damagePerPlay)} damage · {perPlay(peers.preventedPerPlay)} stopped per play</dd></div>}
    </dl>
    <p className="forge-sparring-caution">Bots, not people: a lead, not a verdict. Certified bots on both sides, the card guaranteed in the opening Market row.{!unbought && ` Within ${Math.round(report.band * 100)} points of printed cards counts as on budget${report.pairs < SPARRING_PAIRS.longer ? "; the longer study narrows that" : ""}.`}</p>
  </div>;
}

export function ForgeSparring({ design }: { design: ForgeDesign }) {
  const [run, setRun] = useState<Run>({ status: "idle" });
  const worker = useRef<Worker | null>(null);
  const key = designRulesHash(design);
  const stop = () => { worker.current?.terminate(); worker.current = null; };
  useEffect(() => stop, []);
  // A report is for one set of rules: changing them clears it (a rename or new art does not).
  useEffect(() => { if (run.status === "done" && run.key !== key) setRun({ status: "idle" }); }, [key, run]);

  const start = (pairs: number) => {
    stop();
    if (typeof Worker !== "function") { setRun({ status: "unavailable" }); return; }
    let next: Worker;
    try { next = new Worker(new URL("../mat/bout.worker.ts", import.meta.url), { type: "module" }); }
    catch { setRun({ status: "failed" }); return; }
    worker.current = next;
    setRun({ status: "running", done: 0, total: pairs * 2 });
    next.onmessage = (event: MessageEvent<{ type: string; done?: number; total?: number; report?: SparringReport }>) => {
      const message = event.data;
      if (message.type === "progress") setRun({ status: "running", done: message.done ?? 0, total: message.total ?? pairs * 2 });
      if (message.type === "done" && message.report) { setRun({ status: "done", report: message.report, key }); stop(); }
      if (message.type === "failed") { setRun({ status: "failed" }); stop(); }
    };
    next.onerror = () => { setRun({ status: "failed" }); stop(); };
    next.postMessage({ job: "forge-sparring", spec: specOf(design), pairs });
  };
  const cancel = () => { stop(); setRun({ status: "idle" }); };

  return <fieldset className="forge-sparring">
    <legend>Sparring report</legend>
    <p className="forge-hint">Bots replay each deal with and without this card. A quick check uses fewer matches and gives a rough estimate. Use the full report to compare with printed cards at the same price.</p>
    <div role="status" className="forge-sparring-result">
      {run.status === "done" && <ReportView report={run.report} kind={design.kind} />}
      {run.status === "failed" && <p className="forge-hint">Sparring stopped unexpectedly. Choose a report to try again.</p>}
      {run.status === "unavailable" && <p className="forge-hint">This browser cannot run background sparring. You can still try the card on the practice mat.</p>}
    </div>
    {run.status === "running" ? <>
      <div className="forge-sparring-bar" role="progressbar" aria-label="Sparring matches played" aria-valuemin={0} aria-valuemax={run.total} aria-valuenow={run.done}><i style={{ width: `${Math.round((run.done / run.total) * 100)}%` }} /></div>
      <p className="forge-hint">{run.done} of {run.total} matches played…</p>
      <button type="button" className="button ghost forge-wide" onClick={cancel}>Cancel</button>
    </> : run.status !== "unavailable" && <>
      <button type="button" className="button ghost forge-wide" onClick={() => start(SPARRING_PAIRS.check)}>Quick check · {SPARRING_PAIRS.check * 2} matches</button>
      <button type="button" className="button ghost forge-wide" onClick={() => start(SPARRING_PAIRS.standard)}>Full report · {SPARRING_PAIRS.standard * 2} matches</button>
      <button type="button" className="button ghost forge-wide" onClick={() => start(SPARRING_PAIRS.longer)}>Longer study · {SPARRING_PAIRS.longer * 2} matches</button>
    </>}
  </fieldset>;
}
