// Under a Fundamentals exam's result: the examiner's verdict (their victory or retry line), the next exam, and the
// certification once all four are passed. Filed once per result, even when the result screen renders more than once.
import { certified, EXAMINERS, examinerById, FUNDAMENTALS, fileExam, practiceFor } from "../learn/fundamentals";
import { examFeedback } from "../learn/exam-feedback.ts";
import { launchKata } from "../learn/kata-launch";
import type { EngineEvent } from "../mat/engine-session";
import type { Edition } from "../play/editions";
import { navigate, serializeRoute } from "../shell/routing";
import { LeadOn } from "./result-primary";
import "../today/quarterly-verdict.css"; // the `.qr-verdict` box

const filed = new Map<string, { passedNow: boolean; certifiedNow: boolean }>();

export function ExamVerdict({ examinerId, won, resultId, events, human, edition }: { examinerId: string; won: boolean; resultId: string; events: readonly EngineEvent[]; human: number; edition: Edition }) {
  const examiner = examinerById(examinerId);
  if (!examiner) return null;
  let result = filed.get(resultId);
  if (!result) {
    const { before, after } = fileExam(examiner.id, won);
    result = { passedNow: won && !before.passed[examiner.id], certifiedNow: !certified(before) && certified(after) };
    filed.set(resultId, result);
  }
  const next = EXAMINERS[EXAMINERS.indexOf(examiner) + 1];
  const goals = examFeedback(examiner, events, human);
  const practice = practiceFor(examiner, edition);
  const nextGoal = goals.find((goal) => !goal.demonstrated);
  const followUp = practice.find((problem) => problem.id === nextGoal?.practice) ?? practice[0];
  return <section className="qr-verdict" aria-label={FUNDAMENTALS.title}>
    <span className="eyebrow">{FUNDAMENTALS.title} · {examiner.stage}</span>
    <p>{won ? examiner.victory : examiner.retry}</p>
    {result.passedNow && !result.certifiedNow && next && <p><b>Passed.</b> {next.name}'s exam is open.</p>}
    {result.certifiedNow && <p><b>{FUNDAMENTALS.finale.certification}</b> {FUNDAMENTALS.finale.narration}</p>}
    <h3>What you practiced</h3>
    <ul>{goals.map((goal) => <li key={goal.id}>{goal.label} · <b>{goal.demonstrated ? "Demonstrated" : "Try next time"}</b></li>)}</ul>
    {followUp && <button className="button ghost" type="button" onClick={() => launchKata(followUp, serializeRoute({ page: "learn", examiner: examiner.id, problem: followUp.id }))}>Practice: {followUp.title}</button>}
    <LeadOn label="Back to The Fundamentals" onPress={() => navigate({ page: "fundamentals" })} />
  </section>;
}
