// The Corporate Ladder's Pay Grade run start (registered in app/ladder/run-starts.ts): a fighter with their Gold Seal
// climbs at a Pay Grade, the Ladder's difficulty layers (content/pay-grades.json, engine/ladder/pay-grades.mjs). Grade N
// carries the burdens of Grades 1 to N; a won run files the grade on the fighter's Personnel File. The grade's rules
// reach every bout through the run (`payGrade`); this panel only chooses it.
import { useMemo, useState } from "react";
import { ownedFighters } from "../play/fighter-roster";
import { sealsFor, usePersonnel } from "../career/personnel";
import { gradeMerit, gradeRunPatch, openGrades, PAY_GRADES, TOP_GRADE, UNLOCK_SEAL } from "../../engine/ladder/pay-grades.mjs";
import packs from "../../content/packs.json";
import { FIGHTERS, shortName } from "./ladder-fighters";
import type { RunStartProps } from "./run-starts";
import "./run-start-grade.css";

/** Pay Grades: choose a Gold-Sealed fighter and a grade, then ask for the raise. */
export function PayGradePick({ onStart }: RunStartProps) {
  const personnel = usePersonnel();
  const eligible = useMemo(() => {
    const owned = new Set(ownedFighters());
    return FIGHTERS.filter((card) => owned.has(card.catalogId) && sealsFor(personnel.fighters[card.catalogId]).some((seal) => seal.id === UNLOCK_SEAL && seal.earned));
  }, [personnel]);
  const [fighterId, setFighterId] = useState<string | null>(null);
  const fighter = eligible.find((card) => card.catalogId === fighterId) ?? eligible[0] ?? null;
  const cleared = fighter ? personnel.fighters[fighter.catalogId]?.payGrade ?? 0 : 0;
  const open = openGrades(cleared);
  const [chosen, setChosen] = useState<number | null>(null);
  const grade = chosen && chosen <= open.length ? chosen : open.length;

  if (!fighter) return <section className="grade-pick is-locked" aria-labelledby="grade-pick-title">
    <h2 id="grade-pick-title">Pay Grades</h2>
    <p>Earn a fighter's Gold Seal on their Personnel File to climb at a Pay Grade: ten harder layers of the Ladder, each one stamped on the file.</p>
  </section>;

  const name = shortName(fighter.catalogId);
  const merit = gradeMerit(packs.earnRules, grade);
  // The open grades and the next locked one; the rest are one line, so the list stays short on a phone.
  const shown = PAY_GRADES.slice(0, Math.min(TOP_GRADE, open.length + 1));
  const hidden = TOP_GRADE - shown.length;
  const pickFighter = (id: string) => { setFighterId(id); setChosen(null); };
  return <section className="grade-pick" aria-labelledby="grade-pick-title">
    <h2 id="grade-pick-title">Pay Grades</h2>
    <p className="grade-pick-hint" id="grade-pick-hint">Climb again with a Gold-Sealed fighter, harder. Each grade adds one burden to the ones below it; win the run to clear it.</p>
    <ul className="grade-pick-fighters" aria-label="Gold-Sealed fighters">
      {eligible.map((card) => {
        const best = personnel.fighters[card.catalogId]?.payGrade ?? 0;
        return <li key={card.catalogId}><button type="button" aria-pressed={card.catalogId === fighter.catalogId} onClick={() => pickFighter(card.catalogId)}>
          <b>{shortName(card.catalogId)}</b><span>{best ? `Grade ${best} cleared` : "No grade yet"}</span>
        </button></li>;
      })}
    </ul>
    <ol className="grade-pick-grades" aria-label={`Pay Grades for ${name}`}>
      {shown.map((entry) => {
        const isOpen = entry.grade <= open.length;
        const state = entry.grade <= cleared ? "Cleared" : isOpen ? "Open" : "Locked";
        const inForce = entry.grade <= grade;
        return <li key={entry.grade} className={`is-${state.toLowerCase()}${inForce ? " is-in-force" : ""}`}>
          {isOpen
            ? <button type="button" aria-pressed={entry.grade === grade} onClick={() => setChosen(entry.grade)} aria-label={`Grade ${entry.grade}, ${entry.title}: ${entry.burden} ${state}.`}>
              <GradeRow grade={entry.grade} title={entry.title} burden={entry.burden} state={state} />
            </button>
            : <div className="grade-pick-locked" aria-label={`Grade ${entry.grade}, ${entry.title}: ${entry.burden} Locked until Grade ${entry.grade - 1} is cleared.`}><GradeRow grade={entry.grade} title={entry.title} burden={entry.burden} state={state} /></div>}
        </li>;
      })}
    </ol>
    {hidden > 0 && <p className="grade-pick-more">{hidden === 1 ? "One more grade" : `${hidden} more grades`} after that, up to Grade {TOP_GRADE}.</p>}
    {merit > 0 && <p className="grade-pick-pay">Clearing Grade {grade} pays {merit} Merit on top of the run's commendation.</p>}
    {cleared >= TOP_GRADE && <p className="grade-pick-top">{name} has cleared every grade. Any grade can be climbed again.</p>}
    <div className="grade-pick-go">
      <button type="button" className="button primary" aria-describedby="grade-pick-hint" onClick={() => onStart(fighter.catalogId, gradeRunPatch(grade))}>Ask for a raise: {name} at Grade {grade} <span aria-hidden="true">→</span></button>
    </div>
  </section>;
}

function GradeRow({ grade, title, burden, state }: { grade: number; title: string; burden: string; state: string }) {
  return <>
    <span className="grade-pick-number" aria-hidden="true">G{grade}</span>
    <span className="grade-pick-text" aria-hidden="true"><b>{title}</b><span>{burden}</span></span>
    <span className={`grade-pick-state is-${state.toLowerCase()}`} aria-hidden="true">{state}</span>
  </>;
}
