// Idea 10, Pay Grades (dev only): per fighter, ten numbered grades; each adds exactly one burden on top of the grades
// below it. Every burden is a setting the engine already takes (bot difficulty, starting HP and max HP through
// positions), so each attempt is a real engine bout. The highest grade cleared would be stamped on the Personnel File.
import { useMemo, useState } from "react";
import { FIGHTERS, pickSome, playBout, shortName, type BoutOptions, type Bout } from "./engine-bouts.ts";

type Burden = { text: string; apply: (options: Required<Pick<BoutOptions, "seats">> & BoutOptions) => void };
/** A fighter's printed HP, the base every HP burden counts from. */
const printedHp = (catalogId: string) => Number(FIGHTERS.find((card) => card.catalogId === catalogId)?.stats?.HP) || 25;
const add = (options: BoutOptions, seat: 0 | 1, key: "hp" | "maxHp", delta: number) => {
  const seats = options.seats!;
  const base = printedHp(options.fighters[seat]);
  const current = seats[seat] ?? {};
  seats[seat] = { ...current, [key]: (current[key] ?? base) + delta, ...(key === "maxHp" ? { hp: (current.hp ?? base) + delta } : {}) };
};

const GRADES: Burden[] = [
  { text: "The usual: a certified opponent.", apply: () => {} },
  { text: "Opponent's max HP +3.", apply: (o) => add(o, 1, "maxHp", 3) },
  { text: "You start 3 HP down.", apply: (o) => add(o, 0, "hp", -3) },
  { text: "The opponent plays at Master.", apply: (o) => { o.difficulty = "master"; } },
  { text: "House rule Durability: Weapons and Armor wear out.", apply: (o) => { o.houseRules = [...(o.houseRules ?? []), "durability"]; } },
  { text: "You start 3 more HP down.", apply: (o) => add(o, 0, "hp", -3) },
  { text: "House rule Market Scramble: the Market refreshes every round.", apply: (o) => { o.houseRules = [...(o.houseRules ?? []), "market-scramble"]; } },
  { text: "You start 3 more HP down.", apply: (o) => add(o, 0, "hp", -3) },
  { text: "Opponent's max HP +6 more.", apply: (o) => add(o, 1, "maxHp", 6) },
  { text: "Overtime: you start at half HP.", apply: (o) => { o.seats![0] = { ...(o.seats![0] ?? {}), hp: Math.ceil(printedHp(o.fighters[0]) / 2) }; } },
];

function optionsFor(grade: number, fighters: [string, string], attempt: number): BoutOptions {
  const options: BoutOptions & { seats: NonNullable<BoutOptions["seats"]> } = { seed: 6000 + grade * 13 + attempt, fighters, difficulty: "certified", seats: [{}, {}] };
  GRADES.slice(0, grade).forEach((burden) => burden.apply(options));
  return options;
}

export default function PayGrades() {
  const roster = useMemo(() => pickSome(FIGHTERS, 3, 6000), []);
  const [fighter, setFighter] = useState(roster[0].catalogId);
  const opponent = useMemo(() => pickSome(FIGHTERS.filter((card) => card.catalogId !== fighter), 1, 6001)[0].catalogId, [fighter]);
  const [cleared, setCleared] = useState<Record<string, number>>({ [roster[1].catalogId]: 4 });
  const [last, setLast] = useState<{ grade: number; bout: Bout } | null>(null);
  const [attempts, setAttempts] = useState(0);
  const best = cleared[fighter] ?? 0;
  const next = Math.min(GRADES.length, best + 1);

  const attempt = () => {
    const bout = playBout(optionsFor(next, [fighter, opponent], attempts));
    setAttempts(attempts + 1);
    setLast({ grade: next, bout });
    if (bout.winner === 0) setCleared({ ...cleared, [fighter]: next });
  };

  return <>
    <section className="il-sheet" aria-labelledby="pg-who">
      <h3 id="pg-who">Personnel File</h3>
      <div className="il-choices">
        {roster.map((card) => <button key={card.catalogId} type="button" className="il-choice" aria-pressed={card.catalogId === fighter} onClick={() => { setFighter(card.catalogId); setLast(null); }}>
          <span className="il-choice-name">{shortName(card.catalogId)}</span>
          <span className="il-choice-meta">{cleared[card.catalogId] ? `Grade ${cleared[card.catalogId]} cleared` : "No grade yet"}</span>
        </button>)}
      </div>
    </section>
    <section className="il-sheet il-sheet--clip" aria-labelledby="pg-title">
      <span className="il-tape" aria-hidden="true" />
      <h2 id="pg-title">{shortName(fighter)} · Pay Grade {best || "—"}</h2>
      <ol className="il-rows">
        {GRADES.map((burden, index) => {
          const grade = index + 1;
          return <li key={grade} aria-current={grade === next && best < GRADES.length ? "step" : undefined}>
            <span><b>G{grade}</b> <span className="il-small">{burden.text}</span></span>
            {grade <= best ? <span className="il-stamp il-stamp--brass">Cleared</span> : grade === next ? <span className="il-stamp il-stamp--ember">Next</span> : <span className="il-small il-muted">Locked</span>}
          </li>;
        })}
      </ol>
      {best < GRADES.length && <div className="il-actions"><button type="button" className="il-btn il-btn--primary il-btn--wide" onClick={attempt}>Attempt Grade {next} vs {shortName(opponent)}</button></div>}
      {last && <p aria-live="polite" style={{ marginTop: 10 }}><span className={`il-stamp ${last.bout.winner === 0 ? "il-stamp--brass" : "il-stamp--danger"}`}>{last.bout.winner === 0 ? `Grade ${last.grade} cleared` : "Not this time"}</span> <span className="il-small">Round {last.bout.rounds} · you {Math.max(0, last.bout.seats[0].hp)}/{last.bout.seats[0].maxHp} HP, they {Math.max(0, last.bout.seats[1].hp)}/{last.bout.seats[1].maxHp}.</span></p>}
    </section>
  </>;
}
