// The verdict on a Case File's result: CASE CLOSED (and what opens next) or CASE REMAINS OPEN, filed once.
import { useEffect, useState } from "react";
import { CASE_FILES, caseOpen, fileCaseResult } from "../play/case-files.ts";
import type { EngineGame } from "../mat/engine-session.ts";
import type { CaseFiling } from "./match-kind-filers.ts";
import { navigate } from "../shell/routing";
import "../play/cases.css";
import { LeadOn } from "./result-primary";

const filed = new WeakSet<EngineGame>();

/** `filed`: what the mat filed when the match ended (app/result/match-kind-filers.ts); without it, the verdict files once. */
export function CaseVerdict({ game, caseId, won, filed: prefiled }: { game: EngineGame; caseId: string; won: boolean; filed?: CaseFiling }) {
  const file = CASE_FILES.find((entry) => entry.id === caseId);
  const stages = won ? 3 : Math.max(0, Number((game as unknown as { stageIndex?: number }).stageIndex ?? 0));
  const [progress, setProgress] = useState<CaseFiling | null>(prefiled ?? null);
  useEffect(() => { if (!prefiled && !filed.has(game)) { filed.add(game); setProgress(fileCaseResult(caseId, won, stages)); } }, [game]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!file) return null;
  const index = CASE_FILES.indexOf(file);
  const next = progress ? CASE_FILES.find((entry, at) => at > index && caseOpen(at, progress) && !progress[entry.id]?.closed) : null;
  return <section className={`case-verdict${won ? " is-closed" : " is-open"}`} aria-labelledby="case-verdict-title">
    <span className="case-verdict-stamp" aria-hidden="true">{won ? "CASE CLOSED" : "STILL OPEN"}</span>
    <div><h3 id="case-verdict-title">Case {file.number}: {file.title}</h3>
      <p>{won ? (next ? `Filed and closed. Case ${next.number}, ${next.title}, is now open.` : "Filed and closed.") : `Your task force cleared ${stages} of 3 stages. The case stays open for another attempt.`}</p>
      <LeadOn label="Back to Boss Blitz Cases" onPress={() => navigate({ page: "cases" })} /></div>
  </section>;
}
