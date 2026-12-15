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
import type { PhoneDecision } from "./phone-decisions";
import { PhoneHandFan } from "./phone-hand-fan";
import { PhoneHandList } from "./phone-hand-list";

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
  crowd: { on: boolean; selected: number; attacker: number | null; target: (seat: number) => void };
  hand: PhoneHand;
  dock: { decision: PhoneDecision; manual: boolean; buttons: MatButton[]; extras: MatExtras; tags: EngineAction[]; tag: (action: EngineAction) => void };
  arena: { incoming: EngineCard | null; exchange: Exchange | null; latest: string | null; coach: string | null; takeTheHit: PreviewLine | null; thinking: string | null; vfx: Vfx | null; location: MatCard | null };
  open: { inspect: (card: MatCard) => void; loadout: (seat: number) => void; /** Known Combos (the strip's Combos chip). */ combos: (seat: number) => void; desk: (view: DeskView) => void; log: () => void; exit: () => void; tableLayout: () => void; reference?: () => void };
  sound: { on: boolean; toggle: () => void };
  over: boolean;
  still: boolean;
  /** Auto battle for this seat (app/mat/auto-battle-ui.tsx useAutoSeat); absent where Auto is never offered. */
  auto?: AutoSeat;
  autoMerit?: string | null;
  autoPays?: boolean;
  autoCheckpoint?: string;
  /** What the mat's plug-in slots (app/mat/mat-slots.ts) are given; absent on a mat that offers none. */
  slots?: MatSlotProps;
};

// ---------- The mat ----------

export function PhoneMat(props: PhoneMatProps) {
  const { game, me, them, phase, hand, over, still, auto } = props;
  const [menuOpen, setMenuOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const wearOn = useWearTable() === "on";
  const autoOn = Boolean(auto?.style);
  const why = handReasons(game, me.id);
  const nextAutoCard = hand.cards.find((card) => card.instanceId === auto?.pickId);
  const selected = !autoOn && hand.selectedId ? hand.cards.find((card) => card.instanceId === hand.selectedId) ?? null : null;
  return <div className={`phone-mat phase-${phase}${selected ? " has-stand" : ""}${hand.answering && !autoOn ? ` is-answering is-answering--${hand.answering}` : ""}${over ? " is-over" : ""}${still ? " is-still" : ""}${autoOn ? " is-auto" : ""}`}>
    <PhoneTopBar round={game.round} phase={phase} over={over} wear={wearOn} assist={carePackageOn(game.definition)} onMenu={() => setMenuOpen(true)} onLog={props.open.log} auto={auto && !over ? <AutoButton auto={auto} variant="phone" /> : null} />
    {props.briefing && <div className="pm-briefing">{props.briefing}</div>}
    {props.crowd.on && <PhoneOpponentRail game={game} seat={me.id} {...props.crowd} />}
    {props.slots && <MatSlotStrip area="hud" {...props.slots} />}
    {props.telegraph}
    <PhoneHud game={game} seat={them} side="ai" name={props.names.them} kicker={props.names.themKicker} still={still} onLoadout={() => props.open.loadout(them.id)} />
    <PhoneArena {...props.arena} game={game} me={me} them={them} selected={selected} selectedPreview={selected ? hand.preview(selected) : null} still={still} onInspect={props.open.inspect} />
    <PhoneHud game={game} seat={me} side="player" name={props.names.me} kicker={props.names.meKicker} onLoadout={() => props.open.loadout(me.id)} onCombos={() => props.open.combos(me.id)} />
    {!over && <PhoneHandFan hand={hand} why={why} onList={() => setListOpen(true)} still={still} deck={me.deck.length} discard={me.discard.length} riffle={<DeckRiffle events={game.events} seat={me.id} still={still} />} onInspect={props.open.inspect} auto={autoOn ? { pickId: auto!.pickId } : null} />}
    {!over && !autoOn && props.slots && <MatSlotStrip area="actions" {...props.slots} />}
    {!over && (autoOn ? <footer className="pm-dock pm-dock--auto" aria-label="Auto is playing your seat"><AutoTakeOverBar auto={auto!} variant="phone" checkpoint={`Round ${game.round} · ${nextAutoCard ? `Next: ${nextAutoCard.name}` : props.autoCheckpoint}`} merit={props.autoMerit} showEstimate={props.autoPays} /></footer>
      : <PhoneDock {...props.dock} seat={me} game={game} commit={selected ? hand.hint(selected) ?? "Play selected card" : undefined} />)}
    <PhoneHandList hand={hand} why={why} open={listOpen && !over} onClose={() => setListOpen(false)} readOnly={autoOn} />
    <PhoneMenu open={menuOpen} onClose={() => setMenuOpen(false)} {...props.open} sound={props.sound} wear={wearOn} assist={carePackageOn(game.definition)} meId={me.id} themId={them.id} canDesk={phase === "player-ascend"} />
  </div>;
}

// ---------- Top bar ----------

const STEPS: { phase: MatPhase; label: string }[] = [{ phase: "player-initiate", label: "Initiate" }, { phase: "player-yell", label: "Yell" }, { phase: "player-ascend", label: "Ascend" }];

function PhoneTopBar({ round, phase, over, wear, assist, onMenu, onLog, auto }: { round: number; phase: MatPhase; over: boolean; wear: boolean; assist: boolean; onMenu: () => void; onLog: () => void; auto?: ReactNode }) {
  const yourTurn = STEPS.some((step) => step.phase === phase);
  const reacting = phase === "defense-window" || phase === "reversal-window";
  return <header className={`pm-top${auto ? " has-auto" : ""}`}>
    <div className="pm-brand"><img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width="30" height="30" /><b>Dojo <span>Deckbuilder</span></b></div>
    <button type="button" className="pm-icon pm-menu-button" onClick={onMenu} aria-haspopup="dialog" aria-label="Mat menu"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg></button>
    <div className="pm-turn" aria-live="polite">
      <b className="pm-round" aria-label={`Round ${round}`}><small>Round</small>{round}</b>
      {wear && <span className="pm-wear" role="note" aria-label="House rule: Durability is on" title="House rule: Durability is on"><WearGlyph /><small aria-hidden="true">Wear</small></span>}
      {assist && <span className="pm-assist" role="note" aria-label="Assist: Care Package used" title="Assist: Care Package used"><small aria-hidden="true">Care</small></span>}
      {over ? <span className="pm-turn-word">Match over</span>
        : yourTurn ? <ol className="pm-steps" aria-label="Your turn">{STEPS.map((step) => <li key={step.phase} aria-current={step.phase === phase ? "step" : undefined}>{step.label}</li>)}</ol>
        : <span className={`pm-turn-word${reacting ? " is-window" : ""}`}>{reacting ? `Your ${PHASE_WORD[phase].toLowerCase()}` : "Opponent's turn"}</span>}
    </div>
    {auto && <div className="pm-auto">{auto}</div>}
    <button type="button" className="pm-icon pm-log-button" onClick={onLog} aria-label="Fight log"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z M9 8h6M9 12h6M9 16h3" /></svg></button>
  </header>;
}

// ---------- Fighter strips ----------

function PhoneHud({ game, seat, side, name, kicker, still, onLoadout, onCombos }: { game: EngineGame; seat: EngineSeat; side: "player" | "ai"; name: string; kicker?: string; still?: boolean; onLoadout: () => void; onCombos?: () => void }) {
  const fighter = seat.character as MatCard;
  const belt = game.definition.progression.belts[seat.beltIndex];
  const stats = seatStats(game, seat);
  const statuses = statusLabels(seat, game);
  const percent = Math.max(0, Math.min(100, seat.hp / Math.max(1, seat.maxHp) * 100));
  const { trail, healed, hurt } = useHpTrail(percent);
  const portrait = fighterIllustrationUrl(fighter) ?? artistUrl(fighter) ?? cardPlaceholderUrl;
  const who = side === "player" ? "You" : seat.isBoss ? "Boss" : "Opponent";
  // A Boss's strip names the Boss; the stage ("Rival · stage 1 of 3") is its small line (mobile audit modes-13).
  const title = fighter.name;
  const seatLabel = seat.isBoss ? bossTitle(game) : name === title ? kicker : name;
  return <section data-tour={side === "player" ? "hud-self" : "hud-opponent"} className={`pm-hud pm-hud--${side} hp-tier-${healthTier(seat.hp, seat.maxHp)}${seat.isBoss ? " is-boss" : ""}`} aria-label={`${who}: ${fighter.name}, ${hpValueText(seat.hp, seat.maxHp)}, ${seat.focus} Focus, ${belt.name} Belt`}>
    <button type="button" className={`pm-hud-portrait${hurt ? " is-hurt" : ""}`} key={hurt} onClick={onLoadout} aria-haspopup="dialog" aria-label={`${fighter.name}: loadout${game.comboRules ? ", Combos known" : ""} and every stat source`}>
      <img src={portrait} alt="" decoding="async" {...facingProps(portrait)} />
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
        {statuses.length > 2 && <span className="pm-status">+{statuses.length - 2}</span>}
      </div>
      <MomentumMeter game={game} seat={seat} compact />
      {side === "ai" && seat.roster && <ol className="pm-roster" aria-label="Team">{seat.roster.map((entry, index) => <li key={index} className={`${index === seat.activeIndex ? "is-active" : ""}${entry.knockedOut ? " is-ko" : ""}`} title={`${(entry.character as MatCard).name}${entry.knockedOut ? ", K.O." : ""}`}><img src={fighterIllustrationUrl(entry.character as MatCard) ?? artistUrl(entry.character as MatCard) ?? cardPlaceholderUrl} alt="" /></li>)}</ol>}
    </div>
    <div className="pm-hud-side">
      <b className="pm-focus" aria-hidden="true"><StatGlyph stat="FP" /><span>{seat.focus}</span><small>FOCUS</small></b>
      {side === "ai" ? <span className="pm-their-hand" aria-label={`${seat.hand.length} cards in hand`}>{Array.from({ length: Math.min(seat.hand.length, 5) }, (_, index) => <i key={index} className="cosmetic-back" />)}<b>{seat.hand.length}</b><DeckRiffle events={game.events} seat={seat.id} size="small" still={Boolean(still)} /></span>
        : onCombos && <ComboChip game={game} seat={seat} onOpen={onCombos} className="pm-combos" />}
    </div>
  </section>;
}

function PhoneOpponentRail({ game, seat, selected, attacker, target }: PhoneMatProps["crowd"] & { game: EngineGame; seat: number }) {
  const pick = game.players[selected]?.character.name;
  const threat = attacker === null ? null : game.players[attacker]?.character.name;
  return <div className="pm-ring">
    <div className="pm-crowd-context" role="status">
      {pick && <span><b>Your target</b> {pick}</span>}
      {threat && <span className="is-threat"><b>Incoming</b> {threat}</span>}
    </div>
    <OpponentRing game={game} me={seat} target={selected} attacker={attacker} onTarget={target} />
  </div>;
}

function PhoneLineup({ seat, tags, tag, game }: { seat: EngineSeat; game: EngineGame; tags: EngineAction[]; tag: (action: EngineAction) => void }) {
  if (!seat.roster?.length) return null;
  return <ol className="pm-lineup" aria-label="Your team and tag options">
    {seat.roster.map((member, index) => {
      const active = index === seat.activeIndex;
      const action = tags.find((tag) => tag.fighterIndex === index);
      const name = member.character.name;
      const hp = active ? `${seat.hp}/${seat.maxHp} HP` : member.hp !== undefined && member.maxHp !== undefined ? `${member.hp}/${member.maxHp} HP` : null;
      const state = member.knockedOut ? "K.O." : active ? "On mat" : action ? "Tag in" : "Bench";
      const statuses = member.knockedOut ? [] : active ? statusLabels(seat, game) : [
        ...statusLabels({ ...seat, tempo: false, arena: undefined, statuses: member.statuses ?? [] }),
        ...(game.benchedStatusNames?.(seat, index) ?? []),
      ];
      const status = statuses.length ? statuses.join(", ") : undefined;
      const card = <><b>{name}</b><small>{state}{hp && !member.knockedOut ? ` · ${hp}` : ""}</small>{status && <small className="pm-lineup-status" title={status}>{status}</small>}</>;
      return <li key={index} className={active ? "is-active" : undefined}>{action
        ? <button type="button" onClick={() => tag(action)} aria-label={["Tag in " + name, hp, status].filter(Boolean).join(", ")}>{card}</button>
        : <span>{card}</span>}</li>;
    })}
  </ol>;
}

function PhoneDock({ decision, manual, buttons, extras, tags, tag, seat, game, commit }: PhoneMatProps["dock"] & { seat: EngineSeat; game: EngineGame; commit?: string }) {
  const chips = [...extras.answers, ...extras.exhausts];
  const shown = buttons.filter((button) => button.tone !== "cancel").map((button) => button.id === "use" && commit
    ? { ...button, label: commit === "Attack" ? "Declare attack" : commit, ariaLabel: button.ariaLabel ?? button.label }
    : button);
  return <footer className="pm-dock" aria-label="Next legal action">
    <div className={`pm-decision is-${decision.priority}`} role="status" aria-live="polite">
      <span className="pm-decision-owner">{decision.owner} <small>· Round {game.round}{manual ? " · Manual" : ""}</small></span>
      <b>{decision.title}</b>
      {decision.detail && <p>{decision.detail}</p>}
    </div>
    {shown.length > 0 ? <div className={`pm-dock-buttons count-${shown.length}`}>{shown.map((button) => <DockButton key={button.id} button={button} prefix="pm-dock" />)}</div>
      : decision.priority === "wait" && <span className="pm-thinking" aria-hidden="true"><i /><i /><i /></span>}
    <PhoneLineup seat={seat} tags={tags} tag={tag} game={game} />
    {(chips.length > 0 || extras.scene.length > 0 || extras.combos.length > 0 || extras.offers.length > 0) && <div className="pm-chips" role="group" aria-label="Other legal actions">
      {chips.map((chip) => <button type="button" key={chip.id} onClick={chip.run} title={chip.title}><span>{chip.kicker}</span><b>{chip.label}</b></button>)}
      {extras.scene.map((chip) => <button type="button" key={chip.id} className="is-scene" onClick={chip.run} title={chip.title} aria-label={`Use the scene: ${chip.label}. ${chip.title ?? ""}`}><span>{chip.kicker}</span><b>{chip.label}</b></button>)}
      {extras.combos.map((chip) => <button type="button" key={chip.id} className="is-combo" onClick={chip.run} title={chip.title} aria-label={`Use Combo: ${chip.label}. ${chip.kicker}. ${chip.title ?? ""}`}><span>{chip.kicker}</span><b>{chip.label}</b></button>)}
      {extras.offers.map((chip) => <OfferChip key={chip.id} chip={chip} />)}
    </div>}
  </footer>;
}

// ---------- Menu ----------

function PhoneMenu({ open, onClose, desk, loadout, log, exit, tableLayout, reference, sound, wear, assist, meId, themId, canDesk }: { open: boolean; onClose: () => void; sound: PhoneMatProps["sound"]; wear: boolean; assist: boolean; meId: number; themId: number; canDesk: boolean } & PhoneMatProps["open"]) {
  const ref = useRef<HTMLDialogElement>(null);
  useModalDialog(ref, open);
  const then = (run: () => void) => () => { onClose(); run(); };
  return <dialog ref={ref} className="pm-menu" aria-labelledby="pm-menu-title" onClose={onClose} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="pm-menu-sheet">
      <header><span className="eyebrow">Mat menu</span><h2 id="pm-menu-title">Between punches</h2></header>
      {wear && <section className="pm-menu-match" aria-label="This match"><span className="eyebrow">This match</span><DurabilityStamp /><p>Weapons and Armor wear out with use and can break. The Market charges their Wear price.</p></section>}
      {assist && <section className="pm-menu-match" aria-label="This match's assist"><span className="eyebrow">This match</span><CarePackageStamp /><p>Five Common cards from your Care Package are shuffled into your deck for this bout only.</p></section>}
      <div className="pm-menu-grid">
        <button type="button" onClick={then(() => desk("market"))}><b>Market</b><small>{canDesk ? "Buy for your deck" : "Look at the stock"}</small></button>
        <button type="button" onClick={then(() => desk("belt"))}><b>Belt ledger</b><small>Your road to Black</small></button>
        <button type="button" onClick={then(log)}><b>Fight log</b><small>Every filing so far</small></button>
        {reference && <button type="button" onClick={then(reference)}><b>Look up a rule or card</b><small>Your match stays saved</small></button>}
        <button type="button" onClick={then(() => loadout(meId))}><b>Your loadout</b><small>Gear, Combos, stat sources</small></button>
        <button type="button" onClick={then(() => loadout(themId))}><b>Their loadout</b><small>Know your opponent</small></button>
        <button type="button" aria-pressed={sound.on} onClick={sound.toggle}><b>Sound {sound.on ? "on" : "off"}</b><small>Paper Foley</small></button>
        <button type="button" onClick={then(tableLayout)}><b>Full table</b><small>The desktop layout</small></button>
      </div>
      <footer>
        <button type="button" className="button primary" onClick={onClose} autoFocus>Back to the fight</button>
        <button type="button" className="button ghost pm-leave" onClick={then(exit)}>Leave the mat</button>
      </footer>
    </div>
  </dialog>;
}
