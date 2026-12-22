// The pieces of the game mat that every layout shares: whose eyes the mat sees through, how a hand card is used and
// labelled, the coach and dock wording, damage-preview text, and small visual parts (stat glyphs, the Free-for-All
// ring). The table (app/mat/match-table.tsx) and the phone mat (app/mat/phone-mat.tsx) both draw from here. No rules
// live here: everything reads the engine's state and legal actions.
import { faceOfDealt } from "../forge/card-forge";
import { createContext, memo, useContext, useEffect, useRef, useState } from "react";
import type { Impact } from "./hit-feedback";
import { artistUrl, fighterIllustrationUrl } from "../cards/card-art";
import { CardFace, type FaceCard } from "../cards/card-face";
import { samePlayState, type PlayState } from "./why-chip.ts";
import { faceModel } from "../cards/card-face-model.ts";
import "./mat-momentum.css";
import type { EngineCard } from "./clash-engine.ts";
import { programEndsAttacks } from "../../engine/combos/program-ops.mjs";
import { cardKind, isAttackCard, isDefenseCard, num } from "./card-kind.ts";
import type { EngineAction, EngineGame, EnginePending, EngineSeat } from "./engine-session.ts";
import { legalGuards } from "./guard-choice.ts";
import { dockSignature } from "./dock-settle.ts";
import { useDockSettle } from "./dock-settle-hook.ts";
import { pressThenRun } from "./press-then-run.ts";
import { primaryAction } from "./hand-action.ts";
export { primaryAction } from "./hand-action.ts";
import { comboChip, goesFirst, isOwnChoice, isTempoChip, momentumMeter, standingOfferSheet, statusLabels, windowAnswers, type MatPhase, type PreviewLine, type PreviewTone } from "./mat-view.ts";
import type { ArenaMoment } from "./arena-moment";
import "../play/goes-first.css";

export type MatCard = EngineCard & { timing?: string | null; flavorText?: string | null; details?: Record<string, string | number> };
/**
 * Whose eyes the mat sees through. Seat 0 against the computer; in pass-and-play and postcard duels the seat
 * changes, so sub-components read it from context instead of assuming seat 0.
 */
export const SeatContext = createContext({ me: 0, them: 1 });
export const useSeats = () => useContext(SeatContext);
/** One name per phase on the mat (new-player pass, row 4): the tabs' Prep · Attack · Upgrade. The rules terms (Initiate,
 * Yell, Ascend) appear once, in the phase explainer ("Attack (Yell)"), in PHASE_HELP and in screen-reader labels. */
export const PHASE_WORD: Record<MatPhase, string> = { "player-initiate": "PREP", "player-yell": "ATTACK", "player-ascend": "UPGRADE", "defense-window": "REACTION", "reversal-window": "REVERSAL", "ai-ready": "OPPONENT" };
/** The phase word to show: a choice your own card asks for (Wild Swing's pick) reads CHOICE, not REACTION. */
export const phaseWord = (game: EngineGame, phase: MatPhase) => phase === "defense-window" && isOwnChoice(game) ? "CHOICE" : PHASE_WORD[phase];
/** Desk and phone say the same thing to a screen reader about End turn. */
export const END_TURN_WORDS = "End turn: Hide puts your hand away and draws a fresh one";
export { cardKind, isAttackCard, isDefenseCard, num } from "./card-kind.ts";
const HP_BANDS = [80, 60, 40, 20]; // above 80% band 5 … below 20% band 1
export const hpBand = (percent: number) => 5 - HP_BANDS.filter((edge) => percent <= edge).length;
/** Which status look the life bar takes (strongest first): an arena draft effect, or a real damage-prevention status. */
export function hpMood(seat: EngineSeat) {
  const arena = (seat as EngineSeat & { arena?: { effects: { id: string; stacks: number }[] } }).arena?.effects ?? [];
  const has = (id: string) => arena.some((entry) => entry.id === id);
  const guarded = has("barrier") || seat.statuses.some((status) => status.action === "preventDamage" && Number(status.amount) > 0);
  return [has("freeze") && "frozen", has("shock") && "shocked", has("poison") && "poisoned", has("burn") && "burning", guarded && "guarded", has("papercut") && "bleeding", has("wetfloor") && "soaked", has("brittle") && "creased", has("haste") && "rushed"].filter(Boolean) as string[];
}

export function bossTitle(game: EngineGame) {
  const boss = game as unknown as { stageIndex?: number; stages?: unknown[]; stage?: () => { title: string } | undefined };
  const stage = typeof boss.stage === "function" ? boss.stage() : undefined;
  const count = boss.stages?.length ?? 3;
  // A one-stage plan (a Story Mode act elite) is a single fight, not a ladder.
  return stage ? count > 1 ? `${stage.title} · stage ${(boss.stageIndex ?? 0) + 1} of ${count}` : stage.title : "Boss";
}

export function actionHint(action: EngineAction | null) {
  if (!action) return undefined;
  if (action.replaceCardIds?.length) return "Swap Weapon";
  return ({ "play-attack": "Attack", "play-card": "Play", practice: "Practice", "bad-habit-focus": "Discard for +1 Focus" } as Record<string, string>)[action.type];
}

export function answerHint(choice: EnginePending) {
  return choice.kind === "defense" ? "Block" : choice.kind === "reversal" ? "Reversal" : "React";
}

const ANSWER_VERB: Record<string, string> = { defense: "Block with", reversal: "Strike back with", reaction: "React with" };
const titleCase = (word: string) => `${word.slice(0, 1)}${word.slice(1).toLowerCase()}`;

/**
 * The action pill's label for using the selected card. A digital card's label names its type and its labelled
 * number and zone from the card's own data ("Play Attack · 3 Power · Low", "Block with Defense · 2 Guard · Any"),
 * since its face no longer carries an action pill.
 */
function playLabel(card: EngineCard, handChoice: EnginePending | null, action: EngineAction | null) {
  if (isDigitalCard(card) && !action?.replaceCardIds?.length && action?.type !== "bad-habit-focus") {
    const face = card as unknown as FaceCard;
    const model = faceModel(face);
    const verb = handChoice ? ANSWER_VERB[handChoice.kind] ?? "Answer with" : action?.type === "practice" ? "Practice" : "Play";
    const facts = [model.key && `${model.key.value} ${titleCase(model.key.word)}`, model.zone && titleCase(model.zone)].filter(Boolean);
    return [`${verb} ${face.designType}`, ...facts].join(" · ");
  }
  if (handChoice) return `${answerHint(handChoice)} · ${card.name}`;
  if (action?.type === "play-attack") return "Declare Attack →";
  if (action?.type === "bad-habit-focus") return actionHint(action)!;
  return `${actionHint(action) ?? "Play"} · ${card.name}`;
}

export { healthTier, healthTierWord, hpValueText } from "../ui/hp-words.ts";

export function dockLabel(game: EngineGame, phase: MatPhase, selected: EngineCard | null, handChoice: EnginePending | null, HUMAN: number) {
  if (handChoice) return handChoice.kind === "defense" ? `Defend ${handChoice.zone ?? ""} or take it` : handChoice.kind === "reversal" ? "Reversal or decline" : "React or pass";
  if (game.pendingChoice?.playerId === HUMAN) return "Make your decision";
  if (phase === "player-initiate") return "Equipment first";
  if (phase === "player-yell") return selected ? `${selected.name} selected` : `${game.players[HUMAN].attackCount ?? 0} attack${game.players[HUMAN].attackCount === 1 ? "" : "s"} played`;
  if (phase === "player-ascend") return `${game.players[HUMAN].focus} Focus to spend`;
  return "Opponent's turn";
}

export function handHeading(game: EngineGame, phase: MatPhase, handChoice: EnginePending | null, human: EngineSeat) {
  if (handChoice?.kind === "defense") return `Defend ${handChoice.zone ?? "the strike"} or let it land`;
  if (handChoice?.kind === "reaction") return handChoice.window === "after-block" ? "Blocked! Play an after-Block Reaction or pass" : "Play a Reaction or pass";
  if (handChoice?.kind === "reversal") return "Return the favor immediately";
  if (game.pendingChoice) return "Waiting on a decision";
  if (phase === "player-initiate") return human.hand.some((card) => ["Weapon", "Gear", "Defense Equipment"].includes(card.subtype ?? "")) ? "Equip before the yelling starts" : "No Equipment in hand · Start attacking →";
  if (phase === "player-yell") return "Choose your next card";
  if (phase === "player-ascend") return "Spend Focus at the Upgrade desk";
  return "The opponent's turn";
}

export function coachLine(game: EngineGame, phase: MatPhase, legal: EngineAction[], selected: EngineCard | null, handChoice: EnginePending | null, waiting: string) {
  if (game.winner !== null) return "The field test is over. A rematch is one click away.";
  if (handChoice?.kind === "defense") return handChoice.options.length > 1 ? `A ${handChoice.zone} Attack is incoming. Glowing cards cover that zone; play one or take the hit.` : "No Defense in hand covers that zone. Base DEF still applies.";
  if (handChoice?.kind === "reversal") return "You blocked with a Defense. Choose an Attack for a Reversal, or decline.";
  if (phase === "player-initiate") return legal.some((action) => action.type === "play-card") ? "Equip any Equipment you want before Yell. Each Equip generates its printed Focus." : "Nothing to equip · Start attacking →";
  if (phase === "player-yell") return selected ? `Declare ${selected.name}, or pick another card.` : legal.some((action) => action.type === "play-attack") ? "Pick an Attack, practice a Defense for Focus, or play a Kata or Consumable." : "No legal Attacks. Play support cards, or Done · Upgrade →";
  if (phase === "player-ascend") return "Buy from the Market and promote if your Belt is ready. Then End turn.";
  return waiting;
}

/**
 * The Free-for-All ring: every opponent at a glance (portrait, HP, statuses), the one your Attacks target, who is
 * attacking now, and a K.O. stamp on everyone already out. Choosing a fighter makes them your target.
 */
export function OpponentRing({ game, me, target, attacker, onTarget }: { game: EngineGame; me: number; target: number; attacker: number | null; onTarget: (seat: number) => void }) {
  const seats = game.players.map((seat, index) => ({ seat, index })).filter(({ index }) => index !== me);
  return <section className="ffa-ring" aria-label="Opponents">
    <span className="ffa-ring-title">Free-for-All · {seats.filter(({ seat }) => !seat.eliminated && seat.hp > 0).length} still standing · choose your target</span>
    <ul>{seats.map(({ seat, index }) => {
      const out = seat.eliminated || seat.hp <= 0;
      const portrait = fighterIllustrationUrl(seat.character) ?? artistUrl(seat.character);
      const labels = statusLabels(seat, game).filter((label) => !isTempoChip(label)).slice(0, 2);
      return <li key={index}><button type="button" className={`ffa-seat${index === target ? " is-target" : ""}${out ? " is-out" : ""}${index === attacker ? " is-attacking" : ""}`} aria-pressed={index === target} disabled={out} onClick={() => onTarget(index)}
        aria-label={`${seat.character.name}, ${out ? "knocked out" : `${seat.hp} of ${seat.maxHp} HP`}${index === target ? ", your target" : ""}${index === attacker ? ", attacking you" : ""}`}>
        {portrait && <img src={portrait} alt="" />}
        <span className="ffa-seat-copy"><b>{seat.character.name.split(",")[0]}</b><small>{out ? "Out" : `${seat.hp} / ${seat.maxHp} HP`}</small>{labels.length > 0 && <small className="ffa-seat-status">{labels.join(" · ")}</small>}</span>
        <i className="ffa-seat-hp" style={{ width: `${Math.max(0, seat.hp) / Math.max(1, seat.maxHp) * 100}%` }} aria-hidden="true" />
        {index === target && !out && <span className="ffa-seat-tag" aria-hidden="true">Target</span>}
        {index === attacker && <span className="ffa-seat-tag is-attacking" aria-hidden="true">Attacking you</span>}
        {out && <span className="ffa-seat-stamp" aria-hidden="true">K.O.</span>}
      </button></li>;
    })}</ul>
  </section>;
}

/**
 * The Free-for-All targets inside the desktop score bar: every opponent as a small portrait chip under the Target's HP,
 * always on screen (the stage below it can sit under the bar). Tap one to make it your target.
 */
export function TargetChips({ game, me, target, attacker, onTarget }: { game: EngineGame; me: number; target: number; attacker: number | null; onTarget: (seat: number) => void }) {
  const seats = game.players.map((seat, index) => ({ seat, index })).filter(({ index }) => index !== me);
  return <div className="hud-targets" role="group" aria-label="Free-for-All: choose your target">
    {seats.map(({ seat, index }) => {
      const out = seat.eliminated || seat.hp <= 0;
      const portrait = fighterIllustrationUrl(seat.character) ?? artistUrl(seat.character);
      return <button key={index} type="button" className={`hud-target${index === target ? " is-target" : ""}${out ? " is-out" : ""}${index === attacker ? " is-attacking" : ""}`} aria-pressed={index === target} disabled={out} onClick={() => onTarget(index)}
        aria-label={`${seat.character.name}, ${out ? "knocked out" : `${seat.hp} of ${seat.maxHp} HP`}${index === target ? ", your target" : ""}${index === attacker ? ", attacking you" : ""}`} title={seat.character.name}>
        {portrait && <img src={portrait} alt="" />}
        <span>{out ? "K.O." : seat.hp}</span>
        <i style={{ width: `${Math.max(0, seat.hp) / Math.max(1, seat.maxHp) * 100}%` }} aria-hidden="true" />
      </button>;
    })}
  </div>;
}

function NativeCardArt({ card }: { card: MatCard }) {
  const glyph = isAttackCard(card) ? "✦" : isDefenseCard(card) ? "◆" : card.subtype === "Kata" ? "◎" : card.cardType === "Combo" ? "∞" : "✺";
  return <span className="native-card-art" aria-hidden="true"><span className="native-card-ribbon">{card.subtype || card.cardType}</span><b>{glyph}</b><strong>{card.name}</strong><small>{(card.rulesText ?? "No additional effect.").slice(0, 112)}</small><em>DDB · CERTIFIED COPY</em></span>;
}

/** Tone shapes, so a preview never relies on colour alone. */
export const PREVIEW_ICON: Record<PreviewTone, string> = { hit: "▼", lethal: "✖", stopped: "■", avoided: "↷" };
export const previewClass = (line: PreviewLine) => `qd-preview qd-preview--${line.whose} qd-preview--${line.tone}`;
export const zoneText = (line: PreviewLine) => `Best ${line.zones![0].zone} · ${line.zones!.map((entry) => `${entry.zone} ${entry.amount}`).join(" · ")}`;
export const hpText = (line: PreviewLine) => line.hpBefore !== null && line.hpAfter !== null ? `${line.whose === "opponent" ? "Opponent" : "You"} ${line.hpBefore} → ${line.hpAfter} HP` : null;
/** The preview as one sentence for accessible names and the stage readout. */
export function previewSentence(line: PreviewLine) {
  const zones = line.zones && line.zones.length > 1 ? ` ${zoneText(line)}.` : "";
  const hp = hpText(line);
  return `Preview for ${line.whose === "opponent" ? "the opponent" : "you"}: ${line.headline}. ${line.detail}.${hp ? ` ${hp}.` : ""}${zones}`;
}

export function StatGlyph({ stat }: { stat: "HP" | "FP" | "ATK" | "DEF" | "SPD" }) {
  const paths = {
    HP: <path d="M12 20s-7-4.4-9.2-8.3C.8 8.2 2.6 4.5 6.4 4.5c2.1 0 3.4 1.2 4.1 2.4.7-1.2 2-2.4 4.1-2.4 3.8 0 5.6 3.7 3.6 7.2C16 15.6 12 20 12 20Z" />,
    FP: <path d="M18.5 12a6.5 6.5 0 1 1-6.5-6.5c3 0 5 1.8 5 4.1 0 2-1.7 3.5-3.8 3.5-1.7 0-2.9-1-2.9-2.3 0-1.1.9-1.9 2.1-1.9" />,
    ATK: <path d="M6.3 11.2V7.1c0-1.6 2.2-1.7 2.2-.1V5.8c0-1.6 2.2-1.7 2.2-.1V5c0-1.6 2.2-1.6 2.2 0v.8c0-1.5 2.2-1.5 2.2.1v5l1-1.1c1.1-1.2 3 .2 2 1.6l-3.7 5.2V20H8.2v-3.2l-3-3.7c-1-1.3.2-3 1.1-1.9Z" />,
    DEF: <path d="M12 2.7 19 5v5.5c0 4.4-2.7 7.7-7 10.8-4.3-3.1-7-6.4-7-10.8V5l7-2.3Z" />,
    SPD: <path d="M13.5 2.5 5.8 13h5l-1 8.5L18.2 10h-5.1l.4-7.5Z" />,
  };
  return <svg className={`fighter-stat-glyph stat-${stat.toLocaleLowerCase()}`} viewBox="0 0 24 24" aria-hidden="true">{paths[stat]}</svg>;
}

/** One button in the action dock. `tone` sets its weight; `preview` shows what pressing it costs (Take the hit). */
export type MatButton = { id: string; label: string; tone: "primary" | "secondary" | "cancel"; className?: string; preview?: PreviewLine | null; ariaLabel?: string; title?: string; run: () => void };
/** An Equipment use or an Equipment answer that sits beside the dock. */
/** `warning`: a visible second line for what pressing it costs you ("Ends your Attacks this Yell"); touch has no tooltip. */
type MatExtra = { id: string; kicker: string; label: string; title?: string; warning?: string; run: () => void };

type DockState = {
  game: EngineGame; phase: MatPhase; human: EngineSeat; legal: EngineAction[];
  selected: EngineCard | null; selectedUse: EngineCard | null; handChoice: EnginePending | null; takeTheHit: PreviewLine | null;
  act: (action: EngineAction) => void; choose: (optionId: string) => void; deskAct: (action: EngineAction) => void;
  commit: (card: EngineCard) => void; select: (card: EngineCard) => void; deselect: () => void; openDesk: (view: "market" | "belt") => void;
  stripeHeal: () => number; findCard: (instanceId: string) => EngineCard | null;
  /** Opens the standing Combo offer's sheet (Second Printing Breakthrough); absent where the mat cannot show it. */
  openOffer?: () => void;
};

/** "Take the hit" says what it costs: "Take the hit · 3 damage", or "no damage" when the strike is stopped anyway. */
function takeTheHitLabel(preview: PreviewLine | null): string {
  if (!preview) return "Take the hit";
  return `Take the hit · ${preview.amount > 0 ? `${preview.amount} damage` : "no damage"}`;
}

/** What the player can press right now, most important first, for any mat layout. */
export function dockButtons(state: DockState): MatButton[] {
  const { game, phase, human, legal, selected, selectedUse, handChoice, takeTheHit, act, choose, deskAct, commit, select, deselect, openDesk, stripeHeal } = state;
  const pass = legal.find((action) => action.type === "pass");
  const promote = phase === "player-ascend" ? legal.find((action) => action.type === "promote") : undefined;
  const recover = phase === "player-ascend" ? legal.find((action) => action.type === "recover-training-stripe") : undefined;
  const lead = (taken: boolean): MatButton["tone"] => taken ? "secondary" : "primary";
  const buttons: MatButton[] = [];
  if (selectedUse) buttons.push({ id: "use", label: playLabel(selectedUse, handChoice, primaryAction(legal, selectedUse)), tone: "primary", run: () => commit(selectedUse) });
  if (phase === "player-initiate" && pass) buttons.push({ id: "to-yell", label: "Start attacking →", tone: lead(Boolean(selectedUse)), run: () => act(pass) });
  if (phase === "player-yell" && pass) buttons.push({ id: "to-ascend", label: "Done · Upgrade →", tone: lead(Boolean(selectedUse)), run: () => act(pass) });
  if (phase === "player-ascend") {
    if (recover && !promote) buttons.push({ id: "stripe", label: `Spend Stripe · +${stripeHeal()} HP`, tone: "secondary", className: "is-stripe", run: () => act(recover) });
    if (promote) buttons.push({ id: "promote", label: `Promote to ${game.definition.progression.belts[human.beltIndex + 1]?.name} Belt →`, tone: "primary", className: "is-promote", run: () => deskAct(promote) });
    buttons.push({ id: "desk", label: "Upgrade desk", tone: "secondary", run: () => openDesk(promote ? "belt" : "market") });
    if (pass) buttons.push({ id: "finish", label: "End turn", ariaLabel: END_TURN_WORDS, tone: lead(Boolean(selectedUse || promote)), run: () => act(pass) });
  }
  if (handChoice) {
    const guards = selectedUse ? [] : legalGuards(handChoice, human.hand);
    if (guards.length) buttons.push({ id: "guard", label: guards.length === 1 ? `Guard with ${guards[0].name}` : "Choose a guard", tone: "primary", run: () => (guards.length === 1 ? commit(guards[0]) : select(guards[0])) });
    const label = handChoice.kind === "defense" ? takeTheHitLabel(takeTheHit) : handChoice.kind === "reversal" ? "Decline Reversal" : "No Reaction";
    // The damage is in the label itself (outside UX review, point 10), so the line under it shows only the HP it leaves.
    const preview = takeTheHit && takeTheHit.hpBefore !== null ? { ...takeTheHit, headline: `HP ${takeTheHit.hpBefore}` } : takeTheHit;
    buttons.push({ id: "decline", label, tone: lead(Boolean(selectedUse) || guards.length > 0), className: takeTheHit ? "has-preview" : undefined, preview, run: () => choose("pass") });
  }
  if (selected) buttons.push({ id: "cancel", label: "×", tone: "cancel", ariaLabel: `Put ${selected.name} back in your hand`, title: "Put it back (Esc)", run: deselect });
  return buttons;
}

export type MatExtras = { answers: MatExtra[]; exhausts: MatExtra[]; scene: MatExtra[]; habits: MatExtra[]; combos: MatExtra[]; offers: MatExtra[] };

/** A Combo's warning line when its program ends your Attacks (mat-clunky PR 3). */
const ENDS_ATTACKS = "Ends your Attacks this Yell";

/** What can act now besides your hand: an Equipment answer to the open window, an Exhaust on your own turn, the
 * current Location's action, a known Learned Combo the meter can pay for, or a quiet Breakthrough offer waiting to be
 * opened (Second Printing). */
export function dockExtras({ game, legal, handChoice, act, choose, findCard, openOffer, selected = null }: Pick<DockState, "game" | "legal" | "handChoice" | "act" | "choose" | "findCard" | "openOffer"> & { selected?: EngineCard | null }): MatExtras {
  // An Equipment's activation, or a Learned Combo that makes the Reversal: answers the hand cannot show.
  const answers = windowAnswers(game, handChoice).map((answer) => ({ ...answer, run: () => choose(answer.id) }));
  const exhausts = legal.filter((action) => action.type === "activate-equipment").map((action) => { const item = findCard(action.cardId!); return { id: action.cardId!, kicker: "Exhaust", label: item?.name ?? "Equipment", title: item?.rulesText ?? undefined, run: () => act(action) }; });
  const location = game.currentLocation;
  const scene = location ? legal.filter((action) => action.type === "use-location" && action.cardId === location.instanceId).map((action) => ({ id: action.cardId!, kicker: "Use scene", label: location.name, title: location.rulesText ?? undefined, run: () => act(action) })) : [];
  const combos = legal.filter((action) => action.type === "activate-combo").map((action) => {
    const combo = game.comboCard?.(action.cardId!) ?? findCard(action.cardId!);
    const cost = num((combo as MatCard | null)?.stats?.Momentum);
    const warning = combo && programEndsAttacks(game.program?.(combo) ?? []) ? ENDS_ATTACKS : undefined;
    return { id: action.cardId!, kicker: `Use Combo · ${cost} Momentum`, label: combo?.name ?? "Learned Combo", title: combo?.rulesText ?? undefined, warning, run: () => act(action) };
  });
  const offer = openOffer ? standingOfferSheet(game, legal)?.offers[0] : undefined;
  const offers = offer && openOffer ? [{ id: offer.instanceId!, kicker: "Breakthrough!", label: offer.name, title: offer.rulesText ?? undefined, run: openOffer }] : [];
  // Any Bad Habit copy cashes for Focus: one chip, one press, no stand (the standing copy when one stands). Never
  // automatic: keeping Junk in hand can matter (a Junk-bottoming Guard). Its numbers are the rule's.
  const cashes = handChoice ? [] : legal.filter((action) => action.type === "bad-habit-focus");
  const habit = cashes.find((action) => action.cardId === selected?.instanceId) ?? cashes[0];
  const rule = (game.definition as { economy?: { badHabitFocus?: { focusGain?: number; usesPerTurn?: number } } } | undefined)?.economy?.badHabitFocus;
  const gain = Number(rule?.focusGain) || 0, uses = Number(rule?.usesPerTurn) || 0;
  const habitName = habit ? findCard(habit.cardId!)?.name ?? "card" : "";
  const habits = habit ? [{ id: "bad-habit", kicker: `Discard a ${habitName}`, label: `+${gain} Focus`, title: `Discard any one ${habitName} for ${gain} Focus, ${uses === 1 ? "once" : `${uses} times`} a turn.`, run: () => act(habit) }] : [];
  return { answers, exhausts, scene, habits, combos, offers };
}

/** The Bad Habit chip: discard any one copy for Focus in one press (brass, a side action beside the ember lead). */
export function HabitChip({ chip }: { chip: MatExtra }) {
  return <button type="button" className="is-habit" data-tour="dock-bad-habit" onClick={chip.run} title={chip.title} aria-label={`${chip.kicker} for ${chip.label}`}><span>{chip.kicker}</span><b>{chip.label}</b></button>;
}

/** A quiet Breakthrough offer: opens its sheet (learn it, decline it, or leave it for later). */
export function OfferChip({ chip }: { chip: MatExtra }) {
  return <button type="button" className="is-offer" onClick={chip.run} title={chip.title} aria-haspopup="dialog" aria-label={`Breakthrough offer: ${chip.label}. Open to learn it or decline it.`}><span>{chip.kicker}</span><b>{chip.label}</b></button>;
}

/**
 * A fighter's Momentum meter (Second Printing Combo learning): filled by their own Hits and Blocks, spent to use a
 * Learned Combo. Nothing is drawn at a table without one. `compact` is the phone strip's size.
 */
export function MomentumMeter({ game, seat, compact = false }: { game: EngineGame; seat: EngineSeat; compact?: boolean }) {
  const meter = momentumMeter(game, seat);
  if (!meter) return null;
  const percent = Math.max(0, Math.min(100, meter.value / Math.max(1, meter.cap) * 100));
  const label = `${seat.character.name} Momentum: ${meter.value} of ${meter.cap}${meter.ready ? ", a Combo is ready" : ""}`;
  return <p className={`mat-momentum${compact ? " is-compact" : ""}${meter.ready ? " is-ready" : ""}`} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={meter.cap} aria-valuenow={meter.value} title={`Momentum ${meter.value}/${meter.cap}: your own Hits and Blocks fill it; a Learned Combo spends it.`}>
    <span className="mat-momentum__label" aria-hidden="true">{meter.ready ? "COMBO READY" : "MOMENTUM"}</span>
    <span className="mat-momentum__track" aria-hidden="true"><span className="mat-momentum__fill" style={{ width: `${percent}%` }} /></span>
    <b className="mat-momentum__value" aria-hidden="true">{meter.value}</b>
  </p>;
}

/**
 * The mat's Combos chip: known Combos of the slots the rules allow and Momentum of its cap, live ("Combos 1/2 ·
 * Momentum 50/100"); a tap opens Known Combos. Nothing is drawn at a table without Combo learning. The two halves wrap
 * apart on a narrow strip, so the words stay whole.
 */
export function ComboChip({ game, seat, onOpen, className }: { game: EngineGame; seat: EngineSeat; onOpen: () => void; className?: string }) {
  const chip = comboChip(game, seat);
  if (!chip) return null;
  const ready = Boolean(momentumMeter(game, seat)?.ready);
  return <button type="button" className={`mat-combo-chip${ready ? " is-ready" : ""}${className ? ` ${className}` : ""}`} onClick={onOpen} aria-haspopup="dialog" aria-label={chip.label}>
    <span className="mat-combo-chip__mark" aria-hidden="true">∞</span>
    <span className="mat-combo-chip__text"><span>Combos {chip.known}/{chip.slots}</span><span> · Momentum {chip.momentum}/{chip.cap}</span></span>
  </button>;
}

/**
 * A card's hooks for a spotlight tour (docs/spotlight-tutorial-plan.md §3.2): the control's role, its catalog card and
 * its kind, so a tour file can light "the hand card Basic Shin Kick" or "any Attack in hand". Presentation only.
 */
export const tourCard = (role: string, card: EngineCard) => ({ "data-tour": role, "data-tour-card": card.catalogId, "data-tour-kind": cardKind(card) });

/** A dock button; `prefix` names its classes (`qd-pill-primary` on the table, `pm-dock-primary` on the phone). */
export function DockButton({ button, prefix }: { button: MatButton; prefix: string }) {
  const { preview } = button;
  return <button type="button" className={`${prefix}-${button.tone}${button.className ? ` ${button.className}` : ""}`} data-tour={`dock-${button.id}`} onClick={(event) => pressThenRun(event.currentTarget, button.run)} aria-label={button.ariaLabel} title={button.title}>
    {button.label}
    {preview && <small className={previewClass(preview)}><i aria-hidden="true">{PREVIEW_ICON[preview.tone]}</i>{preview.headline}{preview.hpAfter !== null ? ` → HP ${preview.hpAfter}` : ""}</small>}
  </button>;
}

/** A row of dock buttons that holds taps for a moment after its actions change (app/mat/dock-settle.ts). */
export function DockRow({ className, buttons, prefix }: { className: string; buttons: MatButton[]; prefix: string }) {
  const settle = useDockSettle(dockSignature(buttons, []));
  return <div className={className} {...settle}>{buttons.map((button) => <DockButton key={button.id} button={button} prefix={prefix} />)}</div>;
}

export type VfxKind = "attack" | "hit" | "block" | "ko" | "certified" | "promotion";
export type Vfx = { id: number; /** How long the moment holds on screen. */ ms?: number; accent?: string; human?: VfxKind; computer?: VfxKind; screen?: "impact" | "scene"; cue: string; cueScale?: number; tone: "attack" | "damage" | "block" | "certified" | "promotion" | "summary" | "boost" | "debuff"; announcement: string; arenaMoments?: ArenaMoment[]; promotion?: { side: "human" | "computer"; belt: string; previous: string }; impact?: Impact };
export type { DeskView } from "./mat-view.ts";

/** The HP bar's chip trail: after a Hit the lost chunk shows in cream, then drains away; a heal flashes the bar. */
export function useHpTrail(percent: number) {
  const [trail, setTrail] = useState(percent);
  const [healed, setHealed] = useState(0);
  const [hurt, setHurt] = useState(0);
  const previous = useRef(percent);
  useEffect(() => {
    const before = previous.current; previous.current = percent;
    if (percent > before) { setTrail(percent); setHealed((value) => value + 1); return; }
    if (percent < before) { setHurt((value) => value + 1); const timer = window.setTimeout(() => setTrail(percent), 520); return () => window.clearTimeout(timer); }
  }, [percent]);
  return { trail: Math.max(trail, percent), healed, hurt };
}

/** A Second Printing card: drawn as its digital face (its art file is the illustration alone, not a printed card). */
export const isDigitalCard = (card: EngineCard) => (card as { edition?: string }).edition === "second-printing" && Boolean((card as { designType?: string }).designType);

/**
 * A card as the mat shows it: the digital face for Second Printing, the printed card image for the First Printing.
 * `price` shows the buy price (a Market, the inspector); `state` says whether a hand card can be played now, and why not.
 */
/**
 * A card's picture. Memoised: a tap that only picks or moves a card re-renders the hand around it, never the face, as
 * long as the card (the engine's object, replaced when the game changes) and its flags are the same.
 */
export const CardPicture = memo(function CardPicture({ card, lazy = true, price = false, state }: { card: EngineCard; lazy?: boolean; price?: boolean; state?: PlayState }) {
  if (isDigitalCard(card)) return <CardFace card={card as unknown as FaceCard} size="sm" stampKey={`SP:${card.catalogId}`} price={price} state={state} />;
  // A forged card (the Card Forge's test bench) wears the same face it has in the Forge.
  if ((card as { custom?: boolean }).custom) return <CardFace card={faceOfDealt(card as never) as unknown as FaceCard} size="sm" price={price} state={state} />;
  const art = artistUrl(card as MatCard);
  return art ? <img src={art} alt="" loading={lazy ? "lazy" : undefined} decoding="async" draggable={false} /> : <NativeCardArt card={card as MatCard} />;
}, (before, after) => before.card === after.card && before.lazy === after.lazy && before.price === after.price && samePlayState(before.state, after.state));

/**
 * Who goes first this round, and why ("Kixalot goes first · Speed 4 vs 3", "Speed tied: first seat alternates"). It
 * follows the order Honor locked, so it changes only at the next Honor. Plain text in a note, read once as a sentence
 * by screen readers; not interactive, so it needs no touch target. Both mats (phone rail, desk scene heading) use it.
 */
export function GoesFirstNote({ game, me, them, variant }: { game: EngineGame; me: number; them: number; variant: "phone" | "desk" }) {
  const first = goesFirst(game, me, them);
  if (!first || game.winner !== null) return null;
  return <p className={`goes-first goes-first--${variant}${first.firstId === me ? " is-you" : ""}`} role="note" aria-label={first.spoken} data-tour="goes-first">
    <span aria-hidden="true">{first.name} {first.firstId === me ? "go first" : "goes first"}</span>
    <b aria-hidden="true">{first.reason}</b>
  </p>;
}

