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
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { artistUrl, facingProps, fighterIllustrationUrl, hasLocationBackdrop, locationBackdropUrl, presentationSlug } from "../cards/card-art";
import type { EngineCard } from "./clash-engine.ts";
import type { EngineAction, EngineGame, EnginePending, EngineSeat } from "./engine-session.ts";
import { FighterSprite, useFighterPose } from "./fighter-sprite";
import { resolveSprite } from "./fighter-sprites";
import { useSpriteBounds } from "./sprite-frame";
import { HitFeedback } from "./hit-feedback";
import { CardPicture, ComboChip, DockButton, GoesFirstNote, MomentumMeter, OfferChip, OpponentRing, PHASE_WORD, PREVIEW_ICON, StatGlyph, bossTitle, cardKind, healthTier, healthTierWord, hpValueText, hpText, previewClass, previewSentence, tourCard, useHpTrail, type DeskView, type MatButton, type MatCard, type MatExtras, type Vfx } from "./mat-parts";
import { seatStats, statusLabels, type Exchange, type MatPhase, type PreviewLine } from "./mat-view.ts";
import cardPlaceholderUrl from "../assets/art/card-placeholder-v2.webp";
import { buyLabel, wearPrice } from "./durability";
import { DurabilityStamp, useWearTable, WearGlyph } from "./durability-parts";
import { carePackageCardWords, carePackageOn } from "../play/care-package";
import { CarePackageMark, CarePackageStamp } from "../play/care-package-parts";
import { DeckRiffle } from "./deck-shuffle";
import { RefinedMark, refinedCardWords } from "../cards/refined-mark";
import { AutoButton, AutoTakeOverBar, type AutoSeat } from "./auto-battle-ui";
import { fanSlots, handCardWidth, pressMoved, spotlightSlots, uprightIndex, wideSlots } from "./hand-layouts";
import { useHandLayout } from "./hand-layout-setting";
import { liftedWhy, PhoneHandCard, playStateOf, useBadgedFace, useHandCardSpeech } from "./phone-hand-card";
import { handReasons, marketWhy, type HandWhy, type WhyReason } from "./why-chip.ts";
import "./phone-mat.css";
import { saveStorage } from "../platform/save-store.ts";

import { saveKey } from "../platform/save-manifest.ts";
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

/** A small buzz as an extra cue (never the only one). Skipped where unsupported and whenever motion is reduced. */
function buzz(still: boolean, pattern: number | number[] = 8) {
  if (still || typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
  try { navigator.vibrate(pattern); } catch { /* some browsers refuse without a recent tap */ }
}

// ---------- Props ----------

type PhoneHand = {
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
  dock: { status: string; buttons: MatButton[]; extras: MatExtras; tags: { action: EngineAction; name: string }[]; tag: (action: EngineAction) => void };
  arena: { incoming: EngineCard | null; exchange: Exchange | null; latest: string | null; coach: string | null; takeTheHit: PreviewLine | null; thinking: string | null; vfx: Vfx | null; location: MatCard | null };
  open: { inspect: (card: MatCard) => void; loadout: (seat: number) => void; /** Known Combos (the strip's Combos chip). */ combos: (seat: number) => void; desk: (view: DeskView) => void; log: () => void; exit: () => void; tableLayout: () => void };
  sound: { on: boolean; toggle: () => void };
  over: boolean;
  still: boolean;
  /** Auto battle for this seat (app/mat/auto-battle-ui.tsx useAutoSeat); absent where Auto is never offered. */
  auto?: AutoSeat;
};

// ---------- The mat ----------

export function PhoneMat(props: PhoneMatProps) {
  const { game, me, them, phase, hand, over, still, auto } = props;
  const [menuOpen, setMenuOpen] = useState(false);
  const wearOn = useWearTable() === "on";
  const autoOn = Boolean(auto?.style);
  const selected = !autoOn && hand.selectedId ? hand.cards.find((card) => card.instanceId === hand.selectedId) ?? null : null;
  return <div className={`phone-mat phase-${phase}${selected ? " has-stand" : ""}${hand.answering && !autoOn ? ` is-answering is-answering--${hand.answering}` : ""}${over ? " is-over" : ""}${still ? " is-still" : ""}${autoOn ? " is-auto" : ""}`}>
    <PhoneTopBar round={game.round} phase={phase} over={over} wear={wearOn} assist={carePackageOn(game.definition)} onMenu={() => setMenuOpen(true)} onLog={props.open.log} auto={auto && !over ? <AutoButton auto={auto} variant="phone" /> : null} />
    {props.briefing && <div className="pm-briefing">{props.briefing}</div>}
    {props.crowd.on && <div className="pm-ring"><OpponentRing game={game} me={me.id} target={them.id} attacker={props.crowd.attacker} onTarget={props.crowd.target} /></div>}
    {props.telegraph}
    <PhoneHud game={game} seat={them} side="ai" name={props.names.them} kicker={props.names.themKicker} still={still} onLoadout={() => props.open.loadout(them.id)} />
    <PhoneArena {...props.arena} game={game} me={me} them={them} selected={selected} selectedPreview={selected ? hand.preview(selected) : null} still={still} onInspect={props.open.inspect} />
    <PhoneHud game={game} seat={me} side="player" name={props.names.me} kicker={props.names.meKicker} onLoadout={() => props.open.loadout(me.id)} onCombos={() => props.open.combos(me.id)} />
    {!over && <PhoneHandFan hand={hand} why={handReasons(game, me.id)} still={still} deck={me.deck.length} discard={me.discard.length} riffle={<DeckRiffle events={game.events} seat={me.id} still={still} />} onInspect={props.open.inspect} auto={autoOn ? { pickId: auto!.pickId } : null} />}
    {!over && (autoOn ? <footer className="pm-dock pm-dock--auto" aria-label="Auto is playing your seat"><AutoTakeOverBar auto={auto!} variant="phone" /></footer>
      : <PhoneDock {...props.dock} phase={phase} coach={selected || phase === "ai-ready" ? null : props.arena.coach} />)}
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
    <div className="pm-hud-main">
      <p className="pm-hud-name" title={title}><b>{title}</b>{seatLabel && <small>{seatLabel}</small>}</p>
      <div className="pm-hp" role="progressbar" aria-label={`${fighter.name} health`} aria-valuemin={0} aria-valuemax={seat.maxHp} aria-valuenow={seat.hp} aria-valuetext={hpValueText(seat.hp, seat.maxHp)}>
        <i className="pm-hp-trail" style={{ width: `${trail}%` }} />
        <i className="pm-hp-fill" style={{ width: `${percent}%` }} />
        {healed > 0 && <i key={healed} className="pm-hp-heal" />}
        <strong>{seat.hp}<small>/{seat.maxHp} HP · {healthTierWord(seat.hp, seat.maxHp)}</small></strong>
      </div>
      <div className="pm-hud-row">
        {([["ATK", stats.atk], ["DEF", stats.def], ["SPD", stats.speed]] as const).map(([stat, value]) => <span className="pm-stat" key={stat} title={stat}><StatGlyph stat={stat} /><b>{value}</b><small className="sr-only">{stat}</small></span>)}
        {seat.equipment.length > 0 && <span className="pm-stat pm-stat--gear" title="Equipment">⚙<b>{seat.equipment.length}</b></span>}
        {statuses.slice(0, 2).map((status) => <span className="pm-status" key={status}>{status}</span>)}
        {statuses.length > 2 && <span className="pm-status">+{statuses.length - 2}</span>}
      </div>
      <MomentumMeter game={game} seat={seat} compact />
      {seat.roster && <ol className="pm-roster" aria-label="Team">{seat.roster.map((entry, index) => <li key={index} className={`${index === seat.activeIndex ? "is-active" : ""}${entry.knockedOut ? " is-ko" : ""}`} title={`${(entry.character as MatCard).name}${entry.knockedOut ? ", K.O." : ""}`}><img src={fighterIllustrationUrl(entry.character as MatCard) ?? artistUrl(entry.character as MatCard) ?? cardPlaceholderUrl} alt="" /></li>)}</ol>}
    </div>
    <div className="pm-hud-side">
      <b className="pm-focus" aria-hidden="true"><StatGlyph stat="FP" /><span>{seat.focus}</span><small>FOCUS</small></b>
      {side === "ai" ? <span className="pm-their-hand" aria-label={`${seat.hand.length} cards in hand`}>{Array.from({ length: Math.min(seat.hand.length, 5) }, (_, index) => <i key={index} className="cosmetic-back" />)}<b>{seat.hand.length}</b><DeckRiffle events={game.events} seat={seat.id} size="small" still={Boolean(still)} /></span>
        : onCombos && <ComboChip game={game} seat={seat} onOpen={onCombos} className="pm-combos" />}
    </div>
  </section>;
}

// ---------- Arena ----------

const ZONES = ["High", "Mid", "Low"] as const;

type ArenaProps = PhoneMatProps["arena"] & { game: EngineGame; me: EngineSeat; them: EngineSeat; selected: EngineCard | null; selectedPreview: PreviewLine | null; still: boolean; onInspect: (card: MatCard) => void };

function PhoneArena({ game, me, them, incoming, exchange, latest, takeTheHit, thinking, vfx, location, selected, selectedPreview, still, onInspect }: ArenaProps) {
  const hotZone = game.pendingChoice?.zone ?? (selected ? selected.zone : incoming?.zone ?? exchange?.zone ?? exchange?.attackCard?.zone) ?? null;
  const scene = locationBackdropUrl(location);
  const backdrop = hasLocationBackdrop(location);
  const line = (selected && selectedPreview) || (incoming ? takeTheHit : null);
  return <section className={`pm-arena${hotZone ? " has-zone" : ""}${incoming ? " has-incoming" : ""}`} aria-label="The mat">
    <div className={`pm-scene${backdrop ? " has-backdrop" : ""}`} aria-hidden="true">
      {scene && <img key={scene} src={scene} alt="" decoding="async" />}
      {!backdrop && <span className="pm-floor" />}
    </div>
    <div className="pm-arena-rail">
      {location && <button type="button" className="pm-location" onClick={() => onInspect(location)} aria-label={`Scene: ${location.name}. Read its rule`}><span>Scene</span><b>{location.name}</b></button>}
      {incoming && <IncomingStrike card={incoming} zone={game.pendingChoice?.zone ?? incoming.zone} attackTotal={takeTheHit?.attackTotal} onInspect={onInspect} />}
      {thinking && <span className="pm-thinking"><i /><i /><i /> {thinking}</span>}
      {!incoming && <GoesFirstNote game={game} me={me.id} them={them.id} variant="phone" />}
    </div>
    <div className="pm-zones" aria-hidden="true">{ZONES.map((zone) => <span key={zone} className={hotZone?.includes(zone) || hotZone === "Any" ? "is-hot" : ""}><b>{zone}</b></span>)}</div>
    <PhoneFighter game={game} seat={me} side="player" vfx={vfx} still={still} onInspect={onInspect} />
    <PhoneFighter game={game} seat={them} side="ai" vfx={vfx} still={still} onInspect={onInspect} />
    {!incoming && <PhoneClash exchange={exchange} latest={latest} me={me.id} onInspect={onInspect} />}
    {/* Always mounted, so screen readers hear each new preview. */}
    <p className="sr-only" role="status" aria-live="polite">{line ? `${selected ? selected.name : "Taking the hit"}. ${previewSentence(line)}` : ""}</p>
  </section>;
}

function IncomingStrike({ card, zone, attackTotal, onInspect }: { card: EngineCard; zone?: string | null; attackTotal?: number; onInspect: (card: MatCard) => void }) {
  const label = `Incoming · ${zone && zone !== "—" ? zone : "Any"}`;
  return <button type="button" className="pm-incoming" data-tour="incoming" onClick={() => onInspect(card as MatCard)} aria-label={`${label}: ${card.name}${attackTotal === undefined ? "" : `, ${attackTotal} ATK`}. Inspect`}>
    <span>{label}</span>
    <strong>{attackTotal === undefined ? card.name : <>{attackTotal} <small>ATK</small></>}</strong>
  </button>;
}

/** How much of the fighter's box a standing fighter fills, top to toe. */
const STANDING_HEIGHT = .94;

function PhoneFighter({ game, seat, side, vfx, still, onInspect }: { game: EngineGame; seat: EngineSeat; side: "player" | "ai"; vfx: Vfx | null; still: boolean; onInspect: (card: MatCard) => void }) {
  const fighter = seat.character as MatCard;
  const mine = side === "player";
  const kind = mine ? vfx?.human : vfx?.computer;
  const pose = useFighterPose({ game, seat, vfx: kind === "attack" || kind === "hit" || kind === "block" || kind === "ko" || kind === "promotion" ? kind : undefined, vfxId: vfx?.id, zone: vfx?.impact?.zone ?? null, damage: vfx?.impact?.damage ?? 0, reversal: vfx?.impact?.reversal ?? false, still });
  const impact = vfx?.impact && vfx.impact.side === (mine ? "human" : "computer") ? vfx.impact : null;
  // Both fighters stand the same height, feet on one line: every pose is placed by where this fighter stands in
  // their Ready Stance (app/mat/sprite-frame.ts). The opponent is mirrored, so their figure's centre is mirrored too.
  const reference = resolveSprite(fighter, "ready-stance");
  const bounds = useSpriteBounds(reference.source === "portrait" ? undefined : reference.url);
  const frame = bounds ? { "--fx-h": STANDING_HEIGHT / (bounds.bottom - bounds.top), "--fx-bottom": bounds.bottom, "--fx-cx": mine ? (bounds.left + bounds.right) / 2 : 1 - (bounds.left + bounds.right) / 2, "--fx-aspect": bounds.aspect } as CSSProperties : undefined;
  // A status landing on this fighter plays on them: a brass lift for one that helps, an ink wash for one that hurts.
  const status = vfx?.status && vfx.status.side === (mine ? "human" : "computer") ? vfx.status : null;
  return <figure className={`pm-fighter pm-fighter--${side}${kind ? ` is-${kind}` : ""}`} data-framed={frame ? "" : undefined} style={frame}>
    {status && <span key={vfx?.id} className={`pm-status-moment is-${status.polarity}`} data-effect={status.effect} aria-hidden="true"><i /><i /><i /></span>}
    <button type="button" onClick={() => onInspect(fighter)} aria-label={`Inspect ${fighter.name}`}>
      <FighterSprite card={fighter} pose={pose} alt="" still={still} fallback={fighterIllustrationUrl(fighter) ?? artistUrl(fighter) ?? cardPlaceholderUrl} />
    </button>
    <HitFeedback hp={seat.hp} impact={impact} impactKey={vfx?.id} still={still} />
  </figure>;
}

/** The middle of the arena shows the last exchange or the latest filing. */
function PhoneClash({ exchange, latest, me, onInspect }: { exchange: Exchange | null; latest: string | null; me: number; onInspect: (card: MatCard) => void }) {
  if (exchange) {
    const hit = exchange.damage > 0;
    const yours = exchange.attacker === me;
    return <div className={`pm-clash is-settled is-${hit ? "hit" : "block"}`} key={exchange.key}>
      {exchange.attackCard && <ClashCard card={exchange.attackCard} ribbon={yours ? "Your strike" : "Their strike"} onInspect={onInspect} />}
      {exchange.defenseCard && <ClashCard card={exchange.defenseCard} ribbon={yours ? "Their guard" : "Your guard"} onInspect={onInspect} />}
      <p className="pm-result" data-tour="clash-result" aria-label={`${exchange.attackCard?.name ?? "Attack"}: ${exchange.attack} attack minus ${exchange.block} defense, ${hit ? `${exchange.damage} damage` : "blocked"}`}>
        <strong>{hit ? `−${exchange.damage}` : "Blocked"}</strong>
        <small>{exchange.attack} ATK − {exchange.block} DEF{exchange.reversal ? " · Reversal" : ""}</small>
      </p>
    </div>;
  }
  return <div className="pm-clash is-quiet"><p className="pm-latest">{latest ?? "The bell is about to ring."}</p></div>;
}

function ClashCard({ card, ribbon, onInspect }: { card: EngineCard; ribbon: string; onInspect: (card: MatCard) => void }) {
  return <button type="button" className={`pm-clash-card pm-clash-card--${cardKind(card)}`} onClick={() => onInspect(card as MatCard)} aria-label={`${ribbon}: ${card.name}. Inspect`}>
    <span className="pm-clash-ribbon">{ribbon}</span>
    <CardPicture card={card} lazy={false} />
  </button>;
}

// ---------- Hand ----------

/** Measures an element's width and keeps it current. */
function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(360);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    setWidth(element.clientWidth);
    if (typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(() => setWidth(element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

const SWIPE_PLAY = 72;
const LONG_PRESS_MS = 480;
const SWIPE_BROWSE = 44;

function PhoneHandFan({ hand, why, still, deck, discard, riffle, onInspect, auto }: { hand: PhoneHand; why: HandWhy; still: boolean; deck: number; discard: number; riffle?: ReactNode; onInspect: (card: MatCard) => void; auto: { pickId: string | null } | null }) {
  const { cards, hint, preview, play } = hand;
  // While Auto plays, the hand is only to look at: nothing is playable, a tap reads the card, and the card Auto is
  // about to play stands up out of the fan instead of a card you picked.
  const selectedId = auto ? null : hand.selectedId;
  const select = auto ? () => undefined : hand.select;
  const enabled = auto ? () => false : hand.enabled;
  const [fanRef, width] = useWidth<HTMLOListElement>();
  const layout = useHandLayout();
  const cardWidth = handCardWidth(layout, width, cards.length);
  const selectedIndex = cards.findIndex((card) => card.instanceId === selectedId);
  const selected = selectedIndex >= 0 ? cards[selectedIndex] : null;
  // The spotlight's upright card: the picked one, Auto's next play, the one last brought up, else the first playable.
  const [peekId, setPeekId] = useState<string | null>(null);
  const peekIndex = layout !== "spotlight" ? -1 : uprightIndex(cards.map((card) => ({ id: card.instanceId!, playable: enabled(card), junk: card.subtype === "Junk" })), { picked: selectedId, autoPick: auto?.pickId ?? null, peek: peekId });
  const slots = layout === "wide" ? wideSlots(cards.length, width, cardWidth) : layout === "spotlight" ? spotlightSlots(cards.length, peekIndex, width, cardWidth) : fanSlots(cards.length, width, cardWidth);
  const pickAt = (index: number) => {
    if (auto) return;
    const card = cards[Math.max(0, Math.min(cards.length - 1, index))];
    if (!card) return;
    // In the spotlight a swipe or an arrow brings a card upright; a tap picks it.
    if (layout === "spotlight" && !selected) { if (card.instanceId !== peekId) { setPeekId(card.instanceId!); buzz(still, 4); } return; }
    if (card.instanceId !== selectedId) { select(card.instanceId!); buzz(still, 4); }
  };

  // Sliding a finger sideways along the fan flips through the hand; the card under the finger stands up.
  const scrub = useRef<{ id: number; x: number; y: number; active: boolean } | null>(null);
  const indexAt = (clientX: number) => {
    const box = fanRef.current?.getBoundingClientRect();
    if (!box) return -1;
    const x = clientX - (box.left + box.width / 2);
    let best = -1, distance = Infinity;
    slots.forEach((slot, index) => { const gap = Math.abs(slot.x - x); if (gap < distance) { best = index; distance = gap; } });
    return best;
  };
  const onDown = (event: ReactPointerEvent<HTMLOListElement>) => { if (event.pointerType !== "mouse" && layout !== "rail") scrub.current = { id: event.pointerId, x: event.clientX, y: event.clientY, active: false }; };
  const onMove = (event: ReactPointerEvent<HTMLOListElement>) => {
    const now = scrub.current;
    if (!now || now.id !== event.pointerId) return;
    const dx = event.clientX - now.x, dy = event.clientY - now.y;
    if (!now.active && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) { now.active = true; event.currentTarget.setPointerCapture(event.pointerId); }
    if (now.active) pickAt(indexAt(event.clientX));
  };
  const onUp = () => { scrub.current = null; };

  const onKey = (event: ReactKeyboardEvent<HTMLOListElement>) => {
    // Arrows move on from the card in focus (in the spotlight, the upright one), else the picked card.
    const focused = [...(fanRef.current?.querySelectorAll<HTMLButtonElement>(".pm-card") ?? [])].findIndex((button) => button === document.activeElement);
    const from = Math.max(0, focused >= 0 ? focused : layout === "spotlight" && selectedIndex < 0 ? peekIndex : selectedIndex);
    const to = ({ ArrowRight: from + 1, ArrowLeft: from - 1, Home: 0, End: cards.length - 1 } as Record<string, number>)[event.key];
    if (to === undefined) return;
    event.preventDefault();
    pickAt(to);
    window.requestAnimationFrame(() => fanRef.current?.querySelectorAll<HTMLButtonElement>(".pm-card")[Math.max(0, Math.min(cards.length - 1, to))]?.focus());
  };

  return <section className="pm-hand" data-hand={layout} aria-label="Your hand" style={{ "--pm-card-w": `${cardWidth}px` } as CSSProperties}>
    <p className="pm-piles" aria-label={`Deck ${deck} cards, discard ${discard} cards`}><span><i aria-hidden="true">▤</i>{deck}{riffle}</span><span><i aria-hidden="true">⌫</i>{discard}</span></p>
    <ol ref={fanRef} className="pm-fan pf-fan" data-pager-ignore="" aria-label={`Your hand, ${cards.length} card${cards.length === 1 ? "" : "s"}. ${auto ? "Auto is playing it; tap a card to read it." : hand.heading}`} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onKeyDown={onKey}>
      {cards.map((card, index) => {
        const playable = enabled(card);
        const isSelected = card.instanceId === selectedId;
        return <PhoneHandCard key={card.instanceId} card={card} index={index} count={cards.length} slot={slots[index]} playable={playable} why={why(card.instanceId)} answering={Boolean(hand.answering)} selected={isSelected}
          action={playable ? hint(card) : undefined} preview={playable ? preview(card) : null} auto={auto ? { pick: auto.pickId === card.instanceId } : null}
          onPress={() => { if (auto) onInspect(card as MatCard); else if (isSelected && playable) play(card); else select(isSelected ? null : card.instanceId!); }} />;
      })}
    </ol>
    {selected && <StandingCard key={selected.instanceId} card={selected} playable={enabled(selected)} why={why(selected.instanceId)} action={hint(selected)} preview={enabled(selected) ? preview(selected) : null} answering={Boolean(hand.answering)} still={still}
      onPlay={() => { buzz(still, [6, 30, 12]); play(selected); }} onBrowse={(step) => pickAt(selectedIndex + step)} onInspect={() => onInspect(selected as MatCard)} onClose={() => select(null)} />}
  </section>;
}

/**
 * The card you picked, stood up and enlarged above the fan so it can be read (the Design Lab's hand treatment).
 * Swipe it up to play it, sideways to flip to the next card, tap it to read every word in the inspector.
 */
function StandingCard({ card, playable, why, action, preview, answering, still, onPlay, onBrowse, onInspect, onClose }: { card: EngineCard; playable: boolean; why: WhyReason; action?: string; preview: PreviewLine | null; answering: boolean; still: boolean; onPlay: () => void; onBrowse: (step: 1 | -1) => void; onInspect: () => void; onClose: () => void }) {
  const [drag, setDrag] = useState({ x: 0, y: 0 });
  const [leaving, setLeaving] = useState(false);
  const start = useRef<{ id: number; x: number; y: number } | null>(null);
  const moved = useRef(false);
  const ready = playable && drag.y <= -SWIPE_PLAY;
  // A long press opens the whole card in the inspector, like the Read button.
  const press = useRef<number | undefined>(undefined);
  const pressed = useRef(false);
  useEffect(() => () => window.clearTimeout(press.current), []);
  const onDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    start.current = { id: event.pointerId, x: event.clientX, y: event.clientY }; moved.current = false; pressed.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
    window.clearTimeout(press.current);
    press.current = window.setTimeout(() => { if (!moved.current) { pressed.current = true; buzz(still, 6); onInspect(); } }, LONG_PRESS_MS);
  };
  const onMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const from = start.current;
    if (!from || from.id !== event.pointerId) return;
    if (pressMoved(event.clientX - from.x, event.clientY - from.y)) { moved.current = true; window.clearTimeout(press.current); }
    const x = event.clientX - from.x, y = Math.min(0, event.clientY - from.y);
    // A card that cannot be played only lifts a little, so the swipe never promises a play it cannot make.
    setDrag({ x: Math.abs(x) > Math.abs(y) ? x : 0, y: playable ? Math.max(y, -SWIPE_PLAY * 1.6) : Math.max(y, -16) });
  };
  const onCancel = () => { window.clearTimeout(press.current); start.current = null; setDrag({ x: 0, y: 0 }); };
  const onUp = () => {
    window.clearTimeout(press.current);
    const now = drag;
    start.current = null;
    setDrag({ x: 0, y: 0 });
    if (playable && now.y <= -SWIPE_PLAY) { setLeaving(true); window.setTimeout(onPlay, still ? 0 : 140); return; }
    if (Math.abs(now.x) >= SWIPE_BROWSE) onBrowse(now.x < 0 ? 1 : -1);
  };
  const state = playStateOf(playable, why);
  const speech = useHandCardSpeech(card, state);
  const badged = useBadgedFace(card);
  const verb = (action ?? (answering ? "answer" : "play")).toLowerCase();
  // Read and Back sit beside the card, never on it, so nothing covers its name, badge or price.
  return <div className={`pm-stand${ready ? " is-ready" : ""}${leaving ? " is-leaving" : ""}${playable ? " is-playable" : ""}${badged ? " is-digital" : ""}`} style={{ "--dx": `${drag.x}px`, "--dy": `${drag.y}px`, "--tilt": `${drag.x / 24}deg` } as CSSProperties}>
    {preview && <p className={`pm-stand-preview ${previewClass(preview)}`} aria-hidden="true"><i>{PREVIEW_ICON[preview.tone]}</i>{hpText(preview) ?? preview.headline}</p>}
    <div className="pm-stand-row">
      <button type="button" className="pm-stand-side pm-stand-read" onClick={onInspect} aria-label={`Read all of ${card.name}`}><span aria-hidden="true">⤢</span>Read</button>
      <button type="button" className={`pm-stand-card pm-card--${cardKind(card)}`} {...tourCard("standing-card", card)} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onCancel}
        onClick={() => { if (moved.current || pressed.current) return; if (playable) { setLeaving(true); window.setTimeout(onPlay, still ? 0 : 140); } else onInspect(); }}
        aria-label={`${speech}${refinedCardWords(card)}${carePackageCardWords(card)}. ${playable ? `Tap again to ${verb}, or swipe up.` : `${liftedWhy(card, why)} Tap to read it.`}`}>
        <CardPicture card={card} lazy={false} state={state} />
        <CarePackageMark card={card} />
        <RefinedMark card={card} />
      </button>
      <button type="button" className="pm-stand-side pm-stand-close" onClick={onClose} aria-label={`Put ${card.name} back in your hand`}><span aria-hidden="true">×</span>Back</button>
    </div>
    <p className={`pm-stand-hint${playable ? "" : " is-why"}`} aria-hidden="true">{playable ? <><span className="pm-swipe-arrow">↑</span> Swipe up or tap to {verb}</> : liftedWhy(card, why)}</p>
  </div>;
}

// ---------- Dock ----------

function PhoneDock({ status, buttons, extras, tags, tag, phase, coach }: PhoneMatProps["dock"] & { phase: MatPhase; coach: string | null }) {
  const chips = [...extras.answers, ...extras.exhausts];
  const shown = buttons.filter((button) => button.tone !== "cancel");
  return <footer className="pm-dock" aria-label="Next legal action">
    {(chips.length > 0 || tags.length > 0 || extras.scene.length > 0 || extras.combos.length > 0 || extras.offers.length > 0) && <div className="pm-chips" role="group" aria-label="Equipment, Combos, scene and tags you can use now">
      {extras.offers.map((chip) => <OfferChip key={chip.id} chip={chip} />)}
      {extras.combos.map((chip) => <button type="button" key={chip.id} className="is-combo" onClick={chip.run} title={chip.title} aria-label={`Use Combo: ${chip.label}. ${chip.kicker}. ${chip.title ?? ""}`}><span>{chip.kicker}</span><b>{chip.label}</b></button>)}
      {chips.map((chip) => <button type="button" key={chip.id} onClick={chip.run} title={chip.title}><span>{chip.kicker}</span><b>{chip.label}</b></button>)}
      {extras.scene.map((chip) => <button type="button" key={chip.id} className="is-scene" onClick={chip.run} title={chip.title} aria-label={`Use the scene: ${chip.label}. ${chip.title ?? ""}`}><span>{chip.kicker}</span><b>{chip.label}</b></button>)}
      {tags.map(({ action, name }) => <button type="button" key={`tag-${action.fighterIndex}`} className="is-tag" onClick={() => tag(action)}><span>Tag in</span><b>{name}</b></button>)}
    </div>}
    <p className="pm-dock-status"><span>{PHASE_WORD[phase]}</span>{status}</p>
    {coach && <p className="pm-coach">{coach}</p>}
    {shown.length > 0 ? <div className={`pm-dock-buttons count-${shown.length}`}>{shown.map((button) => <DockButton key={button.id} button={button} prefix="pm-dock" />)}</div>
      : <div className="pm-dock-buttons is-waiting"><span className="pm-thinking"><i /><i /><i /></span></div>}
  </footer>;
}

// ---------- Menu ----------

function PhoneMenu({ open, onClose, desk, loadout, log, exit, tableLayout, sound, wear, assist, meId, themId, canDesk }: { open: boolean; onClose: () => void; sound: PhoneMatProps["sound"]; wear: boolean; assist: boolean; meId: number; themId: number; canDesk: boolean } & PhoneMatProps["open"]) {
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

// ---------- Ascend desk (phones) ----------

export type PhoneDeskProps = {
  view: DeskView;
  /** The Ascend desk's steps, in order (app/mat/mat-view.ts ASCEND_STATIONS). */
  stations: readonly DeskView[];
  live: boolean;
  focus: number;
  market: { card: EngineCard; price: number; buy: EngineAction | null }[];
  belt: ReactNode;
  beltNote: string;
  promote: { label: string; open: () => void } | null;
  onView: (view: DeskView) => void;
  onBuy: (action: EngineAction) => void;
  onInspect: (card: MatCard) => void;
  onFinish: (() => void) | null;
  onClose: () => void;
};

const DESK_TAB: Record<DeskView, string> = { market: "Buy", belt: "Belt" };
const DESK_TITLE: Record<DeskView, string> = { market: "Market", belt: "Belt check" };

/**
 * The Ascend desk on a phone: your Focus pinned at the top (it updates as you buy), the table's steps as tabs, the
 * Market as a grid of digital cards with their price and a Buy button, and Finish pinned to the thumb zone.
 */
export function PhoneDesk({ view, stations, live, focus, market, belt, beltNote, promote, onView, onBuy, onInspect, onFinish, onClose }: PhoneDeskProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const wearOn = useWearTable() === "on";
  useModalDialog(ref, true);
  const inReach = market.filter((entry) => entry.buy).length;
  const notes: Record<DeskView, string> = { market: inReach ? `${inReach} in reach` : "none in reach", belt: beltNote };
  return <dialog ref={ref} className="pm-desk" aria-labelledby="pm-desk-title" onClose={onClose} onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <header className="pm-desk-head">
      <div><span className="eyebrow">{live ? "Ascend" : "Look only"}</span><h2 id="pm-desk-title">{DESK_TITLE[view]}</h2></div>
      <b className="pm-desk-focus" aria-live="polite" aria-label={`${focus} Focus to spend`}><StatGlyph stat="FP" /><span>{focus}</span><small>FOCUS</small></b>
      <button type="button" className="pm-icon pm-desk-close" onClick={onClose} aria-label="Close the Ascend desk"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
    </header>
    <nav className="pm-desk-tabs" aria-label="Ascend steps">{stations.map((station) => <button type="button" key={station} data-tour={`desk-tab-${station}`} aria-current={view === station ? "step" : undefined} onClick={() => onView(station)}><b>{DESK_TAB[station]}</b><small>{notes[station]}</small></button>)}</nav>
    <div className="pm-desk-body">
      {view === "market" && wearOn && <p className="market-wear-note pm-desk-wear"><WearGlyph />Durability: Weapons and Armor cost their Wear price.</p>}
      {view === "market" && <ul className="pm-desk-market" aria-label="Market">
        {market.map(({ card, price, buy }) => { const worn = wearOn && wearPrice(card) !== null; return <li key={card.instanceId} className={buy ? "is-affordable" : ""}>
          <button type="button" className="pm-desk-card" onClick={() => onInspect(card as MatCard)} aria-label={`Read ${card.name}`}><CardPicture card={card} price state={buy || !live ? undefined : { playable: false, why: marketWhy(price, focus) }} /></button>
          <button type="button" className="pm-desk-buy" {...tourCard("market-card", card)} disabled={!buy || !live} onClick={() => buy && onBuy(buy)} aria-label={buy ? buyLabel(`Buy ${card.name}`, price, worn) : `${card.name} costs ${price} Focus${worn ? ", Durability price" : ""}`}>
            {worn && <WearGlyph />}{!live ? <>Costs <span>{price}</span></> : buy ? <>Buy <span>{price}</span></> : price > focus ? <>Need <span>{price - focus}</span> more</> : <>Costs <span>{price}</span></>}
          </button>
        </li>; })}
      </ul>}
      {view === "belt" && <div className="pm-desk-station">{belt}</div>}
    </div>
    {onFinish && <footer className="pm-desk-foot">
      {promote && view !== "belt" && <button type="button" className="pm-desk-promote" onClick={promote.open}>{promote.label}</button>}
      <button type="button" className={`pm-desk-finish${promote ? " is-quiet" : ""}`} data-tour="desk-finish" onClick={onFinish}>{promote ? "Finish without promoting" : "Finish turn → Hide"}</button>
    </footer>}
  </dialog>;
}
