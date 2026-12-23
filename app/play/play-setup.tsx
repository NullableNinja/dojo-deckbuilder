// #play: the Play page's setup and the routing to the shared-engine mats (the long note below says which).
import { Suspense, useEffect, useRef, useState } from "react";
import { lazyWithRetry } from "../shell/lazy-with-retry";
import { MODE_META, type ModeMeta } from "./mode-card";
import { ModeBoard, ReadyBar, SetupStep, plainModeName, type FormatCard } from "./play-stepper";
import { parseRoute, replaceRoute, subscribeToRoute, type SiteRoute } from "../shell/routing";
import { saveStorage } from "../platform/save-store.ts";
const QuickDuelMat = lazyWithRetry(() => import("../mat/match-table.tsx"));
const FriendMat = lazyWithRetry(() => import("./friend-table.tsx"));
const KataMat = lazyWithRetry(() => import("../learn/kata-mat.tsx"));
import cardsJson from "../data/cards.json";
import gameDefinitionJson from "../data/game-definition.json";
import { clearLaunch, LAUNCH_EVENT, peekLaunch, takeDroppedLaunch, takeLaunch } from "./launch-queue";
import { resumedRematch } from "./rematch-start";
import { duelSlotOccupied, storedDuelToResume } from "../mat/saved-match";
import { MatchNotice } from "./retired-match-notice";
import { markMatOnScreen, matWasOnScreen, playOpening } from "./play-opening";
import { SavedMatchRow } from "./saved-match-row";
import { confirmSavedMatchReplacement } from "../today/event-handoff";
import { OneBoutGate } from "../mat/live-bout-gate";
import { LIVE_RETURN_EVENT } from "../mat/auto-finished";
import type { QuickDuelStart } from "../mat/match-table";
import type { SavedSession } from "../mat/engine-session";
import { QUICK_DUEL_HOUSE_RULES, houseRulesForEdition, sanitizeQuickDuelHouseRuleIds } from "./house-rules";
import { GAME_MODES as CANONICAL_GAME_MODES } from "../cards/canonical-presentation";
import { readUserPreferences } from "../platform/user-preferences";
import { economy, playableBosses, playableCharacters } from "../career/career";
import { useCareer } from "../career/use-career";
import { FirstMatchOffer } from "../learn/tour/guided-tours";
import { quickDuelWinLine } from "../result/win-pay";
import { PlayPhone } from "./play-phone";
import { useMediaQuery } from "../ui/use-media-query";
import { BossRunBrief, TeamPressureNote } from "./boss-run-brief";
import { useModeAccess } from "./mode-gate";
import { SavedTeams } from "./play-setup-parts";
import { FighterStep } from "./play-setup-fighter-step";
import { RulesStep } from "./play-setup-rules-step";
import { BossSeriesTabs, type BossTab } from "./play-setup-series";
import { V3_LIVE } from "./boss-rules-switch";
import { launchLoadFailed } from "../result/match-tables";
import { usePlaySpecials } from "./play-setup-specials";
import { CollectionMode } from "./collection-mode";
import { DEFAULT_SETTINGS, DIFFICULTIES, type HouseSettings, type MotionMode } from "./play-setup-settings";
import { isPlayFormat } from "./play-formats";
import { loadExperimentSettings, visualOn } from "./experiment-settings";
import { withEdition, type Edition } from "./editions";
import { useMatchEdition } from "../result/match-edition";
import { editionForMode } from "./edition-policy";
import { currentForgeFive, withForgeFiveOnMat } from "../forge/forge-five";
import { withUpgradesOnMat } from "../forge/workshop-table";
import { currentUpgrades } from "../forge/workshop-store";
import { leaveHotseatMat, resumeHotseatOnMat } from "./hotseat-save.ts";
import { basicTableApplies, basicTableDifficulty, newcomerLaunch, newcomerProgress, withBasicTable } from "./basic-table.ts";
import { tableNote } from "./basic-table-note.tsx";
import { rematchLaunch } from "../mat/rematch-launch.ts";

import { saveKey } from "../platform/save-manifest.ts";
/**
 * THE PLAY PAGE
 *
 * Play's setup (pick a game, a fighter, the rules) and the routing to the shared-engine mats: the Quick Duel / Tag
 * Team / Free-for-All / Boss mat (app/mat/match-table.tsx), a friend's duel (app/play/friend-table.tsx) and a Kata
 * problem (app/learn/kata-mat.tsx). Every match deals the Second Printing on the shared engine (engine/); no rules live here.
 */

type CardEntry = {
  id: string;
  name: string;
  cardType: string;
  subtype: string;
  category?: string | null;
  catalogId: string;
  catalogOrder: number;
  deck: string;
  lineage?: string | null;
  availability?: string | null;
  fpCost?: string | number | null;
  chiCost?: string | number | null;
  focusValue?: string | number | null;
  zone?: string | null;
  timing?: string | null;
  rulesText?: string | null;
  flavorText?: string | null;
  tags: string[];
  buildPaths: string[];
  stats: Record<string, string | number>;
  image?: string | null;
  sourceSheet: string;
  sourceRulesVersion?: string | null;
  details: Record<string, string | number>;
};

type GameModeId = (typeof CANONICAL_GAME_MODES)[number]["id"];

const cards = (cardsJson as unknown as { cards: CardEntry[] }).cards;
const byId = new Map(cards.map((card) => [card.id, card]));
const gameDefinition = gameDefinitionJson as unknown as { rulesRevision: string; starterDeck: { catalogId: string; copies: number }[]; tableOptions?: { id: string; description: string }[] };
const activeRulesRevision = gameDefinition.rulesRevision;
const characters = cards.filter((card) => card.cardType === "Character");
const catalogIds = new Set(cards.map((card) => card.catalogId));
const starterDeckSize = gameDefinition.starterDeck.reduce((size, { catalogId, copies }) => size + (catalogIds.has(catalogId) ? copies : 0), 0);
const GAME_MODE_META = MODE_META as Record<GameModeId, ModeMeta>;

function shuffle<T>(items: T[]) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const next = Math.floor(Math.random() * (index + 1));
    [result[index], result[next]] = [result[next], result[index]];
  }
  return result;
}

function cardFor(id: string) { return byId.get(id); }

/** Boss Blitz's tab an address names: the Cases tab, or the player's own ladder. */
type LadderStart = { mode: "dojo-drama" | "tag-team" | "quick-duel"; fighterId: string; opponentId: string; team: string[]; opponentTeam: string[] };
/** Deals a start: a Boss Blitz ladder takes Bosses V3 when the switch is on, loading its rules (app/play/boss-rules.ts) only then. */
function withBossRules(start: LadderStart, deal: (start: LadderStart) => void) {
  if (start.mode !== "dojo-drama" || !V3_LIVE) { deal(start); return; }
  void import("./boss-rules").then(({ ladderBossRules }) => deal({ ...start, ...ladderBossRules() }), launchLoadFailed);
}

/** The Boss Blitz tab a route names; the Preview tab is gone once Bosses V3 is live, so its old links land on the ladder. */
const playTabOf = (route: SiteRoute): BossTab => route.page === "playtest" && route.tab && !(route.tab === "preview" && V3_LIVE) ? route.tab : "ladder";
/** Play's address for a format and Boss Blitz tab (#play/boss-blitz/cases). */
const playRouteOf = (mode: string, tab: BossTab): SiteRoute => isPlayFormat(mode) ? { page: "playtest", format: mode, ...(mode === "boss-blitz" && tab !== "ladder" ? { tab } : {}) } : { page: "playtest" };

type SetupProps = { selectedId: string; setSelectedId: (id: string) => void; settings: HouseSettings; setSettings: (settings: HouseSettings) => void; begin: (options?: { fighterId?: string; mode?: GameModeId; team?: string[]; opponents?: number }) => void; mode: GameModeId; setMode: (mode: GameModeId) => void; bossTab: BossTab; setBossTab: (tab: BossTab) => void; goTo: (view: "rules" | "cards" | "quickstart") => void };

/** Play's setup: three steps (a game, a fighter or team, the rules) composed from app/play/play-setup-*.tsx. */
function SetupView({ selectedId, setSelectedId, settings, setSettings, begin, mode, setMode, bossTab, setBossTab, goTo }: SetupProps) {
  const [query, setQuery] = useState("");
  // My Collection offers only the player's unlocked Characters (computer opponents may field anyone).
  const career = useCareer();
  const cleared = playableCharacters(career);
  const roster = cleared ? characters.filter((character) => cleared.has(character.catalogId)) : characters;
  const clearedBosses = playableBosses(career);
  const selected = roster.find((character) => character.id === selectedId) ?? roster[0] ?? characters[0];
  const filteredCharacters = roster.filter((character) => `${character.name} ${character.rulesText ?? ""} ${Object.values(character.stats).join(" ")}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  // Fighters not unlocked yet: shown as silhouettes with how to earn them, never their name or power.
  const unlockHint = (catalogId: string) => { const source = economy.unlockSource(catalogId); return source.kind === "level" ? `Unlocks at Clearance Level ${source.level}` : source.kind === "series" ? `Complete the ${source.seriesName} series` : "Unlocks through the Collection"; };
  const mystery = cleared && !query.trim() ? characters.filter((character) => !cleared.has(character.catalogId)).map((character) => ({ character, hint: unlockHint(character.catalogId), level: (() => { const source = economy.unlockSource(character.catalogId); return source.kind === "level" ? source.level : 99; })() })).sort((a, b) => a.level - b.level || a.character.name.localeCompare(b.character.name)) : [];
  const randomize = () => {
    const choices = filteredCharacters.filter((character) => character.id !== selectedId);
    const next = choices[Math.floor(Math.random() * choices.length)] ?? filteredCharacters[0] ?? roster[0];
    setSelectedId(next.id);
  };
  const bossMode = mode === "boss-blitz";
  const clashMode = mode === "standard-clash";
  const [opponents, setOpponents] = useState(3);
  const tagMode = mode === "tag-team" || bossMode;
  const [team, setTeam] = useState<string[]>([]);
  const chooseCharacter = (id: string) => {
    setSelectedId(id);
    if (tagMode) setTeam((current) => current.includes(id) ? current.filter((entry) => entry !== id) : current.length < 3 ? [...current, id] : current);
  };
  const randomTeam = () => { const pool = shuffle(roster.map((character) => character.id)).slice(0, 3); setTeam(pool); setSelectedId(pool[0]); };
  // A locked fighter (the default pick, or one chosen in Open Dojo) never starts a My Collection match.
  useEffect(() => {
    if (!cleared) return;
    const allowed = new Set(roster.map((character) => character.id));
    if (!allowed.has(selectedId)) setSelectedId(roster[0].id);
    setTeam((current) => current.some((id) => !allowed.has(id)) ? current.filter((id) => allowed.has(id)) : current);
  }, [career]); // eslint-disable-line react-hooks/exhaustive-deps
  const makeStarter = (id: string) => setTeam((current) => [id, ...current.filter((entry) => entry !== id)]);
  const moveTeamMember = (index: number, step: -1 | 1) => {
    const next = index + step;
    if (next < 0 || next >= team.length) return;
    const roster = [...team];
    [roster[index], roster[next]] = [roster[next], roster[index]];
    setTeam(roster);
    setSelectedId(roster[0]);
  };
  // Switching to a team format keeps the fighter you had as the team's first pick, rather than starting from nobody.
  const chooseMode = (id: string) => {
    setMode(id as GameModeId);
    if ((id === "tag-team" || id === "boss-blitz") && !tagMode) setTeam((current) => current.length ? current : [selectedId]);
  };
  const phone = useMediaQuery("(max-width: 760px), (max-height: 520px) and (pointer: coarse), (max-width: 1100px) and (orientation: portrait) and (pointer: coarse)");
  const isPicked = (id: string) => tagMode ? team.includes(id) : selectedId === id;
  const selectedMode = CANONICAL_GAME_MODES.find((entry) => entry.id === mode) ?? CANONICAL_GAME_MODES[0];
  const [step, setStep] = useState<1 | 2 | 3>(() => bossMode && bossTab !== "ladder" ? 2 : 1);
  // An address naming a Boss Blitz tab opens its panel on the desktop stepper.
  useEffect(() => { if (bossMode && bossTab !== "ladder") setStep(2); }, [bossMode, bossTab]);
  // The printing this format deals (app/play/edition-policy.ts).
  const sessionMode = mode === "boss-blitz" ? "dojo-drama" : mode;
  const edition = editionForMode(useMatchEdition("play"), sessionMode);
  const roll = tagMode ? randomTeam : randomize;
  const bossSeries = bossMode && bossTab !== "ladder";
  // Shortcut parity with the visible dice, including the phone fighter picker.
  useEffect(() => {
    if ((!phone && step !== 2) || bossSeries) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.defaultPrevented || event.key.toLowerCase() !== "r" || event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      const dialog = target?.closest("dialog");
      if (dialog && !dialog.querySelector(".play-fighter-sheet")) return;
      event.preventDefault();
      roll();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const allowed = new Set(roster.map((character) => character.id));
  const activeHouseRuleIds = houseRulesForEdition(settings.houseRuleIds, edition);
  const houseNames = QUICK_DUEL_HOUSE_RULES.filter((rule) => activeHouseRuleIds.includes(rule.id)).map((rule) => rule.name);
  const resetSettings = () => setSettings({ ...DEFAULT_SETTINGS, guided: settings.guided, motion: settings.motion });
  const formatBrief = clashMode ? <>A free-for-all for {opponents + 1} fighters: you and {opponents} computer opponents, each with one Character and the same starter deck. Attack anyone; they will attack you and each other. Win by being the last fighter standing or by certifying Black Belt.</> : bossMode ? <>Your three-fighter team climbs a Boss ladder. Bosses reveal Arsenal cards until they attack your active fighter. Techniques resolve immediately and Defenses become Boss Guard. Lose all three fighters and the ladder ends.{clearedBosses ? ` Bosses are drawn from the ${clearedBosses.size} Boss Profiles cleared in My Collection.` : ""}</> : tagMode ? <>Three fighters each, one on the mat at a time. Tag once during Initiate before equipping; Equipment and injuries stay with each fighter. A knockout sends in your next fighter; lose all three and the file closes. Reach Black Belt to win outright.</> : <>One fighter. One tactical opponent. A complete {starterDeckSize}-card curriculum, persistent Market, Locations, Reversals, Combos, and Belt progression.</>;
  // One name for the one action, on the phone ticket, the rules step and the ready bar (design study W1-08).
  const startLabel = tagMode && team.length !== 3 ? `Pick ${3 - team.length} more fighter${3 - team.length === 1 ? "" : "s"}` : clashMode ? "Enter Free-for-All" : bossMode ? "Enter Boss room" : tagMode ? "Start tag match" : "Start duel";
  const launch = () => clashMode ? begin({ mode: "standard-clash", fighterId: selectedId, opponents }) : tagMode ? begin({ mode: bossMode ? "boss-blitz" : "tag-team", team }) : begin();
  const formats: FormatCard[] = CANONICAL_GAME_MODES.map((entry) => ({ id: entry.id, number: GAME_MODE_META[entry.id as GameModeId]?.number ?? "", title: entry.title, players: entry.players, fighters: entry.fighters, hook: GAME_MODE_META[entry.id as GameModeId]?.hook ?? "", tone: GAME_MODE_META[entry.id as GameModeId]?.tone }));
  const specials = usePlaySpecials();
  const fighterSummary = tagMode ? (team.length ? `${team.map((id) => cardFor(id)?.name ?? "").join(", ")}${team.length < 3 ? ` (${team.length} of 3)` : ""}` : "Pick three") : selected.name;
  // Newcomers never need Step 3: until something changes it reads "Standard rules", and then names only what changed.
  const basicOn = basicTableApplies({ mode, settings, progress: newcomerProgress() }), changed = [
    basicOn && "Basic table", !basicOn && !settings.tempo && "Tempo off", !basicOn && !settings.locations && "Locations off", !settings.balancedMarket && "Random Market",
    ...houseNames, !settings.guided && "Coach off", settings.motion !== "full" && (settings.motion === "reduced" ? "Reduced motion" : "Motion off"),
  ].filter(Boolean) as string[];
  const difficulty = bossMode ? null : DIFFICULTIES[basicTableDifficulty(settings, basicOn)].label;
  // What a win pays, before the fight, in the result's own numbers: Quick Duel, where most players start.
  const winLine = mode === "quick-duel" ? quickDuelWinLine(selectedId, basicTableDifficulty(settings, basicOn)) : null;
  const desktopChanges = !difficulty || basicTableDifficulty(settings, basicOn) === "certified" ? changed : [`${difficulty} opponent`, ...changed];
  const settingsSummary = desktopChanges.length ? `Custom: ${desktopChanges.join(" · ")}` : "Standard rules · Coach on";
  const modeName = plainModeName(mode, selectedMode.title);
  // The printing is never named here: there is only one to deal.
  const readySummary = `${modeName} · ${fighterSummary}`;
  const teamNote = bossMode ? <TeamPressureNote fighters={team.map((id) => cardFor(id) as never)} /> : null;
  const loadTeam = (fighters: string[]) => { setTeam(fighters); setSelectedId(fighters[0]); };
  const savedTeams = tagMode ? <SavedTeams team={team} fighterById={(id) => cardFor(id) as never} available={(id) => allowed.has(id)} onLoad={loadTeam} /> : null;
  const fighterStep = <FighterStep formatTitle={selectedMode.title} tagMode={tagMode} team={team} selected={selected as never} fighters={filteredCharacters as never} mystery={mystery as never}
    hiddenCount={cleared ? characters.length - roster.length : null} query={query} onQuery={setQuery} onRoll={roll} motion={settings.motion}
    isPicked={isPicked} onPick={chooseCharacter} onStarter={(id) => { makeStarter(id); setSelectedId(id); }} fighterById={(id) => cardFor(id) as never} savedTeams={savedTeams} onNext={() => setStep(3)} />;
  const opponentCount = clashMode ? { value: opponents, onChange: setOpponents } : null;
  const settingsPanel = <RulesStep mode={mode} sessionMode={sessionMode} edition={edition} fighterId={selected.catalogId} format={selectedMode} about={formatBrief}
    settings={settings} onSettings={setSettings} onReset={resetSettings} onRules={() => goTo("rules")}
    opponents={phone ? null : opponentCount} startLabel={startLabel} launchDisabled={tagMode && team.length !== 3} onLaunch={launch} />;
  const previewOpen = bossMode && bossTab === "preview";
  // Phones get one screen: the match as a ticket, each choice a sheet away (app/play/play-phone.tsx). Wider screens keep the desk.
  // Both ask a new player "First match?" once (app/learn/tour/guided-tours.tsx). Boss Blitz's Cases tab replaces the ticket.
  if (phone) {
    const ticket = <PlayPhone formats={formats} mode={mode} onMode={chooseMode} specials={specials}
      fighters={filteredCharacters as never} roster={roster as never} mysteryCount={mystery.length} nextUnlock={mystery[0]?.hint.replace(/^Unlocks at /, "") ?? null} selected={selected as never} tagMode={tagMode} team={team} isPicked={isPicked} onPick={chooseCharacter} onRoll={roll} onMove={moveTeamMember}
      fighterById={(id) => cardFor(id) as never} query={query} onQuery={setQuery} savedTeams={savedTeams} notes={null}
      matchBrief={bossMode ? <BossRunBrief style="random" /> : winLine ? <p className="play-phone-win-pay">{winLine}</p> : undefined} launchNote={teamNote}
      rulesChanged={changed} difficulty={bossMode ? null : basicTableDifficulty(settings, basicOn)}
      opponents={opponentCount} settingsPanel={settingsPanel} startLabel={startLabel} disabled={tagMode && team.length !== 3} onLaunch={launch} motion={settings.motion} />;
    return <><FirstMatchOffer /><SavedMatchRow />{bossMode ? <BossSeriesTabs tab={bossTab} onTab={setBossTab} phone>{ticket}</BossSeriesTabs> : ticket}</>;
  }
  return <main className="playtest-shell playtest-shell--setup shell play-desk play-desk--steps">
    <FirstMatchOffer />
    <SavedMatchRow />
    <header className="play-desk__bar">
      <div className="play-desk__title"><span className="play-label">Play · {characters.length} fighters on file</span><h1>Choose your fight</h1><p className="play-desk__lede">Pick a game, pick a fighter, and go. The rules are already set.</p></div>
      {!bossSeries && <CollectionMode />}
    </header>
    <SetupStep id="play-step-mode" number={1} title="Pick a game" summary={modeName} open={step === 1} onOpen={() => setStep(1)}>
      <ModeBoard formats={formats} value={mode} onChoose={(id) => { chooseMode(id); setStep(2); }} specials={specials} />
    </SetupStep>
    <SetupStep id="play-step-fighter" number={2} title={previewOpen ? "Try the new Bosses" : bossSeries ? "Pick a case" : tagMode ? "Pick your team" : "Pick your fighter"} summary={previewOpen ? "Boss preview" : bossSeries ? "Cases" : fighterSummary} open={step === 2} onOpen={() => setStep(2)}>
      {bossMode ? <BossSeriesTabs tab={bossTab} onTab={setBossTab}>{fighterStep}</BossSeriesTabs> : fighterStep}
    </SetupStep>
    {!bossSeries && <SetupStep id="play-step-settings" number={3} title="Rules & difficulty" optional summary={settingsSummary} open={step === 3} onOpen={() => setStep(3)}>
      <p className="play-step-settings__lede">Optional. Everything is set to the standard rules; change only what you want.</p>
      {settingsPanel}
    </SetupStep>}
    {!bossSeries && <ReadyBar summary={readySummary} label={startLabel} disabled={tagMode && team.length !== 3} onLaunch={launch} note={winLine} teamNote={teamNote} />}
    <footer className="play-desk__foot"><span>Progress saves on this device.</span><button type="button" className="text-link" onClick={() => goTo("rules")}>Check the rules →</button></footer>
  </main>;
}

const resumeAskedBy = (route: SiteRoute) => route.page === "playtest" && route.resume === true;

export default function PlaytestView({ goTo }: { goTo: (view: "rules" | "cards" | "quickstart") => void }) {
  // The edition policy decides the table's printing (app/result/match-edition.ts).
  const edition = useMatchEdition("play");
  const modeAccess = useModeAccess();
  const [selectedId, setSelectedId] = useState(() => characters.find((card) => card.name === "Sensei Ducktape")?.id ?? characters[0].id);
  const [agentName] = useState(() => {
    const name = readUserPreferences().displayName;
    return name === "Paper-Fu Agent" ? "Field Agent" : name;
  });
  // The address can name the format (#play/tag-team) and Boss Blitz's Cases tab (#play/boss-blitz/cases); it wins over
  // the format remembered on this device.
  const [mode, setMode] = useState<GameModeId>(() => {
    const route = parseRoute(window.location.hash);
    if (route.page === "playtest" && route.format && CANONICAL_GAME_MODES.some((entry) => entry.id === route.format)) return route.format as GameModeId;
    let saved: string | null = null;
    try { saved = saveStorage.getItem(saveKey("ddb-selected-game-mode")); } catch { /* storage blocked: default mode */ }
    return isPlayFormat(saved) && modeAccess.forPlayCard(saved)?.open !== false ? saved : "quick-duel";
  });
  const [settings, setSettings] = useState<HouseSettings>(() => {
    try {
      const saved = JSON.parse(saveStorage.getItem(saveKey("ddb-field-settings")) ?? "null") as Partial<HouseSettings> | null;
      const storedMotion = saveStorage.getItem(saveKey("ddb-vfx-mode"));
      const motion = saved?.motion ?? (storedMotion === "reduced" || storedMotion === "off" ? storedMotion : "full");
      return { tempo: saved?.tempo ?? true, locations: saved?.locations ?? true, guided: saved?.guided ?? true, balancedMarket: saved?.balancedMarket ?? true, difficulty: saved?.difficulty && DIFFICULTIES[saved.difficulty] ? saved.difficulty : "certified", motion, houseRuleIds: sanitizeQuickDuelHouseRuleIds(saved?.houseRuleIds), basicTable: saved?.basicTable ?? true, difficultyPicked: saved?.difficultyPicked === true };
    } catch { return DEFAULT_SETTINGS; }
  });
  // The personal Reduce motion setting (Settings) caps the mat's own Combat motion: "full" plays as "reduced" (no idle
  // bobbing, HP shimmer or shake) while it is on; a mat set to "off" stays off.
  const matMotion: MotionMode = settings.motion === "full" && readUserPreferences().reducedMotion ? "reduced" : settings.motion;
  const [droppedLaunch, setDroppedLaunch] = useState(false);
  const [engineDuel, setEngineDuel] = useState<{ start: QuickDuelStart; key: number } | null>(() => {
    // A special match queued by another page (the Daily Bout, Orientation Day, a puzzle, a Case File) starts first.
    const launch = peekLaunch();
    if (launch) return { start: launch, key: Date.now() };
    const friendly = resumeHotseatOnMat();
    if (friendly) return { start: friendly, key: Date.now() };
    // A kept match reopens only when asked for or reloaded on the mat; PLAY itself opens the game choice
    // (app/play/play-opening.ts). A duel playing in the live bout pop-up stays there (docs/auto-battle-reel-plan.md §3.6).
    const opening = playOpening({ launch: false, hotseat: false, kept: storedDuelToResume(), resumeAsked: resumeAskedBy(parseRoute(window.location.hash)), matWasOnScreen: matWasOnScreen() });
    return opening === "resume" ? { start: "resume", key: 0 } : null;
  });
  // A launch queued while #play is already open (a "next bout" button on a result) starts at once.
  useEffect(() => {
    clearLaunch(); // the initializer only peeked, so a second StrictMode run still found it
    if (takeDroppedLaunch()) setDroppedLaunch(true);
    const onLaunch = () => { const launch = takeLaunch(); if (launch) setEngineDuel({ start: launch, key: Date.now() }); else if (takeDroppedLaunch()) setDroppedLaunch(true); };
    // The live bout pop-up handed its bout back while Play's setup was open (docs/auto-battle-reel-plan.md §3.4).
    const onReturn = () => { if (storedDuelToResume()) setEngineDuel({ start: "resume", key: Date.now() }); };
    window.addEventListener(LAUNCH_EVENT, onLaunch);
    window.addEventListener(LIVE_RETURN_EVENT, onReturn);
    return () => { window.removeEventListener(LAUNCH_EVENT, onLaunch); window.removeEventListener(LIVE_RETURN_EVENT, onReturn); };
  }, []);
  useEffect(() => {
    if (!engineDuel || engineDuel.start === "resume" || engineDuel.start.friends?.kind !== "hotseat") leaveHotseatMat();
  }, [engineDuel]);
  useEffect(() => { markMatOnScreen(Boolean(engineDuel)); }, [engineDuel]);
  useEffect(() => () => markMatOnScreen(false), []);
  useEffect(() => {
    try {
      saveStorage.setItem(saveKey("ddb-field-settings"), JSON.stringify(settings));
      saveStorage.setItem(saveKey("ddb-vfx-mode"), settings.motion);
    } catch { /* storage blocked or full: settings last this visit */ }
  }, [settings]);
  useEffect(() => {
    try { saveStorage.setItem(saveKey("ddb-selected-game-mode"), mode); } catch { /* storage blocked: the mode lasts this visit */ }
  }, [mode]);
  const [bossTab, setBossTab] = useState<BossTab>(() => playTabOf(parseRoute(window.location.hash)));
  // The address follows the format and tab being set up (replace: picking a format is not a page for Back), so the top
  // bar names it; an address that changes while Play is open (a link to #cases, Back) moves the setup to it.
  // Only while the address is still Play's: a page reached before this effect ran is never pulled back to #play.
  useEffect(() => { if (parseRoute(window.location.hash).page === "playtest") replaceRoute(playRouteOf(mode, bossTab)); }, [mode, bossTab]);
  useEffect(() => subscribeToRoute((route) => {
    if (route.page !== "playtest") return;
    // A resume link followed while Play's setup is open (the Desk's "Pick up where you left off").
    if (route.resume) { if (storedDuelToResume()) setEngineDuel({ start: "resume", key: Date.now() }); replaceRoute(playRouteOf(modeRef.current, tabRef.current)); return; }
    if (!route.format) { replaceRoute(playRouteOf(modeRef.current, tabRef.current)); return; }
    if (CANONICAL_GAME_MODES.some((entry) => entry.id === route.format)) setMode(route.format as GameModeId);
    setBossTab(playTabOf(route));
  }), []);
  const modeRef = useRef(mode); modeRef.current = mode;
  const tabRef = useRef(bossTab); tabRef.current = bossTab;

  const duelSerial = useRef(0);
  const canStartNewMatch = () => !duelSlotOccupied() || confirmSavedMatchReplacement("Start a new bout");
  const begin = (options: { fighterId?: string; mode?: GameModeId; team?: string[]; opponents?: number } = {}) => {
    if (!canStartNewMatch()) return;
    const key = ++duelSerial.current;
    const fighterId = options.fighterId ?? selectedId;
    const team = (options.team?.length === 3 ? options.team : [fighterId]).map((id) => cardFor(id)?.catalogId ?? id);
    const opponents = shuffle(characters.filter((card) => !team.includes(card.catalogId))).map((card) => card.catalogId);
    // The Free-for-All (2 to 5 computer opponents) plays on the full mat, with a ring of opponents and a target picker.
    if (options.mode === "standard-clash") { setEngineDuel({ start: { mode: "standard-clash", fighterId: team[0], opponentId: opponents[0], opponents: opponents.slice(0, Math.max(2, Math.min(5, options.opponents ?? 3))) }, key }); return; }
    const engineMode = options.mode === "tag-team" ? "tag-team" : options.mode === "boss-blitz" ? "dojo-drama" : "quick-duel";
    withBossRules({ mode: engineMode, fighterId: team[0], opponentId: opponents[0], team, opponentTeam: opponents.slice(0, 3), ...newcomerLaunch(engineMode, settings) }, (start) => setEngineDuel({ start, key }));
  };

  const duelTable = (printing: Edition) => withEdition({ tempo: settings.tempo, locations: settings.locations, balancedMarket: settings.balancedMarket, houseRules: houseRulesForEdition(settings.houseRuleIds, printing) }, printing);
  /** The table a new match on the mat starts from. The player's own match adds their Forge Five to the Market and their
   * upgrades to their seat; an event (the Daily Bout, Orientation Day, the Fundamentals, a puzzle) never does, and a
   * resumed match keeps its own table. */
  const matTable = (start: QuickDuelStart) => {
    const mode = start === "resume" ? "quick-duel" : start.mode ?? "quick-duel";
    const table = duelTable(editionForMode(edition, mode));
    return withBasicTable(withUpgradesOnMat(withForgeFiveOnMat(table, start, currentForgeFive()), start, currentUpgrades()), start);
  };
  /** One bout at a time: the bout taken over from the pop-up opens on the mat instead (app/mat/live-bout-gate.tsx). */
  const resumeDuel = () => setEngineDuel({ start: "resume", key: Date.now() });
  const rematch = (start: QuickDuelStart, saved: SavedSession) => {
    if (start === "resume") { const next = resumedRematch(saved); if (!("launch" in next)) begin({ ...next.begin, mode: next.begin.mode as GameModeId }); else if (canStartNewMatch()) setEngineDuel({ start: next.launch, key: Date.now() }); }
    else if (start.event) {
      if (canStartNewMatch()) setEngineDuel({ start: rematchLaunch(start), key: Date.now() });
    } else {
      begin({ mode: start.mode === "dojo-drama" ? "boss-blitz" : start.mode ?? "quick-duel", fighterId: start.fighterId, team: start.team, opponents: start.opponents?.length });
    }
  };
  if (engineDuel && engineDuel.start !== "resume" && engineDuel.start.event?.kind === "kata" && engineDuel.start.event.id) return <OneBoutGate asks onTakeOver={resumeDuel} onBack={() => setEngineDuel(null)}><Suspense fallback={<section className="mat-loading paper-stack" aria-live="polite">Setting up the mat…</section>}><KataMat key={engineDuel.key} problemId={engineDuel.start.event.id} from={engineDuel.start.event.from} guided={settings.guided} motion={matMotion} /></Suspense></OneBoutGate>;
  if (engineDuel && engineDuel.start !== "resume" && engineDuel.start.friends && engineDuel.start.restore) return <OneBoutGate asks onTakeOver={resumeDuel} onBack={() => setEngineDuel(null)}><Suspense fallback={<section className="mat-loading paper-stack" aria-live="polite">Setting up the mat…</section>}><FriendMat key={engineDuel.key} saved={engineDuel.start.restore} meta={engineDuel.start.friends} viewSeat={engineDuel.start.viewSeat ?? 0} hotseatExpectedId={engineDuel.start.hotseatExpectedId} startKey={engineDuel.key} guided={settings.guided} motion={matMotion} sprites={visualOn(loadExperimentSettings(), "fighter-sprites") ? {} : undefined} /></Suspense></OneBoutGate>;
  // A queued match this build couldn't read: the can't-be-read notice, with Back to setup (never a silent setup screen).
  if (droppedLaunch) return <main className="page-shell shell retired-match-page"><MatchNotice kind="unreadable" actions={[{ label: "Back", onClick: () => setDroppedLaunch(false) }]} /></main>;
  if (engineDuel) return <Suspense fallback={<section className="mat-loading paper-stack" aria-live="polite">Setting up the mat…</section>}><QuickDuelMat key={engineDuel.key} start={engineDuel.start} startKey={engineDuel.key} rulesVersion={activeRulesRevision} difficulty={settings.difficulty} table={matTable(engineDuel.start)} agentName={agentName} guided={settings.guided} motion={matMotion} sprites={visualOn(loadExperimentSettings(), "fighter-sprites") ? {} : undefined} onExit={() => setEngineDuel(null)} onRematch={(saved) => rematch(engineDuel.start, saved)} briefing={tableNote(engineDuel.start)} /></Suspense>;
  return <SetupView selectedId={selectedId} setSelectedId={setSelectedId} settings={settings} setSettings={setSettings} begin={begin} mode={mode} setMode={setMode} bossTab={bossTab} setBossTab={setBossTab} goTo={goTo} />;
}
