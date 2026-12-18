// The reference pages that live in the shell's route switch: Quick Start and the Backstory (Rulings & Variants became
// the Field Manual, decision 281), with the rulebook data they read. Loaded with those pages, so Home and the shell
// never download the rulebook (docs/performance-audit.md). Moved from app/shell/companion-app.tsx unchanged.
import { PhoneFold } from "../ui/phone-fold";
import { Suspense, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { PageTabs, usePageTab, type PageTab } from "../ui/page-tabs";
import { lazyWithRetry } from "../shell/lazy-with-retry";
import headerBackstoryUrl from "../assets/art/backstory-expo-v3.webp";
import headerQuickstartUrl from "../assets/art/quickstart-expo-v3.webp";
import starterJabArtUrl from "../assets/editions/second-printing/ddb-sta-core-003.webp";
import highGuardArtUrl from "../assets/editions/second-printing/ddb-sta-core-009.webp";
import { CANONICAL_RULES, COMBAT_FORMULA_TEXT, COMBAT_SEQUENCE, COMBAT_XP_RULE, DEFENSE_WITHOUT_CARD_RULE, GAME_MODES as CANONICAL_GAME_MODES, HAND_SIZE, PHASES as CANONICAL_PHASES, PHASE_DETAILS as CANONICAL_PHASE_DETAILS, ROUND_STRUCTURE_SUMMARY, SETUP_STEPS, STARTER_CARDS as CANONICAL_STARTER_CARDS, STARTER_EXAMPLES } from "../cards/canonical-presentation";
import { paperScrollBehavior } from "../ui/paper-toast-context";
import { editionFor } from "../play/edition-policy";
import { DetailModal } from "../ui/detail-modal";
import { QuickstartSetup } from "./quickstart-setup";
import { StoryPage } from "../story/backstory-page";
import { launchOrientation, needsOrientation } from "./orientation-launch";
import { ModeCard } from "../play/mode-card";
import { storedDuelToResume } from "../mat/saved-match";
import "./quickstart-hero.css";
import { replaceRoute, serializeRoute, type QuickstartTopic, type SitePage } from "../shell/routing";

type ViewId = Exclude<SitePage, "search">;
type RuleBlock =
  | { kind: "paragraph"; text: string }
  | { kind: "bullet"; text: string }
  | { kind: "table"; rows: (string | number)[][] };
type RuleSection = { id: string; title: string; content: RuleBlock[] };
type RuleChapter = { id: string; number: number; title: string; fullTitle: string; intro: RuleBlock[]; sections: RuleSection[] };

const rulesData = CANONICAL_RULES as unknown as { version: string; chapters: RuleChapter[] };
const ruleChapters = rulesData.chapters.filter((chapter) => chapter.number >= 1 && chapter.number <= 16);
const GOLDEN_RULE = ruleChapters.flatMap((chapter) => [...chapter.intro, ...chapter.sections.flatMap((section) => section.content)])
  .flatMap((block) => block.kind === "table" ? block.rows.flat() : [])
  .map(String)
  .find((text) => text.startsWith("THE GOLDEN RULE\n"))
  ?.replace("THE GOLDEN RULE\n", "") ?? "When a card directly contradicts this rulebook, the card wins.";

function StarterExampleCard({ kind, name, zone, timing, power, focus, art, catalogId }: { kind: "Attack" | "Defense"; name: string; zone: string; timing: string; power: number; focus: number; art?: string; catalogId: string }) {
  return <figure className="starter-real-card">{art && <img src={art} alt={`${name}, ${kind} card. ${zone} zone; ${kind === "Attack" ? "Attack Power" : "Guard"} ${power}; Focus ${focus}; ${timing}.`} loading="lazy" decoding="async" />}<figcaption>{name} · {catalogId}</figcaption></figure>;
}

// The starter examples as the Second Printing deals them (loaded only when that printing teaches Orientation Day).
const QuickstartStarterFaces = lazyWithRetry(() => import("./quickstart-starter-faces"));

function StarterDeckLesson({ jabArt, guardArt }: { jabArt?: string; guardArt?: string }) {
  // The lesson teaches the printing new players are dealt (Orientation Day's): the Second Printing's starters read one
  // more line, what they do when they Hit or Block.
  const secondPrinting = editionFor("orientation") === "second-printing";
  const [selectedGroup, setSelectedGroup] = useState(0);
  const moveGroupFocus = (event: ReactKeyboardEvent<HTMLButtonElement>, index: number) => {
    const tabs = Array.from(event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>("[role='tab']") ?? []);
    let next = index;
    if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    else return;
    event.preventDefault();
    setSelectedGroup(next);
    tabs[next]?.focus();
  };
  const selected = CANONICAL_STARTER_CARDS[selectedGroup];
  const jab = STARTER_EXAMPLES.basicJab;
  const guard = STARTER_EXAMPLES.highGuard;
  return <section className="starter-lesson" aria-labelledby="starter-deck-title">
    <div className="starter-lesson-heading"><div><span className="eyebrow">Your opening toolkit</span><h3 id="starter-deck-title">Build this exact 15-card deck.</h3><p>Every player begins with the same cards. Shuffle all fifteen together, then draw {HAND_SIZE}.</p></div><strong><b>15</b> cards<br />per player</strong></div>
    <div className="starter-tabs" role="tablist" aria-label="Starter Deck card groups">{CANONICAL_STARTER_CARDS.map((entry, index) => <button type="button" role="tab" id={`starter-group-tab-${index}`} aria-controls="starter-group-panel" aria-selected={selectedGroup === index} tabIndex={selectedGroup === index ? 0 : -1} className={selectedGroup === index ? "active" : ""} onClick={() => setSelectedGroup(index)} onKeyDown={(event) => moveGroupFocus(event, index)} key={entry.group}><span aria-hidden="true">{entry.icon}</span><div><small>{entry.count} cards</small><b>{entry.group}</b></div></button>)}</div>
    <div key={selectedGroup} id="starter-group-panel" className="starter-group-detail" role="tabpanel" aria-labelledby={`starter-group-tab-${selectedGroup}`}><div><span className="eyebrow">{selected.count} of 15 · {selected.group}</span><h4>{selected.purpose}</h4></div><ul>{selected.cards.map((card) => <li key={card}>{card}</li>)}</ul></div>
    <div className="starter-example-section"><div className="starter-example-copy"><span className="eyebrow">What a starter card looks like</span><h3>Read the big numbers first.</h3><p>The colored header tells you the card’s job. Attack Power or Guard drives combat, and the zone tells you where it applies.</p><ol><li><b>1.</b> Identify Attack or Defense.</li><li><b>2.</b> Match High, Mid, or Low.</li><li><b>3.</b> Add Attack Power or Guard to the fighter’s stat.</li>{secondPrinting && <li><b>4.</b> Read its one line: what it does when it Hits or Blocks.</li>}</ol></div>{secondPrinting
      ? <Suspense fallback={<div className="starter-card-pair" aria-busy="true" />}><QuickstartStarterFaces catalogIds={[jab.catalogId, guard.catalogId]} /></Suspense>
      : <div className="starter-card-pair"><StarterExampleCard kind="Attack" name={jab.name} zone={jab.zone} timing={jab.timing} power={jab.power} focus={jab.focus} art={jabArt} catalogId={jab.catalogId} /><StarterExampleCard kind="Defense" name={guard.name} zone={guard.zone} timing={guard.timing} power={guard.power} focus={guard.focus} art={guardArt} catalogId={guard.catalogId} /></div>}</div>
  </section>;
}

function CombatExample() {
  const [defensePlayed, setDefensePlayed] = useState(true);
  const attackPower = 4;
  const defense = 2 + (defensePlayed ? 2 : 0);
  const damage = Math.max(0, attackPower - defense);
  return <article className="combat-worked" aria-labelledby="combat-example-title">
    <div className="combat-worked-heading"><div><span className="eyebrow">Worked example · Mid attack</span><h3 id="combat-example-title">Rita attacks Devin</h3><p>See what changes when Devin plays a Defense card.</p></div><button type="button" className="button ghost" aria-pressed={defensePlayed} onClick={() => setDefensePlayed((current) => !current)}>{defensePlayed ? "Remove Defense card" : "Play Defense card"}</button></div>
    <div className="combat-ledger"><section><h4>Rita’s attack</h4><dl><div><dt>Wild Swing</dt><dd>1</dd></div><div><dt>Character ATK</dt><dd>2</dd></div><div><dt>Weapon</dt><dd>1</dd></div><div className="combat-ledger-total"><dt>Attack Power</dt><dd>{attackPower}</dd></div></dl></section><section><h4>Devin’s defense</h4><dl><div><dt>Character DEF</dt><dd>1</dd></div><div><dt>Mid Armor</dt><dd>1</dd></div><div><dt>{defensePlayed ? "Desperate Cover" : "No Defense card"}</dt><dd>{defensePlayed ? 2 : 0}</dd></div><div className="combat-ledger-total"><dt>Defense</dt><dd>{defense}</dd></div></dl></section></div>
    <div className="combat-result" role="status" aria-live="polite"><div className="combat-result-math"><span>{attackPower} − {defense} = </span><strong>{damage}</strong></div><div><h4>{damage === 0 ? "Blocked — Devin loses 0 HP" : `Hit — Devin loses ${damage} HP`}</h4><p>{damage === 0 ? `The totals tie, so the Attack is Blocked. ${COMBAT_XP_RULE}` : "Attack is higher than Defense, so Devin loses the difference in HP."}</p></div></div><p className="combat-worked-note">{DEFENSE_WITHOUT_CARD_RULE}</p>
  </article>;
}

const QUICKSTART_STEPS: PageTab<QuickstartTopic>[] = [
  { id: "first-turn", label: "First turn", hint: "Try three actions" },
  { id: "round", label: "Round", hint: "I.Y.A.H." },
  { id: "combat", label: "Combat", hint: "Attack a zone" },
  { id: "setup", label: "Setup", hint: "Before the HIYAH" },
  { id: "win", label: "Win", hint: "The whole game" },
  { id: "modes", label: "Modes", hint: "Pick a table" },
];
const QUICKSTART_MODES = [...CANONICAL_GAME_MODES].sort((left, right) => Number(right.id === "quick-duel") - Number(left.id === "quick-duel"));

const FIRST_TURN = [
  { phase: "Initiate", action: "Proceed to Yell", instruction: "Equip a card if you have one. If you're ready to fight, proceed to Yell." },
  { phase: "Yell", action: "Play Basic Jab", instruction: "Basic Jab attacks High. When you play it, you gain 1 Focus." },
  { phase: "Ascend", action: "Proceed to Ascend", instruction: "When you’re done fighting, go to Ascend and spend any Focus you saved." },
];

function FirstTurnPractice() {
  const [action, setAction] = useState(0);
  const current = FIRST_TURN[action];
  return <section className="quickstart-first-turn paper-stack" aria-labelledby="first-turn-title">
    <h2 id="first-turn-title">Your first turn</h2>
    <div role="status">
      {current ? <><span className="eyebrow">{current.phase} · {action + 1} of {FIRST_TURN.length}</span><p>{current.instruction}</p></> : <p>You’re in Ascend. In a real match, Finish turn takes you to Hide to draw a fresh hand before your opponent acts.</p>}
    </div>
    {current ? <button type="button" className="button primary" onClick={() => setAction(action + 1)}>{current.action}</button> : <button type="button" className="button ghost" onClick={() => setAction(0)}>Try the turn again</button>}
  </section>;
}

/** Quick Start's hero actions. Orientation Day leads only for a player who still needs it; a veteran is offered a replay,
 *  never their "first" fight (design study W1-06). */
function QuickstartHeroActions({ readBriefing }: { readBriefing: () => void }) {
  const [orientationDue] = useState(needsOrientation);
  return <div className="quickstart-hero-actions">{storedDuelToResume() ? <a className="button primary" href={serializeRoute({ page: "playtest" })}>Return to your match</a> : <button type="button" className={`button ${orientationDue ? "primary" : "ghost"}`} onClick={launchOrientation}>{orientationDue ? "Play Orientation Day" : "Replay Orientation Day"}</button>}<button type="button" className={`button ${orientationDue ? "ghost" : "primary"} quickstart-briefing-link`} onClick={readBriefing}>Try your first turn</button><a className="button ghost quickstart-rules-link" href={serializeRoute({ page: "learn" })}>Training path</a></div>;
}

function QuickStartView({ goTo, topic }: { goTo: (view: ViewId) => void; topic?: QuickstartTopic }) {
  const [selectedMode, setSelectedMode] = useState<(typeof CANONICAL_GAME_MODES)[number] | null>(null);
  const [selectedPhase, setSelectedPhase] = useState(0);
  const setup = SETUP_STEPS;
  const [step, setStep] = usePageTab(QUICKSTART_STEPS, undefined, topic ?? "first-turn");
  const turnTo = (next: QuickstartTopic) => {
    setStep(next);
    replaceRoute({ page: "quickstart", topic: next === "first-turn" ? undefined : next });
  };
  const readBriefing = () => { turnTo("first-turn"); window.requestAnimationFrame(() => document.getElementById("quickstart-briefing")?.scrollIntoView({ behavior: paperScrollBehavior(), block: "start" })); };
  return <main className="page-shell shell quickstart-v2">
    <section className="quickstart-hero" aria-labelledby="quickstart-title">
      <div className="quickstart-hero-copy">
        <div className="quickstart-kicker"><span className="quickstart-live-dot" /> Quick Start</div>
        <h1 id="quickstart-title">Learn the mat.<br /><em>Make it loud.</em></h1>
        <p className="quickstart-hero-lede">Try one turn or play a guided fight against the Crash Test Dummy.</p>
        <QuickstartHeroActions readBriefing={readBriefing} />
      </div>
      <div className="quickstart-hero-visual"><div className="quickstart-hero-frame"><img src={headerQuickstartUrl} alt="A fighter chases a coupon-carrying ferret while an inspector tries to restore order" fetchPriority="high" decoding="async" /></div></div>
    </section>

    {/* The briefing as a stepper: one step a page, left/right (owner: an app moves sideways, not down). */}
    <section className="quickstart-stepper" id="quickstart-briefing" aria-label="The briefing, step by step">
      <PageTabs id="quickstart" label="Briefing topics" tabs={QUICKSTART_STEPS} value={step} onChange={turnTo} nameCurrent>
        {step === "first-turn" && <FirstTurnPractice />}
        {step === "modes" && <>
        <section className="quickstart-mode-section" aria-labelledby="mode-picker-title">
          <div className="quickstart-section-intro"><div><span className="eyebrow">Choose your table</span><h2 id="mode-picker-title">Four ways to start the story.</h2></div><p>Every mode uses the same core language. Pick the amount of chaos your table can responsibly file today.</p></div>
          <div className="quick-mode-grid">{QUICKSTART_MODES.map((mode) => <ModeCard key={mode.id} mode={mode} action="Open mode brief" onSelect={() => setSelectedMode(mode)} />)}</div>
        </section>
        </>}
        {step === "setup" && <>
        <section className="golden-rule-card quick-golden paper-stack"><div><span className="eyebrow">The table agreement</span><h2>The card wins.</h2></div><p>{GOLDEN_RULE}</p><span className="golden-stamp" aria-hidden="true">!</span></section>
        <QuickstartSetup steps={setup} onPlay={() => goTo("playtest")}><PhoneFold title="Build the starter deck" hint="15 cards, with examples"><StarterDeckLesson jabArt={starterJabArtUrl} guardArt={highGuardArtUrl} /></PhoneFold></QuickstartSetup>
        </>}
        {step === "round" && <>
        <section className="quick-section interactive-round quickstart-step-block" id="quickstart-round"><div className="quickstart-step-heading"><span className="step-stamp">02</span><div><span className="eyebrow">Play the round</span><h2>Honor once. Then each player completes I.Y.A.H.</h2><p className="round-clarifier">{ROUND_STRUCTURE_SUMMARY}</p></div><span className="quickstart-step-status">ONE LOOP<br />FIVE BEATS</span></div><div className="quick-phases">{CANONICAL_PHASES.map((phase, index) => <button className={selectedPhase === index ? "active" : ""} onClick={() => setSelectedPhase(index)} key={phase.name}><span>{phase.letter}</span><div><small>{index === 0 ? "Once per round" : "Each player"}</small><h3>{phase.name}</h3><p>{phase.text}</p></div></button>)}</div><article className="phase-explainer paper-stack"><div><span className="phase-explainer-letter">{CANONICAL_PHASES[selectedPhase].letter}</span><div><span className="eyebrow">{CANONICAL_PHASE_DETAILS[selectedPhase].when}</span><h3>{CANONICAL_PHASE_DETAILS[selectedPhase].name}</h3><p>{CANONICAL_PHASE_DETAILS[selectedPhase].who}</p></div></div><PhoneFold title={`${CANONICAL_PHASE_DETAILS[selectedPhase].name}, step by step`} hint={`${CANONICAL_PHASE_DETAILS[selectedPhase].steps.length} steps`}><ol>{CANONICAL_PHASE_DETAILS[selectedPhase].steps.map((step) => <li key={step}>{step}</li>)}</ol></PhoneFold><blockquote>{CANONICAL_PHASE_DETAILS[selectedPhase].quip}</blockquote></article></section>
        </>}
        {step === "combat" && <>
        <section className="combat-primer paper-stack quickstart-step-block"><div className="combat-copy"><span className="eyebrow">Combat</span><h2>Attack a zone. Let everybody interfere.</h2><PhoneFold title="The attack, step by step" hint={`${COMBAT_SEQUENCE.length} steps`}><ol>{COMBAT_SEQUENCE.map((step) => <li key={step}>{step}</li>)}</ol></PhoneFold></div><div className="formula-card"><span>Final combat formula</span><p>{COMBAT_FORMULA_TEXT}</p></div><PhoneFold title="A worked example" hint="one attack, every number"><CombatExample /></PhoneFold></section>
        </>}
        {step === "win" && <>
        <section className="quick-footer-card paper-stack"><div><span className="eyebrow">The whole game</span><h2>Fight → focus → stronger cards → belt tasks → win.</h2><p>Need every edge case? The complete online rulebook stays one click away.</p></div><button className="button primary" onClick={() => goTo("rules")}>Open the full rules</button></section>
        </>}
      </PageTabs>
    </section>
    <p className="quickstart-guide-link"><a href={serializeRoute({ page: "settings", tab: "play", setting: "guided-tours" })} className="button ghost">Guided tours in Settings</a></p>
    {selectedMode && <DetailModal eyebrow={`${selectedMode.players} · ${selectedMode.fighters}`} title={selectedMode.title} onClose={() => setSelectedMode(null)} accent={selectedMode.id === "tag-team" ? "green" : "red"}><p className="modal-lede">{selectedMode.detail}</p><div className="modal-win"><span>How to win</span><strong>{selectedMode.win}</strong></div>{selectedMode.notes.length > 0 && <ul className="modal-list">{selectedMode.notes.map((note) => <li key={note}>{note}</li>)}</ul>}</DetailModal>}
  </main>;
}

function BackstoryView({ goTo }: { goTo: (view: ViewId) => void }) {
  return <StoryPage art={headerBackstoryUrl} goldenRule={GOLDEN_RULE} onPlay={() => goTo("quickstart")} />;
}

export { BackstoryView, QuickStartView };
