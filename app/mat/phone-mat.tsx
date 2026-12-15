// The game mat on a phone, built for one thumb in portrait. From the top:
//   top bar  · the round and where the turn stands (Initiate › Yell › Ascend), the menu and the fight log
//   them     · the opponent's strip: HP, Focus, stats, statuses and the cards they hold
//   arena    · both fighters facing off on the scene, the High / Mid / Low bands, the clash and its result
//   you      · your strip: HP, Focus, stats, Combos, deck and discard
//   hand     · a fan along the bottom; a tap stands a card up to read, a swipe up (or the dock button) plays it,
//              and sliding a finger along the fan flips through it
//   dock     · the next action in the thumb zone, with the alternatives beside it
// While Auto plays the seat (app/mat/auto-battle-ui.tsx), the AUTO button in the top bar lights up, the hand stays on
// screen dimmed (a tap reads a card; the card Auto picks stands up out of the fan before it is played) and the dock
// becomes the Take over bar.
// The table (app/mat/match-table.tsx) owns the session and every decision; this file is only a layout.
// Designed from how phone card games handle a hand (docs/phone-mat.md): cards big enough to hit, the legal ones
// raised and lit, a read step before a play so a card is never played by accident, and the clash in the middle.
import { useModalDialog } from "../ui/modal-dialog";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { artistUrl, facingProps, fighterIllustrationUrl, presentationSlug } from "../cards/card-art";
import type { EngineCard } from "./clash-engine.ts";
import type { EngineAction, EngineGame, EnginePending, EngineSeat } from "./engine-session.ts";
import { ComboChip, DockButton, MomentumMeter, OfferChip, OpponentRing, PHASE_WORD, StatGlyph, bossTitle, healthTier, hpValueText, useHpTrail, type DeskView, type MatButton, type MatCard, type MatExtras, type Vfx } from "./mat-parts";
import { seatStats, statusLabels, type Exchange, type MatPhase, type PreviewLine } from "./mat-view.ts";
import cardPlaceholderUrl from "../assets/art/card-placeholder-v2.webp";
import { DurabilityStamp, useWearTable, WearGlyph } from "./durability-parts";
import { carePackageOn } from "../play/care-package";
import { CarePackageStamp } from "../play/care-package-parts";
import { DeckRiffle } from "./deck-shuffle";
import { AutoButton, AutoTakeOverBar, type AutoSeat } from "./auto-battle-ui";
import { handReasons } from "./why-chip.ts";
import "./phone-mat.css";
import { saveStorage } from "../platform/save-store.ts";
import { saveKey } from "../platform/save-manifest.ts";
import { MatSlotStrip } from "./mat-slot-strip";
import type { MatSlotProps } from "./mat-slots";
import { PhoneArena } from "./phone-arena";
import { PhoneHandFan } from "./phone-hand-fan";

// ---------- Which layout ----------

const LAYOUT_KEY = saveKey("paper-fu-mat-layout");
/** Phones in portrait, and phones on their side (short and touch-driven). */
const PHONE_QUERY = "(max-width: 720px), (max-height: 520px) and (pointer: coarse)";
type MatLayout = "auto" | "table";

function readLayout(): MatLayout {
  try { return saveStorage.getItem(LAYOUT_KEY) === "table" ? "table" : "auto"; } catch { /* storage blocked or the record unreadable: use the fallback */ return "auto"; }
}

/** Whether the mat is drawn as the phone mat: on a phone-sized screen, unless the player chose the full table there. */
export function usePhoneMat() {
  const media = () => typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(PHONE_QUERY) : null;
  const [fits, setFits] = useState(() => media()?.matches ?? false);
  const [layout, setLayoutState] = useState<MatLayout>(readLayout);
  useEffect(() => {
    const query = media();
    if (!query) return;
    const update = () => setFits(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  const setLayout = (next: MatLayout) => {
    try { saveStorage.setItem(LAYOUT_KEY, next); } catch { /* storage blocked: the choice lasts this visit */ }
    setLayoutState(next);
  };
  return { phone: fits && layout === "auto", fits, setLayout };
}

// ---------- Props ----------

export type PhoneHand = {
  cards: EngineCard[];
  selectedId: string | null;
  select: (instanceId: string | null) => void;
  enabled: (card: EngineCard) => boolean;
  hint: (card: EngineCard) => string | undefined;
  preview: (card: EngineCard) => PreviewLine | null;
  play: (card: EngineCard) => void;
  answering: EnginePending["kind"] | null;
  heading: string;
};

export type PhoneMatProps = {
  briefing?: ReactNode;
  /** The Boss's telegraph (app/mat/boss-telegraph.tsx), above the Boss's strip; absent in a match with no encounter. */
  telegraph?: ReactNode;
  game: EngineGame;
  me: EngineSeat;
  them: EngineSeat;
  phase: MatPhase;
  names: { me: string; meKicker?: string; them: string; themKicker?: string };
  crowd: { on: boolean; attacker: number | null; target: (seat: number) => void };
  hand: PhoneHand;
  dock: { status: string; buttons: MatButton[]; extras: MatExtras; tags: { action: EngineAction; name: string; hp: string | null }[]; tag: (action: EngineAction) => void };
  arena: { incoming: EngineCard | null; exchange: Exchange | null; latest: string | null; coach: string | null; takeTheHit: PreviewLine | null; thinking: string | null; vfx: Vfx | null; location: MatCard | null };
  open: { inspect: (card: MatCard) => void; loadout: (seat: number) => void; /** Known Combos (the strip's Combos chip). */ combos: (seat: number) => void; desk: (view: DeskView) => void; log: () => void; exit: () => void; tableLayout: () => void };
  sound: { on: boolean; toggle: () => void };
  over: boolean;
  still: boolean;
  /** Auto battle for this seat (app/mat/auto-battle-ui.tsx useAutoSeat); absent where Auto is never offered. */
  auto?: AutoSeat;
  /** What the mat's plug-in slots (app/mat/mat-slots.ts) are given; absent on a mat that offers none. */
  slots?: MatSlotProps;
};

// ---------- The mat ----------

export function PhoneMat(props: PhoneMatProps) {
  const { game, me, them, phase, hand, over, still, auto } = props;
  const [menu, setMenu] = useState<"menu" | "phase" | null>(null);
  const wearOn = useWearTable() === "on";
  const autoOn = Boolean(auto?.style);
  const selected = !autoOn && hand.selectedId ? hand.cards.find((card) => card.instanceId === hand.selectedId) ?? null : null;
  return <div className={`phone-mat phase-${phase}${selected ? " has-stand" : ""}${hand.answering && !autoOn ? ` is-answering is-answering--${hand.answering}` : ""}${over ? " is-over" : ""}${still ? " is-still" : ""}${autoOn ? " is-auto" : ""}`}>
    <PhoneTopBar round={game.round} phase={phase} over={over} wear={wearOn} assist={carePackageOn(game.definition)} onMenu={() => setMenu("menu")} onPhase={() => setMenu("phase")} onLog={props.open.log} auto={auto && !over ? <AutoButton auto={auto} variant="phone" /> : null} />
    {props.briefing && <div className="pm-briefing">{props.briefing}</div>}
    {props.crowd.on && <div className="pm-ring"><OpponentRing game={game} me={me.id} target={them.id} attacker={props.crowd.attacker} onTarget={props.crowd.target} /></div>}
    {props.slots && <MatSlotStrip area="hud" {...props.slots} />}
    {props.telegraph}
    <PhoneHud game={game} seat={them} side="ai" name={props.names.them} kicker={props.names.themKicker} still={still} onLoadout={() => props.open.loadout(them.id)} />
    <PhoneArena {...props.arena} game={game} me={me} them={them} selected={selected} selectedPreview={selected ? hand.preview(selected) : null} still={still} onInspect={props.open.inspect} onLoadout={props.open.loadout} onLog={props.open.log} />
    <PhoneHud game={game} seat={me} side="player" name={props.names.me} kicker={props.names.meKicker} onLoadout={() => props.open.loadout(me.id)} onCombos={() => props.open.combos(me.id)} />
    {!over && <PhoneHandFan hand={hand} why={handReasons(game, me.id)} still={still} deck={me.deck.length} discard={me.discard.length} riffle={<DeckRiffle events={game.events} seat={me.id} still={still} />} onInspect={props.open.inspect} auto={autoOn ? { pickId: auto!.pickId } : null} />}
    {!over && !autoOn && props.slots && <MatSlotStrip area="actions" {...props.slots} />}
    {!over && (autoOn ? <footer className="pm-dock pm-dock--auto" aria-label="Auto is playing your seat"><AutoTakeOverBar auto={auto!} variant="phone" /></footer>
      : <PhoneDock {...props.dock} phase={phase} coach={phase === "ai-ready" || !props.arena.coach ? null : selected ? "Tap Read for the card’s full rule, or swipe sideways to compare." : props.arena.coach} />)}
    <PhoneMenu open={menu !== null} explain={menu === "phase"} phase={phase} onClose={() => setMenu(null)} {...props.open} sound={props.sound} wear={wearOn} assist={carePackageOn(game.definition)} meId={me.id} themId={them.id} canDesk={phase === "player-ascend"} />
  </div>;
}

// ---------- Top bar ----------

const STEPS: { phase: MatPhase; label: string; short: string }[] = [
  { phase: "player-initiate", label: "Initiate", short: "Prep" },
  { phase: "player-yell", label: "Yell", short: "Attack" },
  { phase: "player-ascend", label: "Ascend", short: "Upgrade" },
];
const PHASE_HELP: Record<MatPhase, string> = {
  "player-initiate": "Prepare your fighter. Tag before equipping, then move on to Yell when ready.",
  "player-yell": "Attack, practice a Defense for Focus, or play a legal support card. Ascend when you’re finished.",
  "player-ascend": "Spend Focus in the Market, check whether you can promote, then finish your turn.",
  "defense-window": "Answer the open choice. When an attack is incoming, match its lane with a legal Defense or take the hit.",
  "reversal-window": "Choose a legal counterattack or decline the Reversal.",
  "ai-ready": "The other seat is playing. You can inspect your hand while it goes.",
};

function PhoneTopBar({ round, phase, over, wear, assist, onMenu, onPhase, onLog, auto }: { round: number; phase: MatPhase; over: boolean; wear: boolean; assist: boolean; onMenu: () => void; onPhase: () => void; onLog: () => void; auto?: ReactNode }) {
  const yourTurn = STEPS.some((step) => step.phase === phase);
  const reacting = phase === "defense-window" || phase === "reversal-window";
  return <header className={`pm-top${auto ? " has-auto" : ""}`}>
    <div className="pm-brand"><img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width="30" height="30" /><b>Dojo <span>Deckbuilder</span></b></div>
    <button type="button" className="pm-icon pm-menu-button" onClick={onMenu} aria-haspopup="dialog" aria-label="Mat menu"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg><small>Menu</small></button>
    <div className="pm-turn" aria-live="polite">
      <b className="pm-round" aria-label={`Round ${round}`}><small>Round</small>{round}</b>
      {wear && <span className="pm-wear" role="note" aria-label="House rule: Durability is on" title="House rule: Durability is on"><WearGlyph /><small aria-hidden="true">Wear</small></span>}
      {assist && <span className="pm-assist" role="note" aria-label="Assist: Care Package used" title="Assist: Care Package used"><small aria-hidden="true">Care</small></span>}
      {over ? <span className="pm-turn-word">Match over</span>
        : yourTurn ? <ol className="pm-steps" aria-label="Your turn">{STEPS.map((step) => <li key={step.phase} aria-current={step.phase === phase ? "step" : undefined}>{step.phase === phase ? <button type="button" aria-label={`Explain ${step.label}`} aria-haspopup="dialog" onClick={onPhase}>{step.short}</button> : step.short}</li>)}</ol>
        : <span className={`pm-turn-word${reacting ? " is-window" : ""}`}>{reacting ? `Your ${PHASE_WORD[phase].toLowerCase()}` : "Opponent's turn"}</span>}
    </div>
    {auto && <div className="pm-auto">{auto}</div>}
    <button type="button" className="pm-icon pm-log-button" onClick={onLog} aria-label="Fight log"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z M9 8h6M9 12h6M9 16h3" /></svg><small>Log</small></button>
  </header>;
}

// ---------- Fighter strips ----------

function PhoneHud({ game, seat, side, name, kicker, still, onLoadout, onCombos }: { game: EngineGame; seat: EngineSeat; side: "player" | "ai"; name: string; kicker?: string; still?: boolean; onLoadout: () => void; onCombos?: () => void }) {
  const fighter = seat.character as MatCard;
  const belt = game.definition.progression.belts[seat.beltIndex];
  const stats = seatStats(game, seat);
  const statuses = statusLabels(seat, game, Infinity);
  const percent = Math.max(0, Math.min(100, seat.hp / Math.max(1, seat.maxHp) * 100));
  const { trail, healed, hurt } = useHpTrail(percent);
  const portrait = fighterIllustrationUrl(fighter) ?? artistUrl(fighter) ?? cardPlaceholderUrl;
  const who = side === "player" ? "You" : seat.isBoss ? "Boss" : "Opponent";
  // A Boss's strip names the Boss; the stage ("Rival · stage 1 of 3") is its small line (mobile audit modes-13).
  const title = fighter.name;
  const seatLabel = seat.isBoss ? bossTitle(game) : side === "player" ? `You${name !== title ? ` · ${name}` : kicker ? ` · ${kicker}` : ""}` : name === "Computer" ? "CPU" : name === title ? kicker ?? "Opponent" : name;
  return <section data-tour={side === "player" ? "hud-self" : "hud-opponent"} className={`pm-hud pm-hud--${side} hp-tier-${healthTier(seat.hp, seat.maxHp)}${seat.isBoss ? " is-boss" : ""}`} aria-label={`${who}: ${fighter.name}, ${hpValueText(seat.hp, seat.maxHp)}, ${seat.focus} Focus, ${belt.name} Belt`}>
    <button type="button" className={`pm-hud-portrait${hurt ? " is-hurt" : ""}`} key={hurt} onClick={onLoadout} aria-haspopup="dialog" aria-label={`${fighter.name}: stats and loadout${statuses.length ? `, ${statuses.length} active effects` : ""}${game.comboRules ? ", Combos known" : ""}`}>
      <img src={portrait} alt="" decoding="async" {...facingProps(portrait)} />
      <small className="pm-portrait-label" aria-hidden="true">Stats</small>
      <b className="pm-belt" data-belt={presentationSlug(belt.name)}>{belt.name}</b>
    </button>
    <p className="pm-hud-name" title={title}><b>{title}</b>{seatLabel && <small>{seatLabel}</small>}</p>
    <div className="pm-hud-main">
      <div className="pm-hp" role="progressbar" aria-label={`${fighter.name} health`} aria-valuemin={0} aria-valuemax={seat.maxHp} aria-valuenow={seat.hp} aria-valuetext={hpValueText(seat.hp, seat.maxHp)}>
        <i className="pm-hp-trail" style={{ width: `${trail}%` }} />
        <i className="pm-hp-fill" style={{ width: `${percent}%` }} />
        {healed > 0 && <i key={healed} className="pm-hp-heal" />}
        <strong>{seat.hp}/{seat.maxHp} HP</strong>
      </div>
      <div className="pm-hud-row">
        {([["ATK", stats.atk], ["DEF", stats.def], ["SPD", stats.speed]] as const).map(([stat, value]) => <span className="pm-stat" key={stat} title={stat}><StatGlyph stat={stat} /><b>{value}</b><small className="sr-only">{stat}</small></span>)}
        {seat.equipment.length > 0 && <span className="pm-stat pm-stat--gear" title="Equipment">⚙<b>{seat.equipment.length}</b></span>}
        {statuses.slice(0, 2).map((status) => <span className="pm-status" key={status}>{status}</span>)}
        {statuses.length > 2 && <span className="pm-status">{statuses.length} effects</span>}
      </div>
      <MomentumMeter game={game} seat={seat} compact />
      {seat.roster && <ol className="pm-roster" aria-label="Team">{seat.roster.map((entry, index) => {
        const active = index === seat.activeIndex;
        const card = entry.character as MatCard;
        const state = entry.knockedOut ? "K.O." : active ? "Active" : "On bench";
        return <li key={index} className={`${active ? "is-active" : ""}${entry.knockedOut ? " is-ko" : ""}`}>
          <img src={fighterIllustrationUrl(card) ?? artistUrl(card) ?? cardPlaceholderUrl} alt="" />
          <span className="sr-only">{card.name} · {state}</span>
          {(entry.knockedOut || active) && <span aria-hidden="true" className="pm-roster-state">{entry.knockedOut ? "×" : "•"}</span>}
        </li>;
      })}</ol>}
    </div>
    <div className="pm-hud-side">
      <b className="pm-focus" aria-hidden="true"><StatGlyph stat="FP" /><span>{seat.focus}</span><small>FOCUS</small></b>
      {side === "ai" ? <span className="pm-their-hand" aria-label={`${seat.hand.length} cards in hand`}><b>{seat.hand.length} cards</b><DeckRiffle events={game.events} seat={seat.id} size="small" still={Boolean(still)} /></span>
        : onCombos && <ComboChip game={game} seat={seat} onOpen={onCombos} className="pm-combos" />}
    </div>
  </section>;
}

// ---------- Dock ----------

function PhoneDock({ status, buttons, extras, tags, tag, phase, coach }: PhoneMatProps["dock"] & { phase: MatPhase; coach: string | null }) {
  const chips = [...extras.answers, ...extras.exhausts];
  const shown = buttons.filter((button) => button.tone !== "cancel");
  const railRef = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(0);
  const chipCount = chips.length + tags.length + extras.scene.length + extras.combos.length + extras.offers.length;
  const updateMore = () => {
    const rail = railRef.current;
    if (!rail) { setMore(0); return; }
    const edge = rail.getBoundingClientRect().right;
    setMore([...rail.querySelectorAll("button")].filter((button) => button.getBoundingClientRect().right > edge + 2).length);
  };
  useEffect(() => {
    const rail = railRef.current;
    updateMore();
    if (!rail || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(updateMore);
    observer.observe(rail);
    return () => observer.disconnect();
  }, [chipCount]);
  return <footer className="pm-dock" aria-label="Next legal action">
    {chipCount > 0 && <div ref={railRef} className="pm-chips" onScroll={updateMore} role="group" aria-label="Equipment, Combos, scene and tags you can use now">
      {tags.map(({ action, name, hp }) => <button type="button" key={`tag-${action.fighterIndex}`} className="is-tag" onClick={() => tag(action)}><span>{hp ? `Tag in · ${hp}` : "Tag in"}</span><b>{name}</b></button>)}
      {extras.offers.map((chip) => <OfferChip key={chip.id} chip={chip} />)}
      {extras.combos.map((chip) => <button type="button" key={chip.id} className="is-combo" onClick={chip.run} title={chip.title} aria-label={`Use Combo: ${chip.label}. ${chip.kicker}. ${chip.title ?? ""}`}><span>{chip.kicker}</span><b>{chip.label}</b></button>)}
      {chips.map((chip) => <button type="button" key={chip.id} onClick={chip.run} title={chip.title}><span>{chip.kicker}</span><b>{chip.label}</b></button>)}
      {extras.scene.map((chip) => <button type="button" key={chip.id} className="is-scene" onClick={chip.run} title={chip.title} aria-label={`Use the scene: ${chip.label}. ${chip.title ?? ""}`}><span>{chip.kicker}</span><b>{chip.label}</b></button>)}
    </div>}
    <p className="pm-dock-status"><span>{PHASE_WORD[phase]}</span>{status}{more > 0 && <small className="pm-chips-more">{more} more →</small>}</p>
    {coach && <p className="pm-coach">{coach}</p>}
    {shown.length > 0 ? <div className={`pm-dock-buttons count-${shown.length}`}>{shown.map((button) => <DockButton key={button.id} button={button} prefix="pm-dock" />)}</div>
      : <div className="pm-dock-buttons is-waiting"><span className="pm-thinking"><i /><i /><i /></span></div>}
  </footer>;
}

// ---------- Menu ----------

function PhoneMenu({ open, explain, phase, onClose, desk, loadout, log, exit, tableLayout, sound, wear, assist, meId, themId, canDesk }: { open: boolean; explain: boolean; phase: MatPhase; onClose: () => void; sound: PhoneMatProps["sound"]; wear: boolean; assist: boolean; meId: number; themId: number; canDesk: boolean } & PhoneMatProps["open"]) {
  const ref = useRef<HTMLDialogElement>(null);
  useModalDialog(ref, open);
  const then = (run: () => void) => () => { onClose(); run(); };
  return <dialog ref={ref} className="pm-menu" aria-labelledby="pm-menu-title" onClose={onClose} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="pm-menu-sheet">
      <header><span className="eyebrow">Mat menu</span><h2 id="pm-menu-title">Between punches</h2></header>
      {wear && <section className="pm-menu-match" aria-label="This match"><span className="eyebrow">This match</span><DurabilityStamp /><p>Weapons and Armor wear out with use and can break. The Market charges their Wear price.</p></section>}
      {assist && <section className="pm-menu-match" aria-label="This match's assist"><span className="eyebrow">This match</span><CarePackageStamp /><p>Five Common cards from your Care Package are shuffled into your deck for this bout only.</p></section>}
      <details className="pm-menu-match" open={explain || undefined}>
        <summary>Explain this phase</summary><p><b>{PHASE_WORD[phase]}</b> · {PHASE_HELP[phase]}</p>
      </details>
      <details className="pm-menu-match"><summary>Hand gestures</summary><p>Swipe sideways to browse cards. Tap a card to lift it, then Read for its rule. Swipe a playable lifted card up to commit it.</p></details>
      <div className="pm-menu-grid">
        <button type="button" onClick={then(() => desk("market"))}><b>Market</b><small>{canDesk ? "Buy for your deck" : "Browse now · buy during Ascend"}</small></button>
        <button type="button" onClick={then(() => desk("belt"))}><b>Belt ledger</b><small>Your road to Black</small></button>
        <button type="button" onClick={then(log)}><b>Fight log</b><small>Every filing so far</small></button>
        <button type="button" onClick={then(() => loadout(meId))}><b>Your loadout</b><small>Gear, Combos, stat sources</small></button>
        <button type="button" onClick={then(() => loadout(themId))}><b>Their loadout</b><small>Know your opponent</small></button>
        <button type="button" aria-pressed={sound.on} onClick={sound.toggle}><b>Sound {sound.on ? "on" : "off"}</b><small>Paper Foley</small></button>
        <button type="button" onClick={then(tableLayout)}><b>Full table</b><small>Wider side panels and more scrolling</small></button>
      </div>
      <footer>
        <button type="button" className="button primary" onClick={onClose} autoFocus>Back to the fight</button>
        <button type="button" className="button ghost pm-leave" onClick={then(exit)}>Leave the mat</button>
      </footer>
    </div>
  </dialog>;
}
