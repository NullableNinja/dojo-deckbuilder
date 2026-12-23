// Department references and the day's Building Notice: shown where a run starts (app/ladder/ladder-fighter-pick.tsx)
// and, for references, on the Run Report (app/ladder/ladder-reports.tsx).
import { useMemo } from "react";
import { references, todaysNotice, type FieldBest } from "./ladder-run";
import { NoticeSlip } from "./ladder-stops-ui";
import { shortName } from "./ladder-fighters";

/** Who vouches for the next run, and how to earn more references. */
export function ReferencesNote({ best, compact = false }: { best: FieldBest; compact?: boolean }) {
  const refs = references(best);
  if (compact) return <details className="field-references-fold"><summary>Department references{refs.bonusHp ? `: +${refs.bonusHp} Max HP` : ""}</summary><ReferencesNote best={best} /></details>;
  return <p className="field-references">
    <b>Department references{refs.bonusHp ? `: +${refs.bonusHp} Max HP` : ""}.</b>{" "}
    {refs.fighters.length ? <>Vouching for you: {refs.fighters.map(shortName).join(", ")}. </> : null}
    {refs.bonusHp < refs.cap ? <>Every different fighter who reaches Floor {refs.floor} adds +{refs.each} Max HP to every new run (up to +{refs.cap}). Each fighter's first pass also pays a Booster Ticket when you fought or watched at least half the bouts.</> : <>References are maxed. Each fighter's first pass still pays a Booster Ticket when you fought or watched at least half the bouts.</>}
  </p>;
}

/** The day's Building Notice on the Ladder's home: the same for everyone today, and copied onto the run you start. */
export function TodaysNotice({ compact = false }: { compact?: boolean } = {}) {
  const notice = useMemo(() => todaysNotice(new Date()), []);
  return <NoticeSlip title={notice.title} line={notice.line} compact={compact} />;
}
