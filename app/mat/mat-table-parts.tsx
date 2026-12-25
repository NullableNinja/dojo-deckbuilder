// Pieces of the table mat (app/mat/match-table.tsx) that draw one thing from what the mat hands them: the score bar, the
// beat cue, the action pill under the hand, the stage behind the fighters, the utilities bar, the equip sheet and the
// phone's Upgrade desk. No state of the match lives here.
import { useRef, type ComponentProps, type CSSProperties } from "react";
import { DeckRiffle } from "./deck-shuffle";
import { MatSlotStrip } from "./mat-slot-strip";
import { useSheetTabTrap } from "./sheet-tab-trap";
import { ASCEND_STATIONS, findInstance } from "./mat-view.ts";
import { HudFighter } from "./mat-hud";
import { BeltCheck } from "./mat-ascend-desk";
import { DurabilityStamp } from "./durability-parts";
import { CarePackageStamp } from "../play/care-package-parts";
import { beltRequirements } from "../career/belt-progress.ts";
import type { useMatTimers } from "./use-mat-timers";
import type { PhoneDeskProps } from "./phone-desk";
import { AutoButton, type useAutoSeat } from "./auto-battle-ui";
import { CardPicture, DockRow, HabitChip, OfferChip, TargetChips, bossTitle, dockButtons, dockExtras, dockLabel, phaseWord, type DeskView, type MatCard } from "./mat-parts";
import type { EngineAction, EngineGame, EngineSeat } from "./engine-session.ts";
import type { stageDress } from "./mat-table-view.ts";

type PillProps = {
  game: EngineGame;
  seat: number;
  phase: Parameters<typeof phaseWord>[1];
  selected: Parameters<typeof dockLabel>[2];
  handChoice: Parameters<typeof dockLabel>[3];
  buttons: ReturnType<typeof dockButtons>;
  extras: ReturnType<typeof dockExtras>;
  still: boolean;
  slots: Omit<ComponentProps<typeof MatSlotStrip>, "area" | "layout">;
};

/** The pill under the hand on wide screens: the hand's counters, what the phase asks, and every move that is legal now. */
export function ActionPill({ game, seat, phase, selected, handChoice, buttons, extras, still, slots }: PillProps) {
  const human = game.players[seat];
  return <nav className={`qd-action-pill pill-${phase}`} aria-label="Next legal action">
    <dl className="qd-hand-counters" aria-label="Hand counters"><div><dt>Deck</dt><dd>{human.deck.length}</dd><DeckRiffle events={game.events} seat={seat} still={still} /></div><div><dt>Discard</dt><dd>{human.discard.length}</dd></div><div><dt>Attacks</dt><dd>{human.attackCount ?? 0}</dd></div><div><dt>Practice</dt><dd>{human.practiceUsed ? "Used" : "Ready"}</dd></div><div className="is-focus"><dt>Focus</dt><dd>{human.focus}</dd></div></dl>
    <p className="qd-action-pill-status"><span>{phaseWord(game, phase)}</span><b>{dockLabel(game, phase, selected, handChoice, seat)}</b></p>
    <DockRow className="qd-action-pill-buttons" buttons={buttons} prefix="qd-pill" />
    {extras.answers.length > 0 && <div className="qd-action-pill-extras" role="group" aria-label="Equipment and Combos you can use now">{extras.answers.map((extra) => <button type="button" onClick={extra.run} key={extra.id} title={extra.title}><span>{extra.kicker}</span><b>{extra.label}</b></button>)}</div>}
    {extras.exhausts.length > 0 && <div className="qd-action-pill-extras" role="group" aria-label="Available Equipment actions">{extras.exhausts.map((extra) => <button type="button" onClick={extra.run} key={extra.id} title={extra.title}><span>{extra.kicker}</span><b>{extra.label}</b></button>)}</div>}
    {extras.combos.length > 0 && <div className="qd-action-pill-extras" role="group" aria-label="Learned Combos you can use now">{extras.combos.map((extra) => <button type="button" className="is-combo" onClick={extra.run} key={extra.id} title={extra.title} aria-label={`Use Combo: ${extra.label}. ${extra.kicker}. ${extra.warning ? `${extra.warning}. ` : ""}${extra.title ?? ""}`}><span>{extra.kicker}</span><b>{extra.label}</b>{extra.warning && <small className="combo-warning">{extra.warning}</small>}</button>)}</div>}
    {extras.offers.length > 0 && <div className="qd-action-pill-extras" role="group" aria-label="Combo offer waiting">{extras.offers.map((extra) => <OfferChip key={extra.id} chip={extra} />)}</div>}
    {extras.scene.length + extras.habits.length > 0 && <div className="qd-action-pill-extras" role="group" aria-label="Other actions">{extras.scene.map((extra) => <button type="button" className="is-scene" onClick={extra.run} key={extra.id} title={extra.title} aria-label={`Use the scene: ${extra.label}. ${extra.title ?? ""}`}><span>{extra.kicker}</span><b>{extra.label}</b></button>)}{extras.habits.map((chip) => <HabitChip key={chip.id} chip={chip} />)}</div>}
    <MatSlotStrip area="actions" {...slots} layout="table" />
  </nav>;
}

/** The painted stage behind the fighters: the place's backdrop when it has one, else curtains and a floor. */
export function MatStage({ dress }: { dress: ReturnType<typeof stageDress> }) {
  const { worldVariant, backdropUrl, illustrated } = dress;
  return <div className={`mat-stage${illustrated ? " has-backdrop" : ""}`} aria-hidden="true">
    {backdropUrl && <img key={backdropUrl} src={backdropUrl} alt="" decoding="async" />}
    <span className="mat-stage-burst" />
    {worldVariant && <span className="mat-stage-world-note">{worldVariant.replace(/-/g, " ").replace(/^./, (letter) => letter.toUpperCase())}</span>}
    {!illustrated && <>
      <span className="mat-stage-curtain mat-stage-curtain--left" />
      <span className="mat-stage-curtain mat-stage-curtain--right" />
      <span className="mat-stage-floor" />
    </>}
  </div>;
}

type UtilitiesProps = {
  game: EngineGame;
  over: boolean;
  auto: ReturnType<typeof useAutoSeat>;
  sound: { enabled: boolean; toggle: () => void };
  /** The phone mat fits this screen, so the menu offers it back. */
  phoneFits: boolean;
  openDesk: (view: DeskView) => void;
  openLog: () => void;
  backToPhone: () => void;
  /** Look up a rule or card, when the match can be put down and picked up again. */
  reference?: () => void;
  leave: () => void;
  /** Leaving asks first (a sheet), so the button says it opens a dialog. */
  leaveAsks: boolean;
};

/** The mat's tools beside the hand toggle (wide screens): one More menu, the Auto button and the rules version. */
/** The desk mat's first Tab stop, hidden until focused: it jumps to More at the mat's foot, where Leave the mat and
 *  the logs are, past every card on the table (A11Y-D32). The phone mat's Menu is already its first stop. A button,
 *  not a link: the app routes by the address's #. */
export function MatSkipLink() {
  const toMenu = () => [...document.querySelectorAll<HTMLElement>("[data-mat-menu]")].find((menu) => menu.getClientRects().length > 0)?.focus();
  return <button type="button" className="skip-link" onClick={toMenu}>Skip to mat menu</button>;
}

export function MatUtilities({ game, over, auto, sound, phoneFits, openDesk, openLog, backToPhone, reference, leave, leaveAsks }: UtilitiesProps) {
  const moreMenu = useRef<HTMLDetailsElement>(null);
  /** Picking from "More" folds the menu away (left open, it covers Market and Leave the mat) and leaves focus on "More",
   * so a dialog opened from it hands focus back there. */
  const fromMoreMenu = (run: () => void) => () => {
    const menu = moreMenu.current;
    if (menu) { menu.open = false; menu.querySelector("summary")?.focus({ preventScroll: true }); }
    run();
  };
  return <footer className="qd-mat-utilities" aria-label="Quick Duel utilities">
    {/* W1-04: one menu holds the mat's tools, so only More and Auto share the bar's column and nothing spills over the
        phase word, the coach line, Loadout or Combos. Market is also on the Ascend dock, where it is used. */}
    <details className="qd-mat-more" ref={moreMenu}><summary data-mat-menu="">More</summary><div className="qd-mat-more__menu"><button type="button" onClick={fromMoreMenu(() => openDesk("market"))}>Market</button>{reference && <button type="button" onClick={fromMoreMenu(reference)}>Look up a rule or card</button>}<button type="button" onClick={fromMoreMenu(openLog)}>Fight log</button><button type="button" onClick={fromMoreMenu(() => openDesk("belt"))}>Belt ledger</button><button type="button" className="qd-sound-toggle" aria-pressed={sound.enabled} title={sound.enabled ? "Sound on (Paper Foley)" : "Sound off"} onClick={sound.toggle}><span className="qd-sound-icon" aria-hidden="true">{sound.enabled ? "♪" : "×"}</span><span className="qd-sound-label">{sound.enabled ? "Sound on" : "Sound off"}</span></button>{phoneFits && <button type="button" onClick={fromMoreMenu(backToPhone)}>Back to phone mat</button>}<button type="button" onClick={fromMoreMenu(leave)} aria-haspopup={leaveAsks ? "dialog" : undefined}>Leave the mat</button></div></details>{!over && <AutoButton auto={auto} variant="desk" />}
    <span className="qd-mat-rules">Rules {game.definition.rulesVersion} · engine</span>
  </footer>;
}

type EquipProps = { game: EngineGame; choices: EngineAction[]; onPick: (action: EngineAction) => void; onKeep: () => void };

/** Equipping over a full set of Hands discards Weapons; the sheet asks which (owner decision 17). Tab stays inside it. */
export function EquipChoiceSheet({ game, choices, onPick, onKeep }: EquipProps) {
  const sheet = useRef<HTMLElement>(null);
  useSheetTabTrap(sheet);
  return <div className="qd-choice" role="presentation"><section ref={sheet} className="qd-choice__sheet tone-action" role="dialog" aria-modal="true" aria-labelledby="equip-choice-title" aria-describedby="equip-choice-prompt">
    <header className="qd-choice__head"><div><span className="qd-choice__eyebrow">Two Hands, no more</span><h2 id="equip-choice-title">Make room for {findInstance(game, choices[0].cardId!)?.name}</h2><p id="equip-choice-prompt">Your Hands are full. Equipping this Weapon discards {choices.length > 1 ? "the Weapon you choose" : "the Weapon below"} first.</p></div></header>
    <div className="qd-choice__options has-cards">{choices.map((action, index) => { const replaced = (action.replaceCardIds ?? []).map((id) => findInstance(game, id)).filter(Boolean) as MatCard[]; return <button type="button" className="is-card" autoFocus={index === 0} key={(action.replaceCardIds ?? []).join("+") || index} onClick={() => onPick(action)}>
      {replaced[0] && <span className="qd-choice__art"><CardPicture card={replaced[0]} lazy={false} /></span>}
      <span className="qd-choice__text"><span className="qd-choice__kind">Discard and equip</span><b>{replaced.map((card) => card.name).join(" + ") || "Weapon"}</b><small>Discarded to free its Hands</small></span>
    </button>; })}</div>
    <footer className="qd-choice__secondary"><button type="button" onClick={onKeep}>Keep my Weapons</button></footer>
  </section></div>;
}

type HudProps = {
  game: EngineGame;
  seat: number;
  opponent: EngineSeat;
  agentName: string;
  kicker?: string;
  opponentTitle?: string;
  crowd: boolean;
  targetSeat: number;
  incomingAttacker: number | null;
  onTarget: (seat: number) => void;
  /** House rules this match plays under, stamped under the round. */
  wearOn: boolean;
  assisted: boolean;
  still: boolean;
};

/** The score bar over the wide mat: both fighters, the round and its house-rule stamps, and a Free-for-All's targets. */
export function DeskHud({ game, seat, opponent, agentName, kicker, opponentTitle, crowd, targetSeat, incomingAttacker, onTarget, wearOn, assisted, still }: HudProps) {
  return <header className="playtest-topbar battle-versus-hud">
    <HudFighter game={game} seat={game.players[seat]} side="player" title={agentName} kicker={kicker} />
    <div className="versus-center"><span>ROUND</span><b>{game.round}</b>{(wearOn || assisted) && <div className="versus-wear">{wearOn && <DurabilityStamp size="sm" />}{assisted && <CarePackageStamp size="sm" />}</div>}</div>
    <HudFighter game={game} seat={opponent} side="ai" title={opponent.isBoss ? bossTitle(game) : opponentTitle ?? (crowd ? "TARGET" : "COMPUTER")} kicker={opponentTitle ? "OPPONENT" : undefined} />
    {/* The opponent's draw pile has no box on the table: their riffle hangs under their side of the score bar. */}
    <span className="battle-hud-deck battle-hud-deck--ai"><DeckRiffle events={game.events} seat={opponent.id} size="small" still={still} /></span>
    {/* Free-for-All: every opponent as a chip hanging under the score bar, always on screen; tap one to target it. */}
    {crowd && <TargetChips game={game} me={seat} target={targetSeat} attacker={incomingAttacker} onTarget={onTarget} />}
  </header>;
}

type Beat = NonNullable<ReturnType<typeof useMatTimers>["vfx"]>;

/** The beat on screen: its cue word over the arena, a promotion's certificate, and the line read to screen readers. */
export function BeatCue({ vfx }: { vfx: Beat }) {
  return <><div className="playtest-vfx-layer" aria-hidden="true"><div className={`playtest-vfx-cue playtest-vfx-cue--combat playtest-vfx-cue--${vfx.tone}${vfx.accent ? ` arena-cue arena-cue--${vfx.accent}` : ""}`} style={{ "--cue-scale": vfx.cueScale ?? 1, "--beat-ms": `${vfx.ms ?? 1100}ms` } as CSSProperties} key={vfx.id}><strong>{vfx.cue}</strong><small>{vfx.announcement}</small></div>{vfx.promotion && <div className={`playtest-belt-promotion playtest-belt-promotion--${vfx.promotion.side === "human" ? "player" : "ai"}`} key={`promotion-${vfx.id}`}><span>{vfx.promotion.side === "human" ? "CERTIFICATION APPROVED" : "OPPONENT FILING"}</span><strong>{vfx.promotion.belt} BELT</strong><small>{vfx.promotion.previous} → {vfx.promotion.belt}</small></div>}</div><div className="playtest-vfx-announcer" role="status" aria-live="polite">{vfx.announcement}</div></>;
}

type PhoneDeskOptions = {
  view: DeskView;
  game: EngineGame;
  seat: number;
  phase: string;
  legal: EngineAction[];
  act: (action: EngineAction) => void;
  deskAct: (action: EngineAction) => void;
  setDeskView: (view: DeskView | null) => void;
  inspect: (card: MatCard) => void;
};

/** The Upgrade desk as the phone shows it; the Combo and Belt steps are the table's own stations. */
export function phoneDeskPropsFor({ view, game, seat, phase, legal, act, deskAct, setDeskView, inspect }: PhoneDeskOptions): PhoneDeskProps {
  const human = game.players[seat];
  const pass = legal.find((action) => action.type === "pass");
  const promote = phase === "player-ascend" ? legal.find((action) => action.type === "promote") : undefined;
  const recover = phase === "player-ascend" ? legal.find((action) => action.type === "recover-training-stripe") : undefined;
  const req = beltRequirements(game, human);
  const live = game.activePlayer === seat && game.phase === "Ascend";
  return {
    view, stations: ASCEND_STATIONS, live, focus: human.focus,
    market: game.market.map((card) => ({ card, price: game.purchaseCost(human, card), buy: legal.find((action) => action.type === "purchase" && action.cardId === card.instanceId) ?? null })),
    belt: <BeltCheck game={game} seat={human} req={req} live={live} promote={promote} recover={recover} onAct={deskAct} />,
    beltNote: req.ready ? "promote now" : recover ? "heal ready" : "requirements",
    promote: promote && req.next ? { label: `Promote to ${req.next.name} Belt →`, open: () => setDeskView("belt") } : null,
    onView: setDeskView, onBuy: deskAct, onInspect: inspect,
    onFinish: pass && phase === "player-ascend" ? () => { setDeskView(null); act(pass); } : null,
    onClose: () => setDeskView(null),
  };
}
