// The Investigation Archive, Personnel Files' third tab (app/career/personnel-page.tsx): the cases you can read in full,
// the sealed ones in one closed drawer with who opens each, and the off-screen personnel. A file that points at a case
// lands here with that case focused.
import { useEffect, useRef } from "react";
import { paperScrollBehavior } from "../ui/paper-toast-context";
import { caseAccess, unlockHint, type CaseFile, type Facts } from "./living-dojo";
import type { useArchive } from "./living-dojo-load";

/** A fighter's display name from their catalog ID. */
type NameOf = (id: string) => string;

/** A sealed case is one row in the sealed drawer: its title and the fighters whose chapters open it. */
function SealedCase({ file, focused, nameOf }: { file: CaseFile; focused: boolean; nameOf: NameOf }) {
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => { if (focused) { ref.current?.scrollIntoView({ block: "start", behavior: paperScrollBehavior() }); ref.current?.focus({ preventScroll: true }); } }, [focused]);
  return <li ref={ref} id={`case-${file.id}`} className={`archive-sealed-case${focused ? " is-focused" : ""}`} tabIndex={-1} aria-labelledby={`case-${file.id}-title`}>
    <b id={`case-${file.id}-title`}>{file.title}</b>
    <small>{file.fighters.map(nameOf).join(" · ")}</small>
  </li>;
}

function CaseRecord({ file, access, focused, nameOf }: { file: CaseFile; access: "sealed" | "teaser" | "open"; focused: boolean; nameOf: NameOf }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => { if (focused) { ref.current?.scrollIntoView({ block: "start", behavior: paperScrollBehavior() }); ref.current?.focus({ preventScroll: true }); } }, [focused]);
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
export const archiveCounts = (archive: NonNullable<Archive>, facts: Facts) => archive.caseFiles.reduce((sum, file) => { sum[caseAccess(file, facts)] += 1; return sum; }, { sealed: 0, teaser: 0, open: 0 });

export function InvestigationArchive({ archive, facts, focus, nameOf }: { archive: Archive; facts: Facts; focus: string | null; nameOf: NameOf }) {
  if (archive === undefined) return <section className="archive" aria-labelledby="archive-title"><h2 id="archive-title">Investigation Archive</h2><p className="personnel-empty" role="status">Pulling the archive…</p></section>;
  if (!archive) return null;
  const counts = archiveCounts(archive, facts);
  // Cases you can read are shown in full; the sealed ones wait in one closed drawer (opened when a file points at one).
  const readable = archive.caseFiles.filter((file) => caseAccess(file, facts) !== "sealed");
  const sealed = archive.caseFiles.filter((file) => caseAccess(file, facts) === "sealed");
  const focusSealed = sealed.some((file) => file.id === focus);
  return <section className="archive" aria-labelledby="archive-title">
    <header><span className="eyebrow">Incidents the Department would rather not discuss</span><h2 id="archive-title">Investigation Archive</h2><p>Each case touches several fighters. Win all of any one of a case's fighters' chapters in Story Mode to see what it is about; all of theirs opens the report. {counts.open} open · {counts.teaser} partial · {counts.sealed} sealed.</p></header>
    {readable.length > 0 && <div className="archive-cases">{readable.map((file) => <CaseRecord key={file.id} file={file} access={caseAccess(file, facts)} focused={focus === file.id} nameOf={nameOf} />)}</div>}
    {sealed.length > 0 && <details className="archive-sealed" open={focusSealed || undefined}>
      <summary><span className="archive-case-stamp">Sealed</span><b>{sealed.length} sealed {sealed.length === 1 ? "case" : "cases"}</b><small>Who can open each one</small></summary>
      <ul>{sealed.map((file) => <SealedCase key={file.id} file={file} focused={focus === file.id} nameOf={nameOf} />)}</ul>
    </details>}
    {archive.supportingCast.length > 0 && <details className="archive-cast"><summary>Off-screen personnel <small>never on the mat</small></summary><ul>{archive.supportingCast.map((person) => <li key={person.id}><b>{person.name}</b> <span>{person.role}</span> <em>“{person.sample}”</em></li>)}</ul></details>}
  </section>;
}
