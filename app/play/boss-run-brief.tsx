import definition from "../data/game-definition.json";
import type { EngineGame, SessionSetup } from "../mat/engine-session";
import { V3_LIVE } from "./boss-rules-switch";
import { teamPressureLine } from "./team-pressure";
import "./boss-run-brief.css";

type Stage = { id: string; title: string; hp: number };
type BossStageState = {
  stages?: Stage[];
  stageIndex?: number;
  bossProfiles?: { name: string }[];
};
type RunStyle = "case" | "preview" | "random";

const stagePlan = definition.modes.find((mode) => mode.id === "dojo-drama")?.boss?.stages ?? [];
// A V3 ladder draws each stage's Boss, and with it the HP, when the run starts; the printed stage HP is V2's.
const UNDRAWN = "Drawn when you start";
const RUN: Record<RunStyle, { title: string; filing: string }> = {
  case: { title: "Department Case · fixed lineup", filing: "Stage clears go on the Case File. Defeat all three to close it." },
  preview: { title: "Boss Preview · practice", filing: "Practice run. No Merit or Case File progress." },
  random: { title: "Your Boss ladder · random lineup", filing: "Finish the bout for the normal Boss Blitz result and applicable payroll." },
};

export function BossRunBrief({ style, names = [], stages = stagePlan, current, cleared, finished }: {
  style: RunStyle;
  names?: string[];
  stages?: Stage[];
  current?: number;
  cleared?: number;
  finished?: boolean;
}) {
  return <section className="boss-run-brief" aria-label="Boss run objectives">
    <b>{RUN[style].title}</b>
    <ol>{stages.map((stage, index) => {
      const done = cleared !== undefined && index < cleared;
      const active = !finished && current === index;
      return <li key={stage.id} aria-current={active ? "step" : undefined} className={done ? "is-cleared" : active ? "is-current" : undefined}>
        <span>{stage.title}</span>
        <small>{[names[index] || (current === undefined ? (style === "random" && V3_LIVE ? UNDRAWN : `${stage.hp} HP`) : ""), done ? "Cleared" : active ? "Current" : ""].filter(Boolean).join(" · ")}</small>
      </li>;
    })}</ol>
    <p>{finished ? `Stages cleared: ${cleared} of ${stages.length}.` : RUN[style].filing}</p>
  </section>;
}

/** Story elites have their own objectives. Multi-stage Boss Blitz runs share the setup and receipt outline. */
export function LiveBossRun({ game, setup, human, finished = false }: { game: EngineGame; setup: SessionSetup; human: number; finished?: boolean }) {
  const boss = game as EngineGame & BossStageState;
  if (setup.mode !== "dojo-drama" || !boss.stages?.length || boss.stages.length < 2) return null;
  const kind = setup.event?.kind;
  if (kind && kind !== "case" && kind !== "boss-preview") return null;
  const style = kind === "case" ? "case" : kind === "boss-preview" ? "preview" : "random";
  const current = Math.max(0, boss.stageIndex ?? 0);
  const cleared = finished && game.winner === human ? boss.stages.length : current;
  const names = boss.bossProfiles?.map((profile, index) => style === "random" && index > current ? "" : profile.name.split(/[,:]/)[0]);
  return <BossRunBrief style={style} stages={boss.stages} names={names} current={current} cleared={cleared} finished={finished} />;
}

/** The pre-run "folds under pressure" line (app/play/team-pressure.ts) as a polite status, so a screen reader hears it
 * when the team turns fragile; the region stays in place, empty, while the team holds up. */
export function TeamPressureNote({ fighters }: { fighters: Parameters<typeof teamPressureLine>[0] }) {
  return <p className="team-pressure" role="status">{teamPressureLine(fighters)}</p>;
}
