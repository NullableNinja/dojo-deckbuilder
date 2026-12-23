// The Corporate Ladder's Pay Grade run start (registered in app/ladder/run-starts.ts): a fighter with their Gold Seal
// climbs at a Pay Grade, the Ladder's difficulty layers (content/pay-grades.json, engine/ladder/pay-grades.mjs). Grade N
// carries the burdens of Grades 1 to N; a won run files the grade on the fighter's Personnel File. The grade's rules
// reach every bout through the run (`payGrade`); this panel only chooses it.
import { useMemo, useState } from "react";
import { ownedFighters } from "../play/fighter-roster";
import { sealsFor } from "../career/personnel";
import { usePersonnel } from "../career/use-personnel";
import { gradeRunPatch, openGrades, PAY_GRADES, TOP_GRADE, UNLOCK_SEAL } from "../../engine/ladder/pay-grades.mjs";
import { FIGHTERS, shortName } from "./ladder-fighters";
import type { RunStartProps } from "./run-starts";
import { Term } from "../ui/term-lazy";
import "./run-start-grade.css";

/** Pay Grades: choose a Gold-Sealed fighter and a grade, then ask for the raise. */
export function PayGradePick({ onStart }: RunStartProps) {
  const personnel = usePersonnel();
  const { eligible, closeToGold } = useMemo(() => {
    const owned = new Set(ownedFighters());
    const ranked = FIGHTERS.filter((card) => owned.has(card.catalogId)).map((card) => {
      const seals = sealsFor(personnel.fighters[card.catalogId]);
      return { card, gold: seals.find((seal) => seal.id === UNLOCK_SEAL), silver: seals.some((seal) => seal.id === "silver" && seal.earned) };
    });
    return {
      eligible: ranked.filter(({ gold }) => gold?.earned).map(({ card }) => card),
      closeToGold: ranked.filter(({ silver, gold }) => silver && !gold?.earned)
        .sort((a, b) => (b.gold?.progress ?? 0) - (a.gold?.progress ?? 0))[0],
    };
  }, [personnel]);
  const [fighterId, setFighterId] = useState<string | null>(null);
  const fighter = eligible.find((card) => card.catalogId === fighterId) ?? eligible[0] ?? null;
  const cleared = fighter ? personnel.fighters[fighter.catalogId]?.payGrade ?? 0 : 0;
  const open = openGrades(cleared);
  const [chosen, setChosen] = useState<number | null>(null);
  const grade = chosen && chosen <= open.length ? chosen : open.length;

  if (!fighter) return <section className="grade-pick" aria-labelledby="grade-pick-title">
    <h2 id="grade-pick-title">Pay Grades</h2>
    <p className="grade-pick-hint">{closeToGold ? <>{shortName(closeToGold.card.catalogId)} has a Silver Seal. Their <Term id="seals">Gold Seal</Term> opens Grade 1.{closeToGold.gold?.need && ` ${closeToGold.gold.need}.`}</> : <>Earn a <Term id="seals">Gold Seal</Term> on an owned fighter to unlock their first Pay Grade.</>}</p>
  </section>;

  const name = shortName(fighter.catalogId);
  // The open grades and the next locked one; the rest are one line, so the list stays short on a phone.
  const shown = PAY_GRADES.slice(0, Math.min(TOP_GRADE, open.length + 1));
  const hidden = TOP_GRADE - shown.length;
  const pickFighter = (id: string) => { setFighterId(id); setChosen(null); };
  return <section className="grade-pick" aria-labelledby="grade-pick-title">
    <h2 id="grade-pick-title">Pay Grades</h2>
    <p className="grade-pick-hint" id="grade-pick-hint">Climb again with a <Term id="seals">Gold-Sealed</Term> fighter, harder. Each grade adds one burden to the ones below it; win the run to clear it.</p>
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
            : <div className="grade-pick-locked"><span className="sr-only">{`Grade ${entry.grade}, ${entry.title}: ${entry.burden} Locked until Grade ${entry.grade - 1} is cleared.`}</span><GradeRow grade={entry.grade} title={entry.title} burden={entry.burden} state={state} /></div>}
        </li>;
      })}
    </ol>
    {hidden > 0 && <p className="grade-pick-more">{hidden === 1 ? "One more grade" : `${hidden} more grades`} after that, up to Grade {TOP_GRADE}.</p>}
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
