// Step 3 of the #play desk: rules & difficulty, as tabs (opponent, table, house rules, about) beside the fight card with
// its payroll and the launch button. The phone puts the same panel in its Rules sheet. Presentation only: SetupView
// (app/play/play-setup.tsx) owns the settings and starts the match.
import type { ReactNode } from "react";
import gameDefinitionJson from "../data/game-definition.json";
import { navigate } from "../shell/routing";
import { TermChips } from "../ui/term";
import { useCareerSummary } from "../career/career-ui";
import { setupMeritPreview, SetupPayroll } from "../career/setup-payroll";
import { quickDuelWin } from "../result/win-pay";
import { ForgeFiveRow } from "../forge/forge-five-row";
import { UpgradesRow } from "../forge/workshop-row";
import { QUICK_DUEL_HOUSE_RULES, houseRuleFitsEdition, houseRulesForEdition } from "./house-rules";
import { ChoiceCards, Segmented, SettingsTabs, Switch } from "./play-setup-parts";
import { DIFFICULTIES, type Difficulty, type HouseSettings, type MotionMode } from "./play-setup-settings";
import type { Edition } from "./editions";
import { basicTableApplies, basicTableSettings, newcomerProgress, newcomerQualifies, pickDifficulty } from "./basic-table";
import { formatAmount } from "../ui/amount";

const tableOptions = (gameDefinitionJson as unknown as { tableOptions?: { id: string; description: string }[] }).tableOptions ?? [];
const tableDescription = (id: string) => tableOptions.find((option) => option.id === id)?.description.replace(/ Off:.*$/, "") ?? "";
const bossRules = gameDefinitionJson.modes.find((mode) => mode.id === "dojo-drama")?.boss;

function BossStages() {
  if (!bossRules) return null;
  const { stageVictory } = bossRules;
  return <ol className="play-boss-stages" aria-label="Boss Blitz stages">{bossRules.stages.map((stage, index, stages) => <li key={stage.id}>
    <b>{stage.title}</b><span>{stage.hp} HP · {stage.attackBonus ? `+${stage.attackBonus} Attack` : "Base Attack"}</span>
    {stage.enrage?.solo && <span>{stage.enrage.attacksPerTurn} attacks at {stage.enrage.hpAtMost} HP or less</span>}
    <small>{index < stages.length - 1 ? `Clear: +${stageVictory.xp} XP and heal ${stageVictory.healActiveHp} HP` : `Clear: +${stageVictory.finalStageXp} XP`}</small>
  </li>)}</ol>;
}

export type RulesStepProps = {
  mode: string;
  /** The engine's name for the format (Boss Blitz deals as "dojo-drama"). */
  sessionMode: string;
  edition: Edition;
  fighterId: string;
  format: { title: string; players: string; win: string; fighters: string };
  /** The format's brief on the About tab. */
  about: ReactNode;
  settings: HouseSettings;
  onSettings: (settings: HouseSettings) => void;
  onReset: () => void;
  onRules: () => void;
  /** The Free-for-All's opponent count; null for the other formats. */
  opponents: { value: number; onChange: (count: number) => void } | null;
  startLabel: string;
  launchDisabled: boolean;
  onLaunch: () => void;
};

/** The Table tab: the table switches, the Forge Five and upgrades rows, and the per-device play settings. */
function TableRulesPanel({ settings, onSettings, edition, sessionMode, fighterId, basicOn }: Pick<RulesStepProps, "settings" | "onSettings" | "edition" | "sessionMode" | "fighterId"> & { basicOn: boolean }) {
  // While the basic table applies, Tempo and Locations show what it deals (off) and wait for the Basic table switch.
  const shown = basicTableSettings(settings, basicOn);
  const presetDescription = (id: "tempo" | "locations") => basicOn ? "Off at the basic table. Untick Basic table to choose." : tableDescription(id);
  return <>
          <h3 className="play-panel-title">Table rules</h3>
          <div className="play-switch-list">
            {sessionMode === "quick-duel" && newcomerQualifies(newcomerProgress()) && <Switch label="Basic table until my first Fundamentals exam" description="No scenes, Tempo or Combos yet, against a Student opponent. Untick for the full rules." checked={settings.basicTable !== false} onChange={(value) => onSettings({ ...settings, basicTable: value })} />}
            <Switch label="Tempo" description={presetDescription("tempo")} checked={shown.tempo} disabled={basicOn} onChange={(value) => onSettings({ ...settings, tempo: value })} />
            <Switch label="Locations" description={presetDescription("locations")} checked={shown.locations} disabled={basicOn} onChange={(value) => onSettings({ ...settings, locations: value })} />
            <Switch label="Balanced opening Market" description={tableDescription("balancedMarket")} checked={settings.balancedMarket} onChange={(value) => onSettings({ ...settings, balancedMarket: value })} />
          </div>
          <ForgeFiveRow edition={edition} mode={sessionMode} />
          <UpgradesRow fighterId={fighterId} edition={edition} />
          <section className="play-device-rules" aria-labelledby="play-device-rules-title">
            <h3 id="play-device-rules-title" className="play-panel-title">On this device</h3>
            <div className="play-switch-list"><Switch label="Decision Coach" description="Explains each phase and suggests a sensible move while you learn." checked={settings.guided} onChange={(value) => onSettings({ ...settings, guided: value })} /></div>
          <Segmented label="Combat motion" value={settings.motion} onChange={(value) => onSettings({ ...settings, motion: value as MotionMode })} options={[{ id: "full", label: "Full impact", hint: "Screen shake, impact words and card motion." }, { id: "reduced", label: "Reduced", hint: "Short cues without shake or travel." }, { id: "off", label: "Off", hint: "No combat animation at all." }]} />
            <button type="button" className="text-link" onClick={() => navigate({ page: "settings", tab: "play" })}>More play settings →</button>
          </section>
        </>;
}

export function RulesStep({ mode, sessionMode, edition, fighterId, format: selectedMode, about, settings, onSettings, onReset, onRules, opponents, startLabel, launchDisabled, onLaunch }: RulesStepProps) {
  const bossMode = mode === "boss-blitz";
  const summary = useCareerSummary();
  const basicOn = basicTableApplies({ mode: sessionMode, settings, progress: newcomerProgress() });
  const shown = basicTableSettings(settings, basicOn);
  const difficultyOptions = (Object.entries(DIFFICULTIES) as [Difficulty, (typeof DIFFICULTIES)[Difficulty]][]).map(([id, option]) => {
    const { winMerit, lossMerit } = setupMeritPreview(mode, id);
    const estimate = summary?.openDojo ? "No Merit in Open Dojo" : `${formatAmount(lossMerit)} Merit on a loss · ${formatAmount(winMerit)} on a win`;
    return { id, title: option.label, eyebrow: option.eyebrow, detail: option.detail, estimate, badge: id === "certified" ? "Default" : undefined };
  });
  // A house rule of another printing stays chosen on this device but does not apply to this table, so it is not counted.
  const activeHouseRuleIds = houseRulesForEdition(settings.houseRuleIds, edition);
  const toggleHouseRule = (id: string) => onSettings({ ...settings, houseRuleIds: settings.houseRuleIds.includes(id) ? settings.houseRuleIds.filter((entry) => entry !== id) : [...settings.houseRuleIds, id] });
  const onlyIn = (rule: { id: string }) => `This format's cards do not use this rule${settings.houseRuleIds.includes(rule.id) ? "; it stays switched on for the matches that do" : ""}.`;
  return <>
    <div className="play-step-settings">
      <div className="play-step-settings__tabs">
        <SettingsTabs key={mode} tabs={[
        ...(!bossMode ? [{ id: "opponent", label: "Opponent", content: <>
          <h3 className="play-panel-title">Who sits across the mat</h3>
          <ChoiceCards label="Opponent difficulty" value={shown.difficulty} onChange={(value) => onSettings({ ...settings, ...pickDifficulty(value as Difficulty) })} options={difficultyOptions} />
        </> }] : []),
        { id: "table", label: "Table", content: <TableRulesPanel settings={settings} onSettings={onSettings} edition={edition} sessionMode={sessionMode} fighterId={fighterId} basicOn={basicOn} /> },
        { id: "house", label: "House rules", badge: activeHouseRuleIds.length, content: <>
          <h3 className="play-panel-title">Optional house rules</h3>
          <p className="play-field-hint">Only variants the engine can enforce for every fighter appear here. Each one is in full in the Field Manual, with <button type="button" className="text-link" onClick={() => navigate({ page: "manual", tab: "house" })}>every house rule</button>.</p>
          <TermChips ids={["durability", "care-package"]} />
          <div className="play-switch-list">{QUICK_DUEL_HOUSE_RULES.map((rule) => { const fits = houseRuleFitsEdition(rule, edition); const summary = rule.summary || rule.rule; return <Switch key={rule.id} label={rule.name} badge={rule.assist ? "Assist" : undefined} description={fits ? summary : `${summary} ${onlyIn(rule)}`} checked={fits && settings.houseRuleIds.includes(rule.id)} disabled={!fits} onChange={() => toggleHouseRule(rule.id)} />; })}</div>
        </> },
        { id: "about", label: "About", content: <>
          <h3 className="play-panel-title">{selectedMode.title}</h3>
          <p className="play-about">{about}</p>
          {bossMode && <BossStages />}
          <div className="play-format__facts"><span>{selectedMode.players}</span><span>{selectedMode.fighters}</span><span>{selectedMode.win}</span></div>
          <button type="button" className="text-link" onClick={onRules}>Read the full rules →</button>
        </> },
      ]} />
      </div>
      <aside className="play-step-settings__card" aria-label="Your fight card">
        <div className="play-format">
          <div className="play-format__facts"><span><b>{selectedMode.title}</b></span><span>{selectedMode.players}</span><span>{selectedMode.win}</span></div>
          {opponents && <label className="play-inline-select"><span>Opponents</span><select value={opponents.value} onChange={(event) => opponents.onChange(Number(event.target.value))}>{[2, 3, 4, 5].map((count) => <option value={count} key={count}>{count} opponents · {count + 1} fighters</option>)}</select></label>}
        </div>
        <SetupPayroll mode={mode} difficulty={shown.difficulty} win={sessionMode === "quick-duel" ? quickDuelWin(fighterId, shown.difficulty) : null} />
        <button type="button" className="button ghost" onClick={onReset}>Reset match rules</button>
        <small className="play-field-hint">Resets opponent difficulty, table rules, and house rules.</small>
        <button type="button" className="button primary field-test-launch play-launch" disabled={launchDisabled} onClick={onLaunch}>{startLabel} <span aria-hidden="true">→</span></button>
      </aside>
    </div>
  </>;
}
