// Under a Fundamentals exam's result: the examiner's verdict (their victory or retry line), the next exam, and the
// certification once all four are passed. Filed once per result, even when the result screen renders more than once.
import { certified, EXAMINERS, examinerById, FUNDAMENTALS, fileExam } from "../learn/fundamentals";
import { navigate } from "../shell/routing";
import { LeadOn } from "./result-primary";

const filed = new Map<string, { passedNow: boolean; certifiedNow: boolean }>();

export function ExamVerdict({ examinerId, won, resultId }: { examinerId: string; won: boolean; resultId: string }) {
  const examiner = examinerById(examinerId);
  if (!examiner) return null;
  let result = filed.get(resultId);
  if (!result) {
    const { before, after } = fileExam(examiner.id, won);
    result = { passedNow: won && !before.passed[examiner.id], certifiedNow: !certified(before) && certified(after) };
    filed.set(resultId, result);
  }
  const next = EXAMINERS[EXAMINERS.indexOf(examiner) + 1];
  return <section className="qr-verdict" aria-label={FUNDAMENTALS.title}>
    <span className="eyebrow">{FUNDAMENTALS.title} · {examiner.stage}</span>
    <p>{won ? examiner.victory : examiner.retry}</p>
    {result.passedNow && !result.certifiedNow && next && <p><b>Passed.</b> {next.name}'s exam is open.</p>}
    {result.certifiedNow && <p><b>{FUNDAMENTALS.finale.certification}</b> {FUNDAMENTALS.finale.narration}</p>}
    <LeadOn label="Back to The Fundamentals" onPress={() => navigate({ page: "fundamentals" })} />
  </section>;
}
