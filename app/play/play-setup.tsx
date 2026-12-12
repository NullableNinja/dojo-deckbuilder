import { boardFor, completedOn } from "../today/job-board";
import { awayFighters, backIn } from "../today/job-dispatch";
import { Suspense, useEffect, useRef, useState } from "react";
import { lazyWithRetry } from "../shell/lazy-with-retry";
import { MODE_META, type ModeMeta } from "./mode-card";
import { ModeBoard, ReadyBar, SetupStep, plainModeName, type FormatCard, type SpecialCard } from "./play-stepper";
import { launchDailyBout } from "../today/daily-launch";
import { navigate } from "../shell/routing";
import { Term } from "../ui/term";
import { saveStorage } from "../platform/save-store.ts";
const QuickDuelMat = lazyWithRetry(() => import("../mat/match-table.tsx"));
const FriendMat = lazyWithRetry(() => import("./friend-table.tsx"));
const KataMat = lazyWithRetry(() => import("../learn/kata-mat.tsx"));
import cardsJson from "../data/cards.json";
import gameDefinitionJson from "../data/game-definition.json";
import { clearLaunch, LAUNCH_EVENT, peekLaunch, takeLaunch } from "./launch-queue";
import { storedDuelToResume } from "../mat/saved-match";
import { OneBoutGate } from "../mat/live-bout-gate";
import { LIVE_RETURN_EVENT } from "../mat/auto-finished";
import type { QuickDuelStart } from "../mat/match-table";
import { QUICK_DUEL_HOUSE_RULES, houseRuleFitsEdition, houseRulesForEdition, sanitizeQuickDuelHouseRuleIds } from "./house-rules";
import { GAME_MODES as CANONICAL_GAME_MODES } from "../cards/canonical-presentation";
import { readUserPreferences } from "../platform/user-preferences";
import { economy, playableBosses, playableCharacters } from "../career/career";
import { useCareer } from "../career/use-career";
import { SetupPayroll } from "../career/career-ui";
import { FirstMatchOffer } from "../learn/tour/guided-tours";
import { CharacterCard, type CharacterCardData } from "../cards/character-card";
import { PlayPhone } from "./play-phone";
import { useMediaQuery } from "../ui/use-media-query";
import { ChoiceCards, FighterTile, MysteryTile, RandomButton, SavedTeams, Segmented, SettingsTabs, SignatureAbility, Switch, fighterArt } from "./play-setup-parts";
import { loadExperimentSettings, saveExperimentSettings, visualOn } from "./experiment-settings";
import { fieldTestPitch } from "../ladder/ladder-pitch";
import { fieldTestStatus } from "../ladder/ladder-status";
import { sagaRunLine, sagaStatus } from "../story/story-status";
import { attemptsLeft, readReview, REVIEW } from "../today/quarterly-review";
import { withEdition, type Edition } from "./editions";
import { useMatchEdition } from "../result/match-edition";
import { editionForMode } from "./edition-policy";
import { ForgeFiveRow, forgeBadge, forgeKicker } from "../forge/forge-five-row";
import { UpgradesRow } from "../forge/workshop-row";
import { currentForgeFive, forgeSlots, withForgeFiveOnMat } from "../forge/forge-five";
import { withUpgradesOnMat } from "../forge/workshop-table";
import { currentUpgrades } from "../forge/workshop-store";
import { useForgeBinder } from "../forge/forge-binder-store";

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

type Difficulty = "student" | "certified" | "master";
type MotionMode = "full" | "reduced" | "off";
type HouseSettings = { tempo: boolean; locations: boolean; guided: boolean; balancedMarket: boolean; difficulty: Difficulty; motion: MotionMode; houseRuleIds: string[] };
type GameModeId = (typeof CANONICAL_GAME_MODES)[number]["id"];

const DEFAULT_SETTINGS: HouseSettings = { tempo: true, locations: true, guided: true, balancedMarket: true, difficulty: "certified", motion: "full", houseRuleIds: [] };
const cards = (cardsJson as unknown as { cards: CardEntry[] }).cards;
const byId = new Map(cards.map((card) => [card.id, card]));
const gameDefinition = gameDefinitionJson as unknown as { rulesRevision: string; starterDeck: { catalogId: string; copies: number }[]; tableOptions?: { id: string; description: string }[] };
const activeRulesRevision = gameDefinition.rulesRevision;
const characters = cards.filter((card) => card.cardType === "Character");
const catalogIds = new Set(cards.map((card) => card.catalogId));
const starterDeckSize = gameDefinition.starterDeck.reduce((size, { catalogId, copies }) => size + (catalogIds.has(catalogId) ? copies : 0), 0);
const DIFFICULTIES: Record<Difficulty, { label: string; eyebrow: string; detail: string }> = {
  student: { label: "Student", eyebrow: "Learn the mat", detail: "A shorter duel with a less ruthless opponent." },
  certified: { label: "Certified", eyebrow: "Core test", detail: "The intended Quick Duel pressure with the complete hand economy." },
  master: { label: "Grandmaster", eyebrow: "Bad decision", detail: "More HP, sharper stats, and no sympathy from the clipboard." },
};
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

function SetupView({ selectedId, setSelectedId, settings, setSettings, begin, mode, setMode, goTo }: { selectedId: string; setSelectedId: (id: string) => void; settings: HouseSettings; setSettings: (settings: HouseSettings) => void; begin: (options?: { fighterId?: string; mode?: GameModeId; team?: string[]; opponents?: number }) => void; mode: GameModeId; setMode: (mode: GameModeId) => void; goTo: (view: "rules" | "cards" | "quickstart") => void }) {
  const [query, setQuery] = useState("");
  // My Collection offers only the player's unlocked Characters (computer opponents may field anyone).
  const career = useCareer();
  const cleared = playableCharacters(career);
  const unlocked = cleared ? characters.filter((character) => cleared.has(character.catalogId)) : characters;
  // Fighters out on a Job Board dispatch sit this one out (unless that would leave nobody to pick).
  const away = awayFighters();
  const available = unlocked.filter((character) => !away.has(character.catalogId));
  const roster = available.length ? available : unlocked;
  const awayNames = unlocked.filter((character) => away.has(character.catalogId)).map((character) => `${character.name.split(",")[0]} (${backIn(away.get(character.catalogId)!)})`);
  const clearedBosses = playableBosses(career);
  const selected = roster.find((character) => character.id === selectedId) ?? roster[0] ?? characters[0];
  const filteredCharacters = roster.filter((character) => `${character.name} ${character.rulesText ?? ""} ${Object.values(character.stats).join(" ")}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  // Fighters not unlocked yet: shown as silhouettes with how to earn them, never their name or power.
  const unlockHint = (catalogId: string) => { const source = economy.unlockSource(catalogId); return source.kind === "level" ? `Unlocks at Clearance Level ${source.level}` : source.kind === "series" ? `Complete the ${source.seriesName} series` : "Unlocks through the Collection"; };
  const mystery = cleared && !query.trim() ? characters.filter((character) => !cleared.has(character.catalogId)).map((character) => ({ character, hint: unlockHint(character.catalogId), level: (() => { const source = economy.unlockSource(character.catalogId); return source.kind === "level" ? source.level : 99; })() })).sort((a, b) => a.level - b.level || a.character.name.localeCompare(b.character.name)) : [];
  const [mysteryNote, setMysteryNote] = useState<string | null>(null);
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
    if (!cleared && !away.size) return;
    const allowed = new Set(roster.map((character) => character.id));
    if (!allowed.has(selectedId)) setSelectedId(roster[0].id);
    setTeam((current) => current.some((id) => !allowed.has(id)) ? current.filter((id) => allowed.has(id)) : current);
  }, [career, [...away.keys()].join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const makeStarter = (id: string) => setTeam((current) => [id, ...current.filter((entry) => entry !== id)]);
  // Switching to a team format keeps the fighter you had as the team's first pick, rather than starting from nobody.
  const chooseMode = (id: string) => {
    setMode(id as GameModeId);
    if ((id === "tag-team" || id === "boss-blitz") && !tagMode) setTeam((current) => current.length ? current : [selectedId]);
  };
  const phone = useMediaQuery("(max-width: 760px)");
  const isPicked = (id: string) => tagMode ? team.includes(id) : selectedId === id;
  const toggleHouseRule = (id: string) => setSettings({ ...settings, houseRuleIds: settings.houseRuleIds.includes(id) ? settings.houseRuleIds.filter((entry) => entry !== id) : [...settings.houseRuleIds, id] });
  const selectedMode = CANONICAL_GAME_MODES.find((entry) => entry.id === mode) ?? CANONICAL_GAME_MODES[0];
  const [step, setStep] = useState<1 | 2 | 3>(1);
  // The printing this format deals (app/play/edition-policy.ts).
  const sessionMode = mode === "boss-blitz" ? "dojo-drama" : mode;
  const edition = editionForMode(useMatchEdition("play"), sessionMode);
  const roll = tagMode ? randomTeam : randomize;
  // "R" rolls the dice, unless you are typing or a dialog is open.
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key.toLowerCase() !== "r" || event.metaKey || event.ctrlKey || event.altKey || event.repeat || step !== 2) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true'], dialog")) return;
      event.preventDefault();
      roll();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const allowed = new Set(roster.map((character) => character.id));
  // A house rule of another printing stays chosen on this device but does not apply to this table, so it is not counted.
  const activeHouseRuleIds = houseRulesForEdition(settings.houseRuleIds, edition);
  const houseNames = QUICK_DUEL_HOUSE_RULES.filter((rule) => activeHouseRuleIds.includes(rule.id)).map((rule) => rule.name);
  const onlyIn = (rule: { id: string; editions?: string[] }) => `This format's cards do not use this rule${settings.houseRuleIds.includes(rule.id) ? "; it stays switched on for the matches that do" : ""}.`;
  const resetSettings = () => { setSettings(DEFAULT_SETTINGS); saveExperimentSettings({ modules: [], exclude: [], visuals: [] }); };
  const tableDescription = (id: string) => (gameDefinition.tableOptions ?? []).find((option) => option.id === id)?.description.replace(/ Off:.*$/, "") ?? "";
  const formatBrief = clashMode ? <>A free-for-all for {opponents + 1} fighters: you and {opponents} computer opponents, each with one Character and the same starter deck. Attack anyone; they will attack you and each other. Win by being the last fighter standing or by certifying Black Belt.</> : bossMode ? <>Your three-fighter team climbs a Boss ladder: Rival (30 HP), Mini-Boss (45 HP, +1 Attack) and Final Boss (60 HP, +2 Attack, two Attacks once Enraged at 30 HP). Bosses act from a 32-card Arsenal: Techniques fire, Defenses become Boss Guard, Attacks come at your active fighter. Clear a stage for +5 XP and 8 HP. Lose all three fighters and the file closes.{clearedBosses ? ` Bosses are drawn from the ${clearedBosses.size} Boss Profiles cleared in My Collection.` : ""}</> : tagMode ? <>Three fighters each, one on the mat at a time. Tag once during Initiate before equipping; Equipment and injuries stay with each fighter. A knockout sends in your next fighter; lose all three and the file closes. Reach Black Belt to win outright.</> : <>One fighter. One tactical opponent. A complete {starterDeckSize}-card curriculum, persistent Market, Locations, Reversals, Combos, and Belt progression.</>;
  const launchLabel = clashMode ? "Open the Free-for-All mat" : tagMode ? (team.length === 3 ? (bossMode ? "Enter the Boss room" : "Open the Tag Team mat") : `Pick ${3 - team.length} more fighter${3 - team.length === 1 ? "" : "s"}`) : "Open the Quick Duel mat";
  const launch = () => clashMode ? begin({ mode: "standard-clash", fighterId: selectedId, opponents }) : tagMode ? begin({ mode: bossMode ? "boss-blitz" : "tag-team", team }) : begin();
  const formats: FormatCard[] = CANONICAL_GAME_MODES.map((entry) => ({ id: entry.id, number: GAME_MODE_META[entry.id as GameModeId]?.number ?? "", title: entry.title, players: entry.players, fighters: entry.fighters, hook: GAME_MODE_META[entry.id as GameModeId]?.hook ?? "", tone: GAME_MODE_META[entry.id as GameModeId]?.tone }));
  const fieldTest = fieldTestStatus();
  const weeklyLeft = attemptsLeft(readReview());
  const jobsToday = boardFor();
  const jobsPosted = jobsToday.length;
  const jobsDone = jobsToday.filter((contract) => completedOn().has(contract.id)).length;
  const forgeBinder = useForgeBinder();
  const storyMode = sagaStatus();
  const specials: SpecialCard[] = [
    { id: "story-mode", group: "practice", kicker: storyMode.active ? `Run in progress · ${sagaRunLine(storyMode.active)}` : "One chapter, one board", title: "Story Mode", hook: "Each fighter's story as a board game: roll, pick your route, fight Carbons and elites, and build a deck as you go.", action: storyMode.active ? "Continue Story Mode" : "Open Story Mode", badge: storyMode.active ? "Continue" : undefined, onSelect: () => navigate({ page: "campaigns", story: storyMode.active ? { view: "board" } : {} }) },
    { id: "daily", group: "today", kicker: "Same matchup for everyone today", title: "Daily Bout", hook: "One fight a day. Your first finish is your score; keep a streak going.", action: "Fight today's bout", onSelect: () => launchDailyBout() },
    { id: "jobs", group: "today", kicker: `${jobsPosted} contracts posted today${jobsDone ? ` · ${jobsDone} done` : ""}`, title: "The Job Board", hook: "Short stories that end in a fight. Win a contract and the client pays a fee; new jobs every day.", action: "Read the board", onSelect: () => navigate({ page: "jobs" }) },
    { id: "friends", group: "today", kicker: "Same device or by link", title: "Fight a Friend", hook: "Pass one phone back and forth, or send a duel by link and take turns over days.", action: "Find an opponent", onSelect: () => navigate({ page: "duel" }) },
    { id: "fieldtest", group: "practice", kicker: fieldTest.active ? `Run in progress · Floor ${fieldTest.active.floor} of ${fieldTest.floors}` : "Roguelite run with a story", title: "The Corporate Ladder", hook: fieldTestPitch, action: fieldTest.active ? "Continue the run" : "Start a run", badge: fieldTest.active ? "Continue" : undefined, onSelect: () => navigate({ page: "fieldtest" }) },
    { id: "weekly", group: "today", kicker: `Weekly boss · ${weeklyLeft} of ${REVIEW.attemptsPerDay} attempts left today`, title: REVIEW.title, hook: `This week's Regional Manager has ${REVIEW.bossHp} HP. Deal as much damage as you can before you go down; milestones pay once a week.`, action: "Open the review", onSelect: () => navigate({ page: "review" }) },
    { id: "kata", group: "practice", kicker: "Earn card backs and titles", title: "Kata Problems", hook: "Short puzzles: find the knockout in one turn.", action: "Solve a puzzle", onSelect: () => navigate({ page: "kata" }) },
    { id: "cases", group: "practice", kicker: "Boss Fight series", title: "Case Files", hook: "Four cases to close, from Rival to Final Boss, with a team you pick.", action: "Open the Case Files", onSelect: () => navigate({ page: "cases" }) },
    { id: "forge", group: "practice", kicker: forgeKicker(forgeBinder, forgeSlots(career.state)), title: "Card Forge", hook: "Design a card that really plays. Star your favourites and they join the Market in your own matches.", action: forgeBinder.designs.length ? "Open the Card Forge" : "Make a card", badge: forgeBadge(forgeBinder, forgeSlots(career.state)), onSelect: () => navigate({ page: "forge" }) },
  ];
  const fighterSummary = tagMode ? (team.length ? `${team.map((id) => cardFor(id)?.name ?? "").join(", ")}${team.length < 3 ? ` (${team.length} of 3)` : ""}` : "Pick three") : selected.name;
  // Newcomers never need Step 3: until something changes it reads "Standard rules", and then names only what changed.
  const changed = [
    !bossMode && settings.difficulty !== "certified" && `${DIFFICULTIES[settings.difficulty].label} opponent`,
    !settings.tempo && "Tempo off", !settings.locations && "Locations off", !settings.balancedMarket && "Random Market",
    ...houseNames, !settings.guided && "Coach off", settings.motion !== "full" && (settings.motion === "reduced" ? "Reduced motion" : "Motion off"),
  ].filter(Boolean) as string[];
  const settingsSummary = `${changed.length ? `Custom: ${changed.join(" · ")}` : "Standard rules · Coach on"}`;
  const modeName = plainModeName(mode, selectedMode.title);
  // The printing is never named here: there is only one to deal.
  const readySummary = `${modeName} · ${fighterSummary}`;
  const fighterBody = <>
      <section className={`play-desk__grid${tagMode ? " is-team" : ""}`} aria-label={`${selectedMode.title} fighters`}>
      <div className="play-roster">
        <div className="play-roster__tools">
          <RandomButton label={tagMode ? "Random team" : "Random fighter"} hint={tagMode ? "Roll three fighters" : "Let the dice decide"} onRoll={roll} motion={settings.motion} />
          <label className="play-search"><span aria-hidden="true">⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a fighter or power" aria-label="Search fighters" /></label>
          <span className="play-roster__count" aria-live="polite">{filteredCharacters.length} ready{cleared ? ` · ${characters.length - roster.length} still a mystery` : ""}</span>
        </div>
        {tagMode && <SavedTeams team={team} fighterById={(id) => cardFor(id) as never} available={(id) => allowed.has(id)} onLoad={(fighters) => { setTeam(fighters); setSelectedId(fighters[0]); }} />}
        <div className="play-roster__grid" role="group" aria-label={tagMode ? "Fighters: pick three" : "Fighters: pick one"}>{filteredCharacters.map((character) => <FighterTile key={character.id} fighter={character as never} picked={isPicked(character.id)} order={tagMode ? team.indexOf(character.id) + 1 : undefined} onPick={() => chooseCharacter(character.id)} />)}{mystery.map(({ character, hint }) => <MysteryTile key={character.id} fighter={character as never} hint={hint} onReveal={(text) => setMysteryNote(`${text}. Finish matches to earn Merit; the Collection shows the whole track.`)} />)}</div>
        {awayNames.length > 0 && <p className="play-roster__mystery-note" role="note"><b>On a job:</b> {awayNames.join(", ")}. <button type="button" className="text-link" onClick={() => navigate({ page: "jobs" })}>Open the Job Board →</button></p>}
        {mysteryNote && <p className="play-roster__mystery-note" role="status"><b>Mystery fighter.</b> {mysteryNote} <button type="button" className="text-link" onClick={() => { window.location.hash = "#collection"; }}>Open the Collection →</button></p>}
        {!filteredCharacters.length && <p className="play-roster__empty">No fighter matches “{query}”. <button type="button" className="text-link" onClick={() => setQuery("")}>Clear the search</button></p>}
      </div>
      <aside className="play-ticket" aria-label="Your fight card">
        <article className="play-dossier" key={selected.id}>
          <CharacterCard fighter={selected as unknown as CharacterCardData} className="play-dossier__card" lazy={false} />
          <div className="play-dossier__head"><span className="play-label">{tagMode ? "Last picked" : "Your fighter"}</span><h2>{selected.name}</h2></div>
        </article>
        <SignatureAbility key={`sig-${selected.id}`} fighter={selected as never} />
        {tagMode && <div className="play-slots" aria-label="Your team"><span className="play-label">Your team · {team.length} / 3</span><ol>{[0, 1, 2].map((slot) => { const id = team[slot]; const card = id ? cardFor(id) : null; return <li key={slot} className={`play-slot${card ? " is-filled" : ""}${slot === 0 && card ? " is-starter" : ""}`}>{card ? <><button type="button" className="play-slot__face" onClick={() => { makeStarter(card.id); setSelectedId(card.id); }} aria-label={slot === 0 ? `${card.name} starts on the mat` : `Make ${card.name} the starter`}><img src={fighterArt(card as never)} alt="" /><span><b>{card.name}</b><small>{slot === 0 ? "Starts" : "Bench · tap to start"}</small></span></button><button type="button" className="play-slot__remove" onClick={() => chooseCharacter(card.id)} aria-label={`Remove ${card.name} from the team`}>×</button></> : <span className="play-slot__empty">{slot === 0 ? "Starter" : `Bench ${slot}`}</span>}</li>; })}</ol></div>}
        <button type="button" className="button primary play-step-next" disabled={tagMode && team.length !== 3} onClick={() => setStep(3)}>{tagMode && team.length !== 3 ? `Pick ${3 - team.length} more fighter${3 - team.length === 1 ? "" : "s"}` : "Next: rules & difficulty"} <span aria-hidden="true">→</span></button>
      </aside>
      </section>
  </>;
  const settingsIntro = <>
      <p className="play-step-settings__lede">Optional. Everything is set to the standard rules; change only what you want.</p>
  </>;
  // The settings themselves: the tabs (opponent, table, house rules, about) and the fight card beside them.
  const settingsPanel = <>
      <div className="play-step-settings">
        <div className="play-step-settings__tabs">
          <SettingsTabs key={mode} tabs={[
          ...(!bossMode ? [{ id: "opponent", label: "Opponent", content: <>
            <h3 className="play-panel-title">Who sits across the mat</h3>
            <ChoiceCards label="Opponent difficulty" value={settings.difficulty} onChange={(value) => setSettings({ ...settings, difficulty: value as Difficulty })} options={(Object.entries(DIFFICULTIES) as [Difficulty, (typeof DIFFICULTIES)[Difficulty]][]).map(([id, option]) => ({ id, title: option.label, eyebrow: option.eyebrow, detail: option.detail, badge: id === "certified" ? "Default" : undefined }))} />
            <p className="play-field-hint">Harder filings pay more Merit; the payroll on your fight card updates as you choose.</p>
          </> }] : []),
          { id: "table", label: "Table", content: <>
            <h3 className="play-panel-title">Table rules</h3>
            <div className="play-switch-list">
              <Switch label="Tempo" description={tableDescription("tempo")} checked={settings.tempo} onChange={(value) => setSettings({ ...settings, tempo: value })} />
              <Switch label="Locations" description={tableDescription("locations")} checked={settings.locations} onChange={(value) => setSettings({ ...settings, locations: value })} />
              <Switch label="Balanced opening Market" description={tableDescription("balancedMarket")} checked={settings.balancedMarket} onChange={(value) => setSettings({ ...settings, balancedMarket: value })} />
            </div>
            <ForgeFiveRow edition={edition} mode={sessionMode} />
            <UpgradesRow fighterId={selected.catalogId} edition={edition} />
            <h3 className="play-panel-title">Your experience</h3>
            <div className="play-switch-list"><Switch label="Decision Coach" description="Explains each phase and suggests a sensible move while you learn." checked={settings.guided} onChange={(value) => setSettings({ ...settings, guided: value })} /></div>
            <Segmented label="Combat motion" value={settings.motion} onChange={(value) => setSettings({ ...settings, motion: value as MotionMode })} options={[{ id: "full", label: "Full impact", hint: "Screen shake, impact words and card motion." }, { id: "reduced", label: "Reduced", hint: "Short cues without shake or travel." }, { id: "off", label: "Off", hint: "No combat animation at all." }]} />
          </> },
          { id: "house", label: "House rules", badge: activeHouseRuleIds.length, content: <>
            <h3 className="play-panel-title">Optional house rules</h3>
            <p className="play-field-hint">Only variants the engine can enforce for every fighter appear here. Each one in full, in the Field Manual: <Term id="durability">Durability</Term>, <Term id="care-package">Care Package</Term> or <button type="button" className="text-link" onClick={() => navigate({ page: "manual", tab: "house" })}>every house rule</button>.</p>
            <div className="play-switch-list">{QUICK_DUEL_HOUSE_RULES.map((rule) => { const fits = houseRuleFitsEdition(rule, edition); const summary = rule.summary || rule.rule; return <Switch key={rule.id} label={rule.name} badge={rule.assist ? "Assist" : undefined} description={fits ? summary : `${summary} ${onlyIn(rule)}`} checked={fits && settings.houseRuleIds.includes(rule.id)} disabled={!fits} onChange={() => toggleHouseRule(rule.id)} />; })}</div>
          </> },
          { id: "about", label: "About", content: <>
            <h3 className="play-panel-title">{selectedMode.title}</h3>
            <p className="play-about">{formatBrief}</p>
            <div className="play-format__facts"><span>{selectedMode.players}</span><span>{selectedMode.fighters}</span><span>{selectedMode.win}</span></div>
            <button type="button" className="text-link" onClick={() => goTo("rules")}>Read the full rules →</button>
          </> },
        ]} />
        </div>
        <aside className="play-step-settings__card" aria-label="Your fight card">
          <div className="play-format">
            <div className="play-format__facts"><span><b>{selectedMode.title}</b></span><span>{selectedMode.players}</span><span>{selectedMode.win}</span></div>
            {clashMode && <label className="play-inline-select"><span>Opponents</span><select value={opponents} onChange={(event) => setOpponents(Number(event.target.value))}>{[2, 3, 4, 5].map((count) => <option value={count} key={count}>{count} opponents · {count + 1} fighters</option>)}</select></label>}
          </div>
          <SetupPayroll mode={mode} difficulty={settings.difficulty} />
          <button type="button" className="button ghost" onClick={resetSettings}>Reset to defaults</button>
          <button type="button" className="button primary field-test-launch play-launch" disabled={tagMode && team.length !== 3} onClick={launch}>{launchLabel} <span aria-hidden="true">→</span></button>
        </aside>
      </div>
  </>;
  const settingsBody = <>{settingsIntro}{settingsPanel}</>;
  // Phones get one screen: the match as a ticket, each choice a sheet away (app/play/play-phone.tsx). Wider screens keep the desk.
  // Both ask a new player "First match?" once (app/learn/tour/guided-tours.tsx).
  if (phone) return <><FirstMatchOffer /><PlayPhone formats={formats} mode={mode} onMode={chooseMode} specials={specials}
    fighters={filteredCharacters as never} roster={roster as never} mysteryCount={mystery.length} selected={selected as never} tagMode={tagMode} team={team} isPicked={isPicked} onPick={chooseCharacter} onRoll={roll} onStarter={makeStarter}
    fighterById={(id) => cardFor(id) as never} query={query} onQuery={setQuery}
    savedTeams={tagMode ? <SavedTeams team={team} fighterById={(id) => cardFor(id) as never} available={(id) => allowed.has(id)} onLoad={(fighters) => { setTeam(fighters); setSelectedId(fighters[0]); }} /> : null}
    notes={<>{awayNames.length > 0 && <p className="play-roster__mystery-note" role="note"><b>On a job:</b> {awayNames.join(", ")}. <button type="button" className="text-link" onClick={() => navigate({ page: "jobs" })}>Open the Job Board →</button></p>}</>}
    rulesChanged={changed} difficulty={bossMode ? null : DIFFICULTIES[settings.difficulty].label}
    settingsPanel={settingsPanel} launchLabel={launchLabel} disabled={tagMode && team.length !== 3} onLaunch={launch} onReplays={() => navigate({ page: "replay" })} motion={settings.motion}  /></>;
  return <main className="playtest-shell playtest-shell--setup shell play-desk play-desk--steps">
    <FirstMatchOffer />
    <header className="play-desk__bar">
      <div className="play-desk__title"><span className="play-label">Play · {characters.length} fighters on file</span><h1>Choose your fight</h1><p className="play-desk__lede">Pick a game, pick a fighter, and go. The rules are already set.</p></div>
    </header>
    <SetupStep id="play-step-mode" number={1} title="Pick a game" summary={modeName} open={step === 1} onOpen={() => setStep(1)}>
      <ModeBoard formats={formats} value={mode} onChoose={(id) => { chooseMode(id); setStep(2); }} specials={specials} />
    </SetupStep>
    <SetupStep id="play-step-fighter" number={2} title={tagMode ? "Pick your team" : "Pick your fighter"} summary={fighterSummary} open={step === 2} onOpen={() => setStep(2)}>
      {fighterBody}
    </SetupStep>
    <SetupStep id="play-step-settings" number={3} title="Rules & difficulty" optional summary={settingsSummary} open={step === 3} onOpen={() => setStep(3)}>
      {settingsBody}
    </SetupStep>
    <ReadyBar summary={readySummary} label={launchLabel} short="Fight" disabled={tagMode && team.length !== 3} onLaunch={launch} onReplays={() => navigate({ page: "replay" })} />
    <footer className="play-desk__foot"><span>Progress saves on this device.</span><button type="button" className="text-link" onClick={() => goTo("rules")}>Check the rules →</button></footer>
  </main>;
}

export default function PlaytestView({ goTo }: { goTo: (view: "rules" | "cards" | "quickstart") => void }) {
  // The edition policy decides the table's printing (app/result/match-edition.ts).
  const edition = useMatchEdition("play");
  const [selectedId, setSelectedId] = useState(() => characters.find((card) => card.name === "Sensei Ducktape")?.id ?? characters[0].id);
  const [agentName] = useState(() => {
    const name = readUserPreferences().displayName;
    return name === "Paper-Fu Agent" ? "Field Agent" : name;
  });
  const [mode, setMode] = useState<GameModeId>(() => {
    let saved: string | null = null;
    try { saved = saveStorage.getItem(saveKey("ddb-selected-game-mode")); } catch { /* storage blocked: default mode */ }
    return CANONICAL_GAME_MODES.some((entry) => entry.id === saved) ? saved as GameModeId : "quick-duel";
  });
  const [settings, setSettings] = useState<HouseSettings>(() => {
    try {
      const saved = JSON.parse(saveStorage.getItem(saveKey("ddb-field-settings")) ?? "null") as Partial<HouseSettings> | null;
      const storedMotion = saveStorage.getItem(saveKey("ddb-vfx-mode"));
      const motion = saved?.motion ?? (storedMotion === "reduced" || storedMotion === "off" ? storedMotion : "full");
      return { tempo: saved?.tempo ?? true, locations: saved?.locations ?? true, guided: saved?.guided ?? true, balancedMarket: saved?.balancedMarket ?? true, difficulty: saved?.difficulty && DIFFICULTIES[saved.difficulty] ? saved.difficulty : "certified", motion, houseRuleIds: sanitizeQuickDuelHouseRuleIds(saved?.houseRuleIds) };
    } catch { return DEFAULT_SETTINGS; }
  });
  // The personal Reduce motion setting (Settings) caps the mat's own Combat motion: "full" plays as "reduced" (no idle
  // bobbing, HP shimmer or shake) while it is on; a mat set to "off" stays off.
  const matMotion: MotionMode = settings.motion === "full" && readUserPreferences().reducedMotion ? "reduced" : settings.motion;
  const [engineDuel, setEngineDuel] = useState<{ start: QuickDuelStart; key: number } | null>(() => {
    // A special match queued by another page (the Daily Bout, Orientation Day, a puzzle, a Case File) starts first.
    const launch = peekLaunch();
    if (launch) return { start: launch, key: Date.now() };
    // A duel playing in the live bout pop-up stays there: Play opens its setup (docs/auto-battle-reel-plan.md §3.6).
    return storedDuelToResume() ? { start: "resume", key: 0 } : null;
  });
  // A launch queued while #play is already open (a "next bout" button on a result) starts at once.
  useEffect(() => {
    clearLaunch(); // the initializer only peeked, so a second StrictMode run still found it
    const onLaunch = () => { const launch = takeLaunch(); if (launch) setEngineDuel({ start: launch, key: Date.now() }); };
    // The live bout pop-up handed its bout back while Play's setup was open (docs/auto-battle-reel-plan.md §3.4).
    const onReturn = () => { if (storedDuelToResume()) setEngineDuel({ start: "resume", key: Date.now() }); };
    window.addEventListener(LAUNCH_EVENT, onLaunch);
    window.addEventListener(LIVE_RETURN_EVENT, onReturn);
    return () => { window.removeEventListener(LAUNCH_EVENT, onLaunch); window.removeEventListener(LIVE_RETURN_EVENT, onReturn); };
  }, []);
  useEffect(() => {
    try {
      saveStorage.setItem(saveKey("ddb-field-settings"), JSON.stringify(settings));
      saveStorage.setItem(saveKey("ddb-vfx-mode"), settings.motion);
    } catch { /* storage blocked or full: settings last this visit */ }
  }, [settings]);
  useEffect(() => {
    try { saveStorage.setItem(saveKey("ddb-selected-game-mode"), mode); } catch { /* storage blocked: the mode lasts this visit */ }
  }, [mode]);

  const duelSerial = useRef(0);
  const begin = (options: { fighterId?: string; mode?: GameModeId; team?: string[]; opponents?: number } = {}) => {
    const key = ++duelSerial.current;
    const fighterId = options.fighterId ?? selectedId;
    const team = (options.team?.length === 3 ? options.team : [fighterId]).map((id) => cardFor(id)?.catalogId ?? id);
    const opponents = shuffle(characters.filter((card) => !team.includes(card.catalogId))).map((card) => card.catalogId);
    // The Free-for-All (2 to 5 computer opponents) plays on the full mat, with a ring of opponents and a target picker.
    if (options.mode === "standard-clash") { setEngineDuel({ start: { mode: "standard-clash", fighterId: team[0], opponentId: opponents[0], opponents: opponents.slice(0, Math.max(2, Math.min(5, options.opponents ?? 3))) }, key }); return; }
    const engineMode = options.mode === "tag-team" ? "tag-team" : options.mode === "boss-blitz" ? "dojo-drama" : "quick-duel";
    setEngineDuel({ start: { mode: engineMode, fighterId: team[0], opponentId: opponents[0], team, opponentTeam: opponents.slice(0, 3) }, key });
  };

  const duelTable = (printing: Edition) => withEdition({ tempo: settings.tempo, locations: settings.locations, balancedMarket: settings.balancedMarket, houseRules: houseRulesForEdition(settings.houseRuleIds, printing) }, printing);
  /** The table a new match on the mat starts from. The player's own match adds their Forge Five to the Market and their
   * upgrades to their seat; an event (the Daily Bout, Orientation Day, the Fundamentals, a puzzle) never does, and a
   * resumed match keeps its own table. */
  const matTable = (start: QuickDuelStart) => {
    const mode = start === "resume" ? "quick-duel" : start.mode ?? "quick-duel";
    const table = duelTable(editionForMode(edition, mode));
    return withUpgradesOnMat(withForgeFiveOnMat(table, start, currentForgeFive()), start, currentUpgrades());
  };
  /** One bout at a time: the bout taken over from the pop-up opens on the mat instead (app/mat/live-bout-gate.tsx). */
  const resumeDuel = () => setEngineDuel({ start: "resume", key: Date.now() });
  if (engineDuel && engineDuel.start !== "resume" && engineDuel.start.event?.kind === "kata" && engineDuel.start.event.id) return <OneBoutGate asks onTakeOver={resumeDuel} onBack={() => setEngineDuel(null)}><Suspense fallback={<section className="mat-loading paper-stack" aria-live="polite">Setting up the mat…</section>}><KataMat key={engineDuel.key} problemId={engineDuel.start.event.id} guided={settings.guided} motion={matMotion} /></Suspense></OneBoutGate>;
  if (engineDuel && engineDuel.start !== "resume" && engineDuel.start.friends && engineDuel.start.restore) return <OneBoutGate asks onTakeOver={resumeDuel} onBack={() => setEngineDuel(null)}><Suspense fallback={<section className="mat-loading paper-stack" aria-live="polite">Setting up the mat…</section>}><FriendMat key={engineDuel.key} saved={engineDuel.start.restore} meta={engineDuel.start.friends} viewSeat={engineDuel.start.viewSeat ?? 0} startKey={engineDuel.key} guided={settings.guided} motion={matMotion} sprites={visualOn(loadExperimentSettings(), "fighter-sprites") ? {} : undefined} /></Suspense></OneBoutGate>;
  if (engineDuel) return <Suspense fallback={<section className="mat-loading paper-stack" aria-live="polite">Setting up the mat…</section>}><QuickDuelMat key={engineDuel.key} start={engineDuel.start} startKey={engineDuel.key} rulesVersion={activeRulesRevision} difficulty={settings.difficulty} table={matTable(engineDuel.start)} agentName={agentName} guided={settings.guided} motion={matMotion} sprites={visualOn(loadExperimentSettings(), "fighter-sprites") ? {} : undefined} onExit={() => setEngineDuel(null)} onRematch={() => engineDuel.start !== "resume" && engineDuel.start.event ? setEngineDuel({ start: { ...engineDuel.start, restore: undefined }, key: Date.now() }) : begin(engineDuel.start === "resume" ? { fighterId: selectedId } : { mode: engineDuel.start.mode === "dojo-drama" ? "boss-blitz" : engineDuel.start.mode ?? "quick-duel", fighterId: engineDuel.start.fighterId, team: engineDuel.start.team, opponents: engineDuel.start.opponents?.length })} /></Suspense>;
  return <SetupView selectedId={selectedId} setSelectedId={setSelectedId} settings={settings} setSettings={setSettings} begin={begin} mode={mode} setMode={setMode} goTo={goTo} />;
}
