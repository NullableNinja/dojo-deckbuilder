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
import { useBackCloses } from "../shell/use-back-closes";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { plural } from "../career/career-labels";
import { artistUrl, facingProps, fighterIllustrationUrl, presentationSlug } from "../cards/card-art";
import type { EngineCard } from "./clash-engine.ts";
import type { EngineAction, EngineGame, EnginePending, EngineSeat } from "./engine-session.ts";
import { phoneSeatLabel } from "./seat-label";
import { useFighterRank } from "../forge/fighter-rank";
import { DockButton, MomentumMeter, HabitChip, OfferChip, OpponentRing, PHASE_WORD, StatGlyph, phaseWord, bossTitle, healthTier, hpValueText, useHpTrail, type DeskView, type MatButton, type MatCard, type MatExtras, type Vfx } from "./mat-parts";
import { seatStats, statusChips, statusLabels, type Exchange, type MatPhase, type PreviewLine } from "./mat-view.ts";
import cardPlaceholderUrl from "../assets/art/card-placeholder-v2.webp";
import { DurabilityStamp, useWearTable, WearGlyph } from "./durability-parts";
import { carePackageOn } from "../play/care-package";
import { CarePackageStamp } from "../play/care-package-parts";
import { DeckRiffle } from "./deck-shuffle";
import { AutoButton, AutoTakeOverBar, type AutoSeat } from "./auto-battle-ui";
import { handReasons } from "./why-chip.ts";
import "./phone-mat.css";
import { saveStorage, tryWrite } from "../platform/save-store.ts";
import { saveKey } from "../platform/save-manifest.ts";
import { MatSlotStrip } from "./mat-slot-strip";
import type { MatSlotProps } from "./mat-slots";
import { PhoneArena } from "./phone-arena";
import type { PhoneDecision } from "./phone-decisions";
import { focusHandCard, PhoneHandFan } from "./phone-hand-fan";
import { ghostValueWords, hpBarWords, hpGhost, type HpGhost } from "./hp-ghost";
import { PhoneHandList } from "./phone-hand-list";
import { useMediaQuery } from "../ui/use-media-query";
import { SIDEWAYS_PHONE_QUERY } from "./sideways-phone";
import { PhoneStatGlossary } from "./phone-stat-glossary";
import { commitAccessibleName, commitLabel } from "./dock-commit-label.ts";
import { dockSignature } from "./dock-settle.ts";
import { useDockSettle } from "./dock-settle-hook.ts";
import { useHandSwipeSeen } from "./hand-layout-setting";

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
    tryWrite(saveStorage, LAYOUT_KEY, next); // storage blocked: the choice lasts this visit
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
  /** The type of the card's primary action (HAND_PRIORITY), which ranks the card that stands up by default. */
  action: (card: EngineCard) => string | null;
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
  dock: { decision: PhoneDecision; buttons: MatButton[]; extras: MatExtras; tags: EngineAction[]; tag: (action: EngineAction) => void };
  arena: { incoming: EngineCard | null; exchange: Exchange | null; latest: { text: string; kind: string } | null; coach: string | null; takeTheHit: PreviewLine | null; thinking: string | null; vfx: Vfx | null; location: MatCard | null };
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
  const [menu, setMenu] = useState<"menu" | "phase" | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const [statsSeat, setStatsSeat] = useState<number | null>(null);
  const wearOn = useWearTable() === "on";
  const autoOn = Boolean(auto?.style);
  const swipeSeen = useHandSwipeSeen();
  const why = handReasons(game, me.id);
  const nextAutoCard = hand.cards.find((card) => card.instanceId === auto?.pickId);
  const selected = !autoOn && hand.selectedId ? hand.cards.find((card) => card.instanceId === hand.selectedId) ?? null : null;
  const selectedPreview = selected ? hand.preview(selected) : null;
  // The stood card's Read and To hand, in the dock row (design study W2-14).
  const stand = selected ? { name: selected.name, read: () => props.open.inspect(selected as MatCard), back: () => { const index = hand.cards.indexOf(selected); hand.select(null); focusHandCard(index); } } : undefined;
  // Held sideways, Hand list sits at the foot of the action column, under the right thumb; a stood card's pager browses
  // instead. Only PhoneDock carries it: under any other dock (Auto's bar) Hand list stays in the hand, so it never
  // disappears with the dock (docs/decisions/sideways-hand-sheets.md).
  const dock: "phone" | "auto" = autoOn ? "auto" : "phone";
  const listInDock = useMediaQuery(SIDEWAYS_PHONE_QUERY) && dock === "phone";
  const openList = () => setListOpen(true);
  return <div className={`phone-mat phase-${phase}${selected ? " has-stand" : ""}${hand.answering && !autoOn ? ` is-answering is-answering--${hand.answering}` : ""}${over ? " is-over" : ""}${still ? " is-still" : ""}${autoOn ? " is-auto" : ""}`}>
    <PhoneTopBar round={game.round} phase={phase} word={phaseWord(game, phase)} over={over} wear={wearOn} assist={carePackageOn(game.definition)} onMenu={() => setMenu("menu")} onPhase={() => setMenu("phase")} onLog={props.open.log} auto={auto && !over ? <AutoButton auto={auto} variant="phone" /> : null} />
    <div className="pm-field">
      {props.briefing && <div className="pm-briefing">{props.briefing}</div>}
      {props.crowd.on && <PhoneOpponentRail game={game} seat={me.id} {...props.crowd} />}
      {props.slots && <MatSlotStrip area="hud" {...props.slots} />}
      {props.telegraph}
      <PhoneHud game={game} seat={them} side="ai" ghost={hpGhost(selectedPreview, "ai", them.maxHp)} name={props.names.them} kicker={props.names.themKicker} onStats={() => setStatsSeat(them.id)} onLoadout={() => props.open.loadout(them.id)} />
      <PhoneArena {...props.arena} game={game} me={me} them={them} selected={selected} selectedPreview={selectedPreview} still={still} onInspect={props.open.inspect} onLoadout={props.open.loadout} onLog={props.open.log} />
      <PhoneHud game={game} seat={me} side="player" ghost={hpGhost(selectedPreview, "player", me.maxHp)} name={props.names.me} kicker={props.names.meKicker} onStats={() => setStatsSeat(me.id)} onLoadout={() => props.open.loadout(me.id)} />
    </div>
    <div className="pm-side">
      {!over && <PhoneHandFan hand={hand} why={why} onList={openList} listButton={!listInDock} still={still} deck={me.deck.length} discard={me.discard.length} riffle={<DeckRiffle events={game.events} seat={me.id} still={still} />} onInspect={props.open.inspect} auto={autoOn ? { pickId: auto!.pickId } : null} />}
      {!over && !autoOn && props.slots && <MatSlotStrip area="actions" {...props.slots} />}
      {!over && (dock === "auto" ? <footer className="pm-dock pm-dock--auto" aria-label="Auto is playing your seat"><AutoTakeOverBar auto={auto!} variant="phone" checkpoint={`Round ${game.round} · ${nextAutoCard ? `Next: ${nextAutoCard.name}` : props.autoCheckpoint}`} merit={props.autoMerit} showEstimate={props.autoPays} /></footer>
        : <PhoneDock {...props.dock} seat={me} game={game} swipeTip={!swipeSeen && hand.cards.length > 1 && !hand.selectedId} commit={selected ? hand.hint(selected) ?? "Play selected card" : undefined} inspectHint={selected && props.arena.coach ? `Read ${selected.name} for its full rule.` : undefined} stand={stand} onList={listInDock && !selected ? openList : undefined} />)}
    </div>
    <PhoneStatGlossary game={game} seat={statsSeat === null ? null : game.players[statsSeat] ?? null} mine={statsSeat === me.id} onCombos={() => props.open.combos(me.id)} onClose={() => setStatsSeat(null)} />
    <PhoneHandList hand={hand} why={why} open={listOpen && !over} onClose={() => setListOpen(false)} readOnly={autoOn} />
    <PhoneMenu open={menu !== null} explain={menu === "phase"} phase={phase} onClose={() => setMenu(null)} {...props.open} sound={props.sound} wear={wearOn} assist={carePackageOn(game.definition)} meId={me.id} themId={them.id} canDesk={phase === "player-ascend"} />
  </div>;
}

// ---------- Top bar ----------

const STEPS: { phase: MatPhase; label: string; short: string }[] = [
  { phase: "player-initiate", label: "Initiate", short: "Prep" },
  { phase: "player-yell", label: "Yell", short: "Attack" },
  { phase: "player-ascend", label: "Ascend", short: "Upgrade" },
];
/** A phase by its one mat name, with the rules term once: "Attack (Yell)". Other windows keep their word. */
const phaseName = (phase: MatPhase) => { const step = STEPS.find((entry) => entry.phase === phase); return step ? `${step.short} (${step.label})` : PHASE_WORD[phase]; };
const PHASE_HELP: Record<MatPhase, string> = {
  "player-initiate": "Prepare your fighter. Tag before equipping, then move on to Yell when ready.",
  "player-yell": "Attack, practice a Defense for Focus, or play a legal support card. Ascend when you’re finished.",
  "player-ascend": "Spend Focus in the Market, check whether you can promote, then finish your turn.",
  "defense-window": "Answer the open choice. When an attack is incoming, match its lane with a legal Defense or take the hit.",
  "reversal-window": "Choose a legal counterattack or decline the Reversal.",
  "ai-ready": "The other seat is playing. You can inspect your hand while it goes.",
};

function PhoneTopBar({ round, phase, word, over, wear, assist, onMenu, onPhase, onLog, auto }: { round: number; phase: MatPhase; word: string; over: boolean; wear: boolean; assist: boolean; onMenu: () => void; onPhase: () => void; onLog: () => void; auto?: ReactNode }) {
  const yourTurn = STEPS.some((step) => step.phase === phase);
  const reacting = phase === "defense-window" || phase === "reversal-window";
  return <header className={`pm-top${auto ? " has-auto" : ""}`}>
    <div className="pm-brand"><img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width="30" height="30" /><b>Dojo <span>Deckbuilder</span></b></div>
    <button type="button" className="pm-icon pm-menu-button" data-mat-menu="" onClick={onMenu} aria-haspopup="dialog" aria-label="Mat menu"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg><small>Menu</small></button>
    <div className="pm-turn" aria-live="polite">
      <b className="pm-round"><small>Round</small>{round}</b>
      {wear && <span className="pm-wear" role="note" aria-label="House rule: Durability is on" title="House rule: Durability is on"><WearGlyph /><small aria-hidden="true">Wear</small></span>}
      {assist && <span className="pm-assist" role="note" aria-label="Assist: Care Package used" title="Assist: Care Package used"><small aria-hidden="true">Care</small></span>}
      {over ? <span className="pm-turn-word">Match over</span>
        : yourTurn ? <ol className="pm-steps" aria-label="Your turn">{STEPS.map((step) => <li key={step.phase} aria-current={step.phase === phase ? "step" : undefined}>{step.phase === phase ? <button type="button" aria-label={`Explain ${step.label}`} aria-haspopup="dialog" onClick={onPhase}>{step.short}</button> : step.short}</li>)}</ol>
        : <span className={`pm-turn-word${reacting ? " is-window" : ""}`}>{reacting ? `Your ${word.toLowerCase()}` : "Opponent's turn"}</span>}
    </div>
    {auto && <div className="pm-auto">{auto}</div>}
    <button type="button" className="pm-icon pm-log-button" onClick={onLog} aria-label="Fight log"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z M9 8h6M9 12h6M9 16h3" /></svg><small>Log</small></button>
  </header>;
}

// ---------- Fighter strips ----------

function PhoneHud({ game, seat, side, ghost, name, kicker, onStats, onLoadout }: { game: EngineGame; seat: EngineSeat; side: "player" | "ai"; ghost: HpGhost | null; name: string; kicker?: string; onStats: () => void; onLoadout: () => void }) {
  const fighter = seat.character as MatCard;
  const belt = game.definition.progression.belts[seat.beltIndex];
  const stats = seatStats(game, seat);
  // Each status's short badge for the strip ("Tempo lock", "ATK +2"); the full labels name it everywhere else.
  const chips = statusChips(seat, game, Infinity);
  const statuses = chips.map((chip) => chip.full);
  const percent = Math.max(0, Math.min(100, seat.hp / Math.max(1, seat.maxHp) * 100));
  const { trail, healed, hurt } = useHpTrail(percent);
  const portrait = fighterIllustrationUrl(fighter) ?? artistUrl(fighter) ?? cardPlaceholderUrl;
  const who = side === "player" ? "You" : seat.isBoss ? "Boss" : "Opponent";
  // A Boss's strip names the Boss; the stage ("Rival · stage 1 of 3") is its small line (mobile audit modes-13).
  const title = fighter.name;
  const rank = useFighterRank(seat.id, fighter.catalogId);
  const seatLabel = seat.isBoss ? bossTitle(game) : phoneSeatLabel({ side, name, title, kicker });
  return <section data-tour={side === "player" ? "hud-self" : "hud-opponent"} className={`pm-hud pm-hud--${side} hp-tier-${healthTier(seat.hp, seat.maxHp)}${seat.isBoss ? " is-boss" : ""}`} aria-label={`${who}: ${fighter.name}${rank ? `, ${rank}` : ""}, ${hpValueText(seat.hp, seat.maxHp)}, ${seat.focus} Focus, ${belt.name} Belt`}>
    <button type="button" className={`pm-hud-portrait${hurt ? " is-hurt" : ""}`} key={hurt} onClick={onLoadout} aria-haspopup="dialog" aria-label={`${fighter.name}: stats and loadout${statuses.length ? `, effects: ${statuses.join(", ")}` : ""}${game.comboRules ? ", Combos known" : ""}`}>
      <img src={portrait} alt="" decoding="async" {...facingProps(portrait)} />
      <small className="pm-portrait-label" aria-hidden="true">Kit</small>
      <b className="pm-belt" data-belt={presentationSlug(belt.name)}>{belt.name}</b>
    </button>
    {/* One row (W1-01): the name with the first effect, HP and Focus; the rest is behind Stats, one tap away. More effects
        than the first are a "+N" pill after it (M1), a 44px button that opens Stats, clear of the portrait's button. */}
    <p className="pm-hud-name" title={title}><b>{title}</b>{chips[0] && <span className="pm-status" title={chips[0].full}>{chips[0].short}</span>}{statuses.length > 1 && <button type="button" className="pm-status-more" onClick={onStats} aria-haspopup="dialog" aria-label={`${statuses.length - 1} more ${statuses.length === 2 ? "effect" : "effects"}: ${statuses.slice(1).join(", ")}. Open Stats`}><span className="pm-status">+{statuses.length - 1}</span></button>}{seatLabel && <small>{seatLabel}</small>}</p>
    <button type="button" className="pm-stat-glossary-trigger" onClick={onStats} aria-haspopup="dialog" aria-label={`Stats for ${fighter.name}: Attack ${stats.atk}, Defense ${stats.def}, Speed ${stats.speed}${statuses.length ? `, ${statuses.length} ${statuses.length === 1 ? "effect" : "effects"}` : ""}${side === "ai" ? `, ${seat.hand.length} cards in hand` : ", Combos"}`}>Stats</button>
    <div className="pm-hud-main">
      <div className="pm-hp" role="progressbar" aria-label={`${fighter.name} health`} aria-valuemin={0} aria-valuemax={seat.maxHp} aria-valuenow={seat.hp} aria-valuetext={`${hpValueText(seat.hp, seat.maxHp)}${ghostValueWords(ghost)}`}>
        <i className="pm-hp-trail" style={{ width: `${trail}%` }} />
        <i className="pm-hp-fill" style={{ width: `${percent}%` }} />
        {ghost && <i className={`pm-hp-ghost${ghost.lethal ? " is-lethal" : ""}`} style={{ left: `${ghost.from}%`, width: `${ghost.width}%` }} />}
        {healed > 0 && <i key={healed} className="pm-hp-heal" />}
      </div>
      <strong className="pm-hp-value" aria-hidden="true">{hpBarWords(seat.hp, seat.maxHp, ghost)}</strong>
      <MomentumMeter game={game} seat={seat} compact />
      {side === "ai" && seat.roster && <ol className="pm-roster" aria-label="Team">{seat.roster.map((entry, index) => {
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
      <b className="pm-focus" aria-hidden="true" title={`${seat.focus} Focus`}><StatGlyph stat="FP" /><span>{seat.focus}</span><small>FOCUS</small></b>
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

type StandActions = { name: string; read: () => void; back: () => void };

/** The dock's main row: the next legal actions, flanked by the stood card's Read and To hand when a card stands. */
function DockRow({ shown, waiting, stand }: { shown: MatButton[]; waiting: boolean; stand?: StandActions }) {
  const buttons = shown.length > 0 ? <div className={`pm-dock-buttons count-${shown.length}`}>{shown.map((button) => <DockButton key={button.id} button={button} prefix="pm-dock" />)}</div>
    : waiting && <span className="pm-thinking" aria-hidden="true"><i /><i /><i /></span>;
  if (!stand) return buttons || null;
  return <div className="pm-dock-row">
    <button type="button" className="pm-dock-stand pm-dock-read" onClick={stand.read} aria-label={`Read all of ${stand.name}`}><span aria-hidden="true">⤢</span>Read</button>
    {buttons || <span />}
    <button type="button" className="pm-dock-stand pm-dock-back" onClick={stand.back} aria-label={`To hand: put ${stand.name} back in your hand`}><span aria-hidden="true">×</span>To hand</button>
  </div>;
}

/** `swipeTip`: until the player's first swipe along the hand, the owner line says the hand browses by swiping (the tip
 *  takes no room from the hand; mat HUD review). */
function PhoneDock({ decision, buttons, extras, tags, tag, seat, game, commit, inspectHint, stand, onList, swipeTip = false }: PhoneMatProps["dock"] & { seat: EngineSeat; game: EngineGame; commit?: string; inspectHint?: string; stand?: StandActions; onList?: () => void; swipeTip?: boolean }) {
  const chips = [...extras.answers, ...extras.exhausts];
  const shown = buttons.filter((button) => button.tone !== "cancel").map((button) => {
    if (button.id !== "use" || !commit) return button;
    const label = commitLabel(commit);
    return { ...button, label, ariaLabel: commitAccessibleName(label, button.label, stand?.name ?? "") };
  });
  const railRef = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(0);
  const chipCount = chips.length + extras.scene.length + extras.habits.length + extras.combos.length + extras.offers.length;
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
  const settle = useDockSettle(dockSignature(shown, [...extras.offers, ...extras.combos, ...chips, ...extras.scene, ...extras.habits]));
  return <footer className="pm-dock" aria-label="Next legal action" {...settle}>
    <div className={`pm-decision is-${decision.priority}`} role="status" aria-live="polite">
      <span className="pm-decision-owner">{decision.owner} <small>· Round {game.round}</small>{swipeTip && <span className="pm-swipe-tip"> · Swipe the hand to browse</span>}</span>
      <b>{decision.title}</b>
      {decision.detail && <p>{decision.detail}</p>}
      {inspectHint && <p className="pm-decision-guide">{inspectHint}</p>}
      {more > 0 && <small className="pm-chips-more">{plural(more, "more action")} →</small>}
    </div>
    {onList && <button type="button" className="pm-dock-secondary pm-dock-list" aria-haspopup="dialog" onClick={onList}>Hand list</button>}
    <DockRow shown={shown} waiting={decision.priority === "wait"} stand={stand} />
    <PhoneLineup seat={seat} tags={tags} tag={tag} game={game} />
    {chipCount > 0 && <div ref={railRef} className="pm-chips" onScroll={updateMore} role="group" aria-label="Other legal actions">
      {extras.offers.map((chip) => <OfferChip key={chip.id} chip={chip} />)}
      {extras.combos.map((chip) => <button type="button" key={chip.id} className="is-combo" onClick={chip.run} title={chip.title} aria-label={`Use Combo: ${chip.label}. ${chip.kicker}. ${chip.warning ? `${chip.warning}. ` : ""}${chip.title ?? ""}`}><span>{chip.kicker}</span><b>{chip.label}</b>{chip.warning && <small className="combo-warning">{chip.warning}</small>}</button>)}
      {chips.map((chip) => <button type="button" key={chip.id} onClick={chip.run} title={chip.title}><span>{chip.kicker}</span><b>{chip.label}</b></button>)}
      {extras.scene.map((chip) => <button type="button" key={chip.id} className="is-scene" onClick={chip.run} title={chip.title} aria-label={`Use the scene: ${chip.label}. ${chip.title ?? ""}`}><span>{chip.kicker}</span><b>{chip.label}</b></button>)}
      {extras.habits.map((chip) => <HabitChip key={chip.id} chip={chip} />)}
    </div>}
  </footer>;
}

// ---------- Menu ----------

function PhoneMenu({ open, explain, phase, onClose, desk, loadout, log, exit, tableLayout, reference, sound, wear, assist, meId, themId, canDesk }: { open: boolean; explain: boolean; phase: MatPhase; onClose: () => void; sound: PhoneMatProps["sound"]; wear: boolean; assist: boolean; meId: number; themId: number; canDesk: boolean } & PhoneMatProps["open"]) {
  const ref = useRef<HTMLDialogElement>(null);
  const backToFight = useRef<HTMLButtonElement>(null);
  useModalDialog(ref, open);
  // The menu opens on "Back to the fight", the way out most players want, after showModal (the effect above) has put
  // focus on the sheet's first control. Not React's autoFocus: this sheet stays mounted, and focusing it while closed
  // only forced a layout of the whole new mat on entry.
  useEffect(() => { if (open) backToFight.current?.focus(); }, [open]);
  useBackCloses("mat-menu", open, onClose);
  const then = (run: () => void) => () => { onClose(); run(); };
  return <dialog ref={ref} className="pm-menu" aria-labelledby="pm-menu-title" onClose={onClose} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="pm-menu-sheet">
      <header><span className="eyebrow">Mat menu</span><h2 id="pm-menu-title">Between punches</h2></header>
      {wear && <section className="pm-menu-match" aria-label="This match"><span className="eyebrow">This match</span><DurabilityStamp /><p>Weapons and Armor wear out with use and can break. The Market charges their Wear price.</p></section>}
      {assist && <section className="pm-menu-match" aria-label="This match's assist"><span className="eyebrow">This match</span><CarePackageStamp /><p>Five Common cards from your Care Package are shuffled into your deck for this bout only.</p></section>}
      <details className="pm-menu-match" open={explain || undefined}>
        <summary>Explain this phase</summary><p><b>{phaseName(phase)}</b> · {PHASE_HELP[phase]}</p>
      </details>
      <details className="pm-menu-match"><summary>Hand gestures</summary><p>Swipe sideways to browse cards. Tap a card to lift it, then Read for its rule. Swipe a playable lifted card up to commit it.</p></details>
      <div className="pm-menu-grid">
        <button type="button" onClick={then(() => desk("market"))}><b>Market</b><small>{canDesk ? "Buy for your deck" : "Browse now · buy during Ascend"}</small></button>
        <button type="button" onClick={then(() => desk("belt"))}><b>Belt ledger</b><small>Your road to Black</small></button>
        <button type="button" onClick={then(log)}><b>Fight log</b><small>Every filing so far</small></button>
        {reference && <button type="button" onClick={then(reference)}><b>Look up a rule or card</b><small>Your match stays saved</small></button>}
        <button type="button" onClick={then(() => loadout(meId))}><b>Your loadout</b><small>Gear, Combos, stat sources</small></button>
        <button type="button" onClick={then(() => loadout(themId))}><b>Their loadout</b><small>Know your opponent</small></button>
        <button type="button" aria-pressed={sound.on} onClick={sound.toggle}><b>Sound {sound.on ? "on" : "off"}</b><small>Paper Foley</small></button>
        <button type="button" onClick={then(tableLayout)}><b>Full table</b><small>Wider side panels and more scrolling</small></button>
      </div>
      <footer>
        <button type="button" ref={backToFight} className="button primary" onClick={onClose}>Back to the fight</button>
        <button type="button" className="button ghost pm-leave" onClick={then(exit)}>Leave the mat</button>
      </footer>
    </div>
  </dialog>;
}
