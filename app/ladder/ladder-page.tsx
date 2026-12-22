// The Field Test (#fieldtest): a roguelite run, one stop at a time. Pick a fighter, then walk six floors: bouts
// (auto-battle in a blink, or fight it yourself on the mat), boons (pick one of three), the Supply Closet, the
// Infirmary and a boss at the end of each floor. Your HP, deck changes and perks carry; one Spare Uniform buys a retry.
// Each floor opens with its briefing, each bout with the fighters' face-off, and an auto-battle is told as a short
// story with its payroll. A finished run files a commendation; every fighter keeps their own Field Test record, and
// fighters who reach the references floor vouch for later runs with extra Max HP.
// Ladder v2 (docs/ladder-v2/contract.md): half floors between the floors (a landing, a fork into two routes, the
// merchant, a Coffee Break and the door), grudge matches off the clock, the Infirmary's choice, Petty Cash, elite twists
// and boss Cases, and the day's Building Notice. Every stop is drawn from what app/ladder/ladder-run.ts deals; nothing here
// reads a card, event or layout ID.
//
// This file is the page shell: the hero, the saved run and auto-continue, and which of the two views shows. The parts
// live beside it: the run-start panel (ladder-run-start.tsx, fed by the run-starts.ts registry), the run view
// (ladder-run-view.tsx) with its floor map (ladder-floor-map.tsx), stop panel, reports and reel slot, and the
// Timesheet panel (ladder-timesheet-panel.tsx).
import { useEffect, useRef, useState, type RefObject } from "react";
import { FIELD_TEST_KEY } from "./ladder-status";
import { watchRecord } from "../result/watched-record";
import { currentForgeFive } from "../forge/forge-five";
import { careerFacts, fieldRunIsCurrent, newRun, readFieldTest, references, writeFieldTest, type FieldBest, type FieldRun } from "./ladder-run";
import { newRunSeed } from "./run-seeds";
import { withStaff } from "./former-employees.ts";
import "./ladder.css";
import { HeroIntro } from "../home/hero-intro";
import { useMediaQuery } from "../ui/use-media-query";
import { useAutoContinue, type AutoContinue } from "../mat/use-auto-continue";
import { OrdersSheet } from "./ladder-orders-ui";
import { currentWorldFlags } from "../story/world-state.ts";
import { shortName, TABLE } from "./ladder-fighters";
import { RecordStrip, TimesheetPanel } from "./ladder-timesheet-panel";
import { HiringReturn, RunStartPanel } from "./ladder-run-start";
import type { LadderVariant } from "./run-starts";
import { TEMP_CONTRACT_KEY } from "./hiring/temp-contract-record";
import { readTempContracts } from "./hiring/temp-contract-save";
import { replaceRoute } from "../shell/routing";
import { fileDirectedLadderPay } from "./ladder-objective-pay";
import { RunView } from "./ladder-run-view";
import { scrollPageTo } from "../ui/page-scroll";

/** The page's hero: its title (where focus lands after a run starts), the intro and, on wide screens, the Timesheet. */
function LadderHero({ title, intro, timesheet, best }: { title: RefObject<HTMLHeadingElement | null>; intro: boolean; timesheet: boolean; best: FieldBest }) {
  return <header className="page-hero">
    <div>
      <span className="eyebrow">Department of Competitive Safety · probation exercise</span>
      <h1 ref={title} id="field-title" tabIndex={-1}>The Corporate Ladder</h1>
      {intro && <HeroIntro>Climb seven floors of office trouble. Fight or send your agent, upgrade your kit, and decide how much risk to take on the half floors. Your HP and deck carry between bouts. Clear floors to earn a commendation.</HeroIntro>}
    </div>
    {timesheet && <TimesheetPanel best={best} />}
  </header>;
}

export function FieldTestPage({ view = "climb" }: { view?: LadderVariant }) {
  const compact = useMediaQuery("(max-width: 860px), (max-width: 1099px) and (max-height: 500px) and (orientation: landscape)");
  const title = useRef<HTMLHeadingElement>(null);
  const [saved, setSaved] = useState(readFieldTest);
  const [hiring, setHiring] = useState(() => readTempContracts().contract);
  const run = saved.run as FieldRun | null;
  // Each save names the run this page shows, so a page that fell behind gets the saved run back instead of writing.
  const save = (next: FieldRun | null) => setSaved(writeFieldTest(next, run));
  // Another tab, or a cloud restore, changed the run: show what is saved now.
  useEffect(() => {
    const committed = readFieldTest().run;
    if (committed?.directedStops?.length) fileDirectedLadderPay(committed);
    return watchRecord(FIELD_TEST_KEY, () => setSaved(readFieldTest()));
  }, []);
  useEffect(() => {
    const refreshHiring = () => setHiring(readTempContracts().contract);
    refreshHiring();
    return watchRecord(TEMP_CONTRACT_KEY, refreshHiring);
  }, [view]);
  const chain: AutoContinue = useAutoContinue({ run, best: saved.best, save, table: TABLE, names: shortName, isCurrent: fieldRunIsCurrent });
  useEffect(() => { if (view !== "climb" && chain.running) chain.stopNow(); }, [view, chain.running, chain.stopNow]);

  // A new run takes a copy of the Forge Five (cut-over M7: a Second Printing table plays each as its effect program,
  // app/forge/forge-five.ts).
  // Former Employees: a new run's plain bouts may be staffed by a ghost (your own past runs, then the Temp Agency).
  const freshRun = (fighterId: string) => withStaff(newRun(fighterId, newRunSeed(), undefined, references(saved.best).bonusHp, currentForgeFive(), [...currentWorldFlags()], careerFacts(saved.best)));
  const start = (fighterId: string, patch?: Partial<FieldRun>) => {
    const fresh = freshRun(fighterId);
    save(patch ? { ...fresh, ...patch } : fresh);
    if (view !== "climb") replaceRoute({ page: "fieldtest" });
    if (compact) requestAnimationFrame(() => {
      scrollPageTo(0, "instant");
      title.current?.focus({ preventScroll: true });
    });
  };
  // LP-1 (docs/cleanup/plan.md §2.1 #1): on a phone during an active run the hero keeps only its (visually hidden)
  // title, and the Timesheet panel is left out, so the stop's choice lands on screen one.
  const showRun = Boolean(run && view === "climb");
  const active = showRun && run?.status === "active";
  const heroParts = !(compact && active);

  return <main className={`page-shell shell field-page${active ? " field-page--run" : showRun ? " field-page--ended" : ""}`} aria-labelledby="field-title">
    <LadderHero title={title} intro={heroParts} timesheet={!compact} best={saved.best} />

    {!run && compact && <RecordStrip best={saved.best} />}
    {!showRun && <RunStartPanel best={saved.best} onStart={start} compact={compact} variant={view} hiring={hiring} run={run} />}
    {showRun && run && <>
      {hiring && !chain.running && <HiringReturn contract={hiring} />}
      <RunView run={run} best={saved.best} compact={compact} chain={chain} save={save} freshRun={freshRun} />
      {!hiring && !chain.running && <HiringReturn contract={null} />}
    </>}
    <OrdersSheet open={chain.sheetOpen} orders={chain.orders} view={chain.view} run={run} fighterName={run ? shortName(run.fighterId) : "Your fighter"} handFloor={chain.handFloor} onStart={chain.startWith} onClose={chain.closeSheet} />
  </main>;
}

export default FieldTestPage;
